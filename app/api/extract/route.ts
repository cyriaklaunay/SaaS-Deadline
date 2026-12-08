import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { TYPES, PERIODES } from "@/lib/types";

export const maxDuration = 60;

const Result = z.object({
  type: z.enum(TYPES).catch("autre"),
  nom: z.string().catch(""),
  fournisseur: z.string().nullable().catch(null),
  date_debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  date_echeance: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  preavis_jours: z.number().int().min(0).catch(0),
  tacite_reconduction: z.boolean().catch(false),
  montant: z.number().nullable().catch(null),
  periodicite: z.enum(PERIODES).catch("annuel"),
});

const PROMPT = `Tu analyses un document (contrat, assurance, licence, facture d'abonnement, garantie, etc.) pour une entreprise française.
Extrais les informations et réponds UNIQUEMENT par un objet JSON, sans texte autour, avec ces clés :
- type : "contrat" | "assurance" | "garantie" | "licence" | "abonnement" | "vehicule" | "equipement" | "entretien" | "autre"
- nom : intitulé court et clair
- fournisseur : nom de l'autre partie, ou null
- date_debut : "AAAA-MM-JJ" ou null
- date_echeance : date de fin ou de prochain renouvellement, "AAAA-MM-JJ" ou null
- preavis_jours : préavis de résiliation en jours (convertis les mois : 1 mois = 30 jours), 0 si absent
- tacite_reconduction : true si le contrat se renouvelle automatiquement
- montant : montant en euros pour une période (nombre), ou null
- periodicite : "mensuel" | "trimestriel" | "annuel" | "unique"
Pour un abonnement ou une facture récurrente (mensuel, trimestriel, annuel), mets tacite_reconduction à true : il se renouvelle tant qu'on ne le résilie pas. Pour montant, donne le prix d'UNE période (ex. le prix mensuel d'un abonnement mensuel), en euros, avec un point pour les décimales.
Si une information n'apparaît pas clairement dans le document, mets null plutôt que de deviner. Si la date de fin se déduit d'une date de début et d'une durée, calcule-la.`;

// Modèles essayés dans l'ordre si le premier est refusé par l'API (nom inconnu).
const MOIS = { mensuel: 1, trimestriel: 3, annuel: 12 } as const;

/** Prochaine occurrence à partir de la date de début (ex. facture mensuelle du 06/02 → prochain 06 du mois). */
function prochaineOccurrence(debut: string, periodicite: keyof typeof MOIS) {
  const [y, m, j] = debut.split("-").map(Number);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  for (let i = 1; i < 600; i++) {
    const d = new Date(Date.UTC(y, m - 1 + i * MOIS[periodicite], 1));
    const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(j, fin));
    const iso = d.toISOString().slice(0, 10);
    if (iso > aujourdhui) return iso;
  }
  return null;
}

const MODELES = ["claude-sonnet-5-5", "claude-sonnet-4-5", "claude-haiku-4-5"];

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.type !== "application/pdf")
    return NextResponse.json({ error: "Fichier PDF requis" }, { status: 400 });
  if (file.size > 4 * 1024 * 1024)
    return NextResponse.json({ error: "PDF trop volumineux (4 Mo max)" }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());

  const path = `${auth.user.id}/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await supabase.storage.from("documents").upload(path, bytes, { contentType: "application/pdf" });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({
      document_path: path, extracted: null,
      warning: "Analyse impossible : la clé ANTHROPIC_API_KEY est absente sur le serveur. Remplissez les champs à la main.",
    });

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim() });
  let derniereErreur = "";

  for (const model of MODELES) {
    try {
      const res = await anthropic.messages.create({
        model,
        max_tokens: 1000,
        messages: [
          {
            role: "user",
            content: [
              { type: "document", source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") } },
              { type: "text", text: PROMPT },
            ],
          },
        ],
      });
      const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      const debut = text.indexOf("{");
      const fin = text.lastIndexOf("}");
      if (debut === -1 || fin === -1) {
        derniereErreur = "la réponse de l'IA ne contenait pas de données lisibles";
        break;
      }
      const json = JSON.parse(text.slice(debut, fin + 1));
      const extracted = Result.parse(json);
      if (!extracted.date_echeance && extracted.date_debut && extracted.periodicite !== "unique")
        extracted.date_echeance = prochaineOccurrence(extracted.date_debut, extracted.periodicite);
      return NextResponse.json({ document_path: path, extracted });
    } catch (e) {
      const status = (e as { status?: number }).status;
      const message = e instanceof Error ? e.message : String(e);
      derniereErreur = `${status ? `erreur ${status} — ` : ""}${message}`.slice(0, 250);
      console.error("[extract]", model, derniereErreur);
      // 404 = nom de modèle inconnu : on essaie le suivant. Toute autre erreur est définitive.
      if (status !== 404) break;
    }
  }

  // Le document est conservé : l'utilisateur peut remplir le formulaire à la main.
  return NextResponse.json({
    document_path: path,
    extracted: null,
    warning: `Analyse automatique impossible (${derniereErreur}). Remplissez les champs.`,
  });
}
