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
Si une information n'apparaît pas clairement dans le document, mets null plutôt que de deviner. Si la date de fin se déduit d'une date de début et d'une durée, calcule-la.`;

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.type !== "application/pdf")
    return NextResponse.json({ error: "Fichier PDF requis" }, { status: 400 });
  if (file.size > 10 * 1024 * 1024)
    return NextResponse.json({ error: "PDF trop volumineux (10 Mo max)" }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());

  const path = `${auth.user.id}/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await supabase.storage.from("documents").upload(path, bytes, { contentType: "application/pdf" });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  try {
    const anthropic = new Anthropic();
    const res = await anthropic.messages.create({
      model: "claude-sonnet-5-5",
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
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return NextResponse.json({ document_path: path, extracted: Result.parse(json) });
  } catch {
    // Le document est conservé : l'utilisateur peut remplir le formulaire à la main.
    return NextResponse.json({ document_path: path, extracted: null, warning: "Analyse automatique impossible, remplissez les champs." });
  }
}
