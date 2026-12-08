import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { NextResponse } from "next/server";
import { dateLimite, joursRestants, type Element } from "@/lib/types";

// Paliers de rappel, en jours avant la date limite d'action (échéance − préavis).
const PALIERS = [90, 30, 7, 0];

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const resend = new Resend(process.env.RESEND_API_KEY);

  const { data: elements } = await admin.from("elements").select("*");
  const parUtilisateur = new Map<string, { e: Element; palier: number; jours: number }[]>();

  for (const row of (elements ?? []) as (Element & { user_id: string })[]) {
    const jours = joursRestants(dateLimite(row));
    // Le palier le plus proche déjà franchi (ex. 25 jours restants → palier 30)
    const palier = PALIERS.filter((p) => jours <= p).sort((a, b) => a - b)[0];
    if (palier === undefined || jours < -7) continue;

    const { data: deja } = await admin
      .from("rappels_envoyes").select("palier")
      .eq("element_id", row.id).eq("echeance", row.date_echeance).eq("palier", palier).maybeSingle();
    if (deja) continue;

    const liste = parUtilisateur.get(row.user_id) ?? [];
    liste.push({ e: row, palier, jours });
    parUtilisateur.set(row.user_id, liste);
  }

  let envoyes = 0;
  for (const [userId, items] of parUtilisateur) {
    const { data: u } = await admin.auth.admin.getUserById(userId);
    const email = u.user?.email;
    if (!email) continue;

    const lignes = items
      .sort((a, b) => a.jours - b.jours)
      .map(({ e, jours }) =>
        `<li><b>${esc(e.nom)}</b>${e.fournisseur ? ` (${esc(e.fournisseur)})` : ""} — ` +
        (jours < 0 ? "date limite dépassée" : jours === 0 ? "date limite aujourd'hui" : `date limite dans ${jours} jour${jours > 1 ? "s" : ""}`) +
        ` (${new Date(dateLimite(e) + "T00:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC" })})${e.tacite_reconduction ? " — reconduction tacite" : ""}</li>`
      ).join("");

    const { error } = await resend.emails.send({
      from: process.env.MAIL_FROM!,
      to: email,
      subject: `Deadline : ${items.length} échéance${items.length > 1 ? "s" : ""} à traiter`,
      html: `<p>Bonjour,</p><p>Voici les échéances qui approchent :</p><ul>${lignes}</ul>` +
        `<p><a href="${process.env.NEXT_PUBLIC_APP_URL}">Ouvrir Deadline</a></p>`,
    });
    if (error) continue;

    await admin.from("rappels_envoyes").upsert(
      items.map(({ e, palier }) => ({ element_id: e.id, echeance: e.date_echeance, palier }))
    );
    envoyes++;
  }

  return NextResponse.json({ utilisateurs_notifies: envoyes });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
