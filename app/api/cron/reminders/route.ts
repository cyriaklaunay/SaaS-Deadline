import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { NextResponse } from "next/server";
import { PALIERS_PAR_DEFAUT, choisirPalier, dateLimite, estActif, joursRestants, type Element } from "@/lib/types";
import { construireEmail } from "@/lib/mail";

type Ligne = Element & { user_id: string };
type Cle = { element_id: string; echeance: string; palier: number };

/** Une requête Supabase en erreur arrête le traitement : on ne doit jamais croire qu'il n'y a « rien à envoyer » à cause d'une panne. */
function verifier<T>(res: { data: T | null; error: { message: string } | null }, contexte: string): T {
  if (res.error) throw new Error(`${contexte} : ${res.error.message}`);
  return (res.data ?? ([] as unknown)) as T;
}

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
    return NextResponse.json({ error: "RESEND_API_KEY ou MAIL_FROM manquant" }, { status: 500 });

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const resend = new Resend(process.env.RESEND_API_KEY);
  const erreurs: string[] = [];

  try {
    // Uniquement les échéances suivies (en cours / en négociation) et datées.
    const elements = verifier(
      await admin.from("elements").select("*").in("statut", ["actif", "negociation"]).not("date_echeance", "is", null),
      "Lecture des échéances"
    ) as Ligne[];
    const reglages = verifier(await admin.from("reglages").select("user_id, rappels_actifs, paliers"), "Lecture des réglages") as {
      user_id: string; rappels_actifs: boolean; paliers: number[] | null;
    }[];
    const dejaEnvoyes = verifier(await admin.from("rappels_envoyes").select("element_id, echeance, palier"), "Lecture des rappels déjà envoyés") as Cle[];

    const reglageDe = new Map(reglages.map((r) => [r.user_id, r]));
    const envoye = new Set(dejaEnvoyes.map((r) => `${r.element_id}|${r.echeance}|${r.palier}`));

    const parUtilisateur = new Map<string, { e: Ligne; limite: string; palier: number; jours: number }[]>();
    for (const row of elements) {
      if (!estActif(row)) continue;
      const reglage = reglageDe.get(row.user_id);
      if (reglage && !reglage.rappels_actifs) continue;
      const limite = dateLimite(row);
      if (!limite) continue;

      const jours = joursRestants(limite);
      const palier = choisirPalier(jours, reglage?.paliers?.length ? reglage.paliers : PALIERS_PAR_DEFAUT);
      if (palier === undefined) continue;
      if (envoye.has(`${row.id}|${row.date_echeance}|${palier}`)) continue;

      const liste = parUtilisateur.get(row.user_id) ?? [];
      liste.push({ e: row, limite, palier, jours });
      parUtilisateur.set(row.user_id, liste);
    }

    let envoyes = 0;
    for (const [userId, items] of parUtilisateur) {
      const reserves: Cle[] = [];
      try {
        const u = await admin.auth.admin.getUserById(userId);
        if (u.error) throw new Error(`Lecture de l'utilisateur : ${u.error.message}`);
        const email = u.data.user?.email;
        if (!email) continue;

        // 1) Réserver d'abord. La clé primaire (élément, date, palier) garantit qu'un seul traitement
        //    obtient chaque rappel, même si deux exécutions tournent en même temps :
        //    ignoreDuplicates ne renvoie que les lignes réellement insérées par CE traitement.
        const cles: Cle[] = items.map(({ e, palier }) => ({ element_id: e.id, echeance: e.date_echeance!, palier }));
        const res = await admin
          .from("rappels_envoyes")
          .upsert(cles, { onConflict: "element_id,echeance,palier", ignoreDuplicates: true })
          .select("element_id, echeance, palier");
        if (res.error) throw new Error(`Réservation des rappels : ${res.error.message}`);
        reserves.push(...((res.data ?? []) as Cle[]));
        const miens = new Set(reserves.map((c) => `${c.element_id}|${c.echeance}|${c.palier}`));
        const aEnvoyer = items.filter(({ e, palier }) => miens.has(`${e.id}|${e.date_echeance}|${palier}`));
        if (aEnvoyer.length === 0) continue; // déjà pris en charge par une autre exécution

        // 2) Envoyer. Si l'envoi échoue, on libère la réservation : le rappel repartira à la prochaine exécution.
        aEnvoyer.sort((a, b) => a.jours - b.jours);
        const { error } = await resend.emails.send({
          from: process.env.MAIL_FROM,
          to: email,
          subject: `Deadline : ${aEnvoyer.length} échéance${aEnvoyer.length > 1 ? "s" : ""} à traiter`,
          html: construireEmail({
            titre: "Des échéances approchent",
            intro: "Voici ce qui demande votre attention. La date limite est le dernier jour pour résilier ou renégocier.",
            items: aEnvoyer,
            appUrl: process.env.NEXT_PUBLIC_APP_URL,
          }),
        });
        if (error) throw new Error(`Envoi de l'e-mail : ${error.message}`);
        envoyes++;
      } catch (err) {
        erreurs.push(err instanceof Error ? err.message : "Erreur inconnue");
        // Libère ce que ce traitement avait réservé sans pouvoir envoyer.
        for (const c of reserves) {
          const del = await admin.from("rappels_envoyes").delete()
            .eq("element_id", c.element_id).eq("echeance", c.echeance).eq("palier", c.palier);
          if (del.error) erreurs.push(`Libération du rappel : ${del.error.message}`);
        }
      }
    }

    if (erreurs.length) console.error("cron reminders", erreurs);
    return NextResponse.json({ utilisateurs_notifies: envoyes, erreurs }, { status: erreurs.length ? 500 : 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    console.error("cron reminders", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
