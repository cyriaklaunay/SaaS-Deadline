import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { PROMPT, interpreter } from "@/lib/extraction";
import { nettoyerDocumentsOrphelins } from "@/lib/documents";

// Chaque analyse coûte de l'argent : nombre maximum par utilisateur sur 24 h glissantes (modifiable dans Vercel : EXTRACTIONS_PAR_JOUR).
const parJour = Number(process.env.EXTRACTIONS_PAR_JOUR);
const LIMITE_PAR_JOUR = Number.isInteger(parJour) && parJour > 0 ? parJour : 15;

export const maxDuration = 60;

async function lien(supabase: Awaited<ReturnType<typeof createClient>>, path: string) {
  const { data } = await supabase.storage.from("documents").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

// Modèles essayés dans l'ordre si le premier est refusé par l'API (nom inconnu).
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
      const { vide, ...lecture } = interpreter(JSON.parse(text.slice(debut, fin + 1)));
      if (vide) {
        return NextResponse.json({
          document_path: path, document_url: await lien(supabase, path), extracted: null,
          warning: "Le document semble vide ou illisible (scan de mauvaise qualité ?). Il est enregistré : remplissez les champs à la main.",
        });
      }
      return NextResponse.json({ document_path: path, document_url: await lien(supabase, path), ...lecture });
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
