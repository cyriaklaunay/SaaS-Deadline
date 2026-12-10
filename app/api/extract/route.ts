import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { TYPES, PERIODES, aujourdhuiParis } from "@/lib/types";
import { nettoyerDocumentsOrphelins } from "@/lib/documents";

// Chaque analyse coûte de l'argent : nombre maximum par utilisateur sur 24 h glissantes (modifiable dans Vercel : EXTRACTIONS_PAR_JOUR).
const parJour = Number(process.env.EXTRACTIONS_PAR_JOUR);
const LIMITE_PAR_JOUR = Number.isInteger(parJour) && parJour > 0 ? parJour : 15;

export const maxDuration = 60;

const CHAMPS = ["nom","fournisseur","type","date_debut","date_echeance","preavis","tacite_reconduction","montant","periodicite"] as const;

const Result = z.object({
  type: z.enum(TYPES).nullable().catch(null),
  nom: z.string().nullable().catch(null),
  fournisseur: z.string().nullable().catch(null),
  date_debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  date_echeance: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  preavis_valeur: z.number().int().min(0).nullable().catch(null),
  preavis_unite: z.enum(["jours", "semaines", "mois"]).catch("jours"),
  tacite_reconduction: z.boolean().nullable().catch(null),
  montant: z.number().min(0).nullable().catch(null),
  periodicite: z.enum(PERIODES).nullable().catch(null),
  incertains: z.array(z.string()).catch([]),
});

const PROMPT = `Tu analyses un document (contrat, assurance, licence, facture, bon de commande, garantie, etc.) pour une entreprise française. Le document peut être un scan : lis-le visuellement si le texte n'est pas sélectionnable.
Extrais les informations et réponds UNIQUEMENT par un objet JSON, sans texte autour, avec ces clés :
- type : "contrat" | "assurance" | "garantie" | "licence" | "abonnement" | "vehicule" | "equipement" | "entretien" | "autre"
- nom : intitulé court et clair
- fournisseur : nom de l'autre partie, ou null
- date_debut : "AAAA-MM-JJ" ou null
- date_echeance : date de fin ou de prochain renouvellement, "AAAA-MM-JJ" ou null
- preavis_valeur : nombre entier de préavis de résiliation EXACTEMENT comme écrit dans le document, ou null s'il n'est pas indiqué
- preavis_unite : "jours" | "semaines" | "mois" (l'unité écrite dans le document)
- tacite_reconduction : true si le document dit que le contrat se renouvelle automatiquement, false s'il dit le contraire, null s'il ne dit rien
- montant : montant en euros HT pour UNE période (nombre, point pour les décimales), ou null
- periodicite : "mensuel" | "trimestriel" | "annuel" | "unique", ou null si le document ne permet pas de le savoir
- incertains : liste des clés ci-dessus dont tu n'es pas sûr (texte flou, plusieurs dates possibles, valeur déduite plutôt que lue)
RÈGLES STRICTES :
- N'invente JAMAIS une information. Si elle n'apparaît pas clairement dans le document, mets null.
- Une date n'est jamais devinée : un bon de commande ou une facture sans date de fin a date_echeance à null.
- Tu peux calculer date_echeance uniquement si le document donne une date de début ET une durée précise ; dans ce cas ajoute "date_echeance" à incertains.
- Si tu déduis tacite_reconduction ou periodicite sans que le document le dise explicitement, ajoute la clé à incertains.
- Un achat de matériel ou de licences en une fois a periodicite "unique".`;

// Modèles essayés dans l'ordre si le premier est refusé par l'API (nom inconnu).
const MOIS = { mensuel: 1, trimestriel: 3, annuel: 12 } as const;

/** Prochaine occurrence à partir de la date de début (ex. facture mensuelle du 06/02 → prochain 06 du mois). */
function prochaineOccurrence(debut: string, periodicite: keyof typeof MOIS) {
  const [y, m, j] = debut.split("-").map(Number);
  const aujourdhui = aujourdhuiParis();
  for (let i = 1; i < 600; i++) {
    const d = new Date(Date.UTC(y, m - 1 + i * MOIS[periodicite], 1));
    const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(j, fin));
    const iso = d.toISOString().slice(0, 10);
    if (iso > aujourdhui) return iso;
  }
  return null;
}

async function lien(supabase: Awaited<ReturnType<typeof createClient>>, path: string) {
  const { data } = await supabase.storage.from("documents").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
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

  // Quota : on vérifie AVANT d'enregistrer le fichier ou d'appeler l'IA. En cas de doute (erreur de lecture),
  // on refuse l'analyse plutôt que de risquer une dépense non contrôlée ; la saisie à la main reste possible.
  const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const usage = await supabase.from("extractions").select("id", { count: "exact", head: true }).gte("created_at", depuis);
  if (usage.error) {
    console.error("[extract] quota illisible", usage.error.message);
    return NextResponse.json({ error: "L'analyse automatique est momentanément indisponible. Remplissez les champs à la main." }, { status: 503 });
  }
  if ((usage.count ?? 0) >= LIMITE_PAR_JOUR)
    return NextResponse.json(
      { error: `Limite atteinte : ${LIMITE_PAR_JOUR} analyses par 24 heures. Remplissez les champs à la main ou réessayez demain.` },
      { status: 429 }
    );
  const compte = await supabase.from("extractions").insert({});
  if (compte.error) {
    console.error("[extract] quota non enregistré", compte.error.message);
    return NextResponse.json({ error: "L'analyse automatique est momentanément indisponible. Remplissez les champs à la main." }, { status: 503 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  // Retire d'abord les PDF restés sans échéance (formulaires annulés ou fermés).
  await nettoyerDocumentsOrphelins(supabase, auth.user.id);

  const path = `${auth.user.id}/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await supabase.storage.from("documents").upload(path, bytes, { contentType: "application/pdf" });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({
      document_path: path, document_url: await lien(supabase, path), extracted: null,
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
      const brut = Result.parse(json);
      const incertains = new Set(brut.incertains.map((k) => (k === "preavis_valeur" || k === "preavis_unite" ? "preavis" : k)));
      let echeance_estimee = false;
      // Facture récurrente sans date de fin : on propose la prochaine occurrence, clairement signalée comme calculée.
      if (!brut.date_echeance && brut.date_debut && brut.periodicite && brut.periodicite !== "unique") {
        brut.date_echeance = prochaineOccurrence(brut.date_debut, brut.periodicite);
        echeance_estimee = brut.date_echeance !== null;
        if (echeance_estimee) incertains.add("date_echeance");
      }
      const vide = !brut.nom && !brut.fournisseur && !brut.date_echeance && !brut.date_debut && brut.montant === null;
      if (vide) {
        return NextResponse.json({
          document_path: path, document_url: await lien(supabase, path), extracted: null,
          warning: "Le document semble vide ou illisible (scan de mauvaise qualité ?). Il est enregistré : remplissez les champs à la main.",
        });
      }
      const extracted = {
        nom: brut.nom, fournisseur: brut.fournisseur, type: brut.type, periodicite: brut.periodicite,
        date_debut: brut.date_debut, date_echeance: brut.date_echeance,
        preavis_valeur: brut.preavis_valeur, preavis_unite: brut.preavis_unite,
        tacite_reconduction: brut.tacite_reconduction, montant: brut.montant,
      };
      return NextResponse.json({
        document_path: path, document_url: await lien(supabase, path), extracted,
        incertains: CHAMPS.filter((k) => incertains.has(k)), echeance_estimee,
      });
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
    document_url: await lien(supabase, path),
    extracted: null,
    warning: `Analyse automatique impossible (${derniereErreur}). Remplissez les champs.`,
  });
}
