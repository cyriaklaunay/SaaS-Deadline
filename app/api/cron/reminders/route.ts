import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { NextResponse } from "next/server";
import { PALIERS_PAR_DEFAUT, choisirPalier, dateLimite, estActif, joursRestants, type Element } from "@/lib/types";
import { construireEmail } from "@/lib/mail";

type Ligne = Element & { user_id: string };

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
    return NextResponse.json({ error: "RESEND_API_KEY ou MAIL_FROM manquant" }, { status: 500 });

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const resend = new Resend(process.env.RESEND_API_KEY);

  // Uniquement les échéances suivies (en cours / en négociation) et datées.
  const { data: elements } = await admin
    .from("elements").select("*").in("statut", ["actif", "negociation"]).not("date_echeance", "is", null);
  const { data: reglages } = await admin.from("reglages").select("user_id, rappels_actifs, paliers");
  const { data: dejaEnvoyes } = await admin.from("rappels_envoyes").select("element_id, echeance, palier");

  const reglageDe = new Map((reglages ?? []).map((r) => [r.user_id as string, r]));
  const envoye = new Set((dejaEnvoyes ?? []).map((r) => `${r.element_id}|${r.echeance}|${r.palier}`));

  const parUtilisateur = new Map<string, { e: Ligne; limite: string; palier: number; jours: number }[]>();

  for (const row of (elements ?? []) as Ligne[]) {
    if (!estActif(row)) continue;
    const reglage = reglageDe.get(row.user_id);
    if (reglage && !reglage.rappels_actifs) continue;
    const limite = dateLimite(row);
    if (!limite) continue;

    const jours = joursRestants(limite);
    const palier = choisirPalier(jours, reglage?.paliers?.length ? reglage.paliers : PALIERS_PAR_DEFAUT);
    if (palier === undefined) continue;
    // Une seule notification par échéance, par date et par palier.
    if (envoye.has(`${row.id}|${row.date_echeance}|${palier}`)) continue;

    const liste = parUtilisateur.get(row.user_id) ?? [];
    liste.push({ e: row, limite, palier, jours });
    parUtilisateur.set(row.user_id, liste);
  }

  let envoyes = 0;
  const erreurs: string[] = [];
  for (const [userId, items] of parUtilisateur) {
    const { data: u } = await admin.auth.admin.getUserById(userId);
    const email = u.user?.email;
    if (!email) continue;

    items.sort((a, b) => a.jours - b.jours);
    const { error } = await resend.emails.send({
      from: process.env.MAIL_FROM,
      to: email,
      subject: `Deadline : ${items.length} échéance${items.length > 1 ? "s" : ""} à traiter`,
      html: construireEmail({
        titre: "Des échéances approchent",
        intro: "Voici ce qui demande votre attention. La date limite est le dernier jour pour résilier ou renégocier.",
        items,
        appUrl: process.env.NEXT_PUBLIC_APP_URL,
      }),
    });
    if (error) { erreurs.push(error.message); continue; }

    await admin.from("rappels_envoyes").upsert(
      items.map(({ e, palier }) => ({ element_id: e.id, echeance: e.date_echeance!, palier }))
    );
    envoyes++;
  }

  return NextResponse.json({ utilisateurs_notifies: envoyes, erreurs });
}
