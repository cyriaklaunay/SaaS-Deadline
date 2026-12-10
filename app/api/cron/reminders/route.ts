import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { NextResponse } from "next/server";
import { PALIERS_PAR_DEFAUT, choisirPalier, dateLimite, estActif, joursRestants, type Element } from "@/lib/types";
import { construireEmail } from "@/lib/mail";
import { toutLire } from "@/lib/pagination";
import { DELAI_REPRISE_MS, etatRappel, type LigneRappel } from "@/lib/rappels";

type Ligne = Element & { user_id: string };
type Cle = { element_id: string; echeance: string; palier: number };
type Reglage = { user_id: string; rappels_actifs: boolean; paliers: number[] | null };
const cleTexte = (c: Cle) => `${c.element_id}|${c.echeance}|${c.palier}`;

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
    return NextResponse.json({ error: "RESEND_API_KEY ou MAIL_FROM manquant" }, { status: 500 });

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const resend = new Resend(process.env.RESEND_API_KEY);
  const erreurs: string[] = [];
  const maintenant = Date.now();

  try {
    // Lectures complètes (par pages de 1000) : une lecture tronquée ferait oublier des rappels ou en renverrait.
    // Uniquement les échéances suivies (en cours / en négociation) et datées.
    const elements = (await toutLire((de, a) =>
      admin.from("elements").select("*").in("statut", ["actif", "negociation"]).not("date_echeance", "is", null).order("id").range(de, a)
    )) as Ligne[];
    const reglages = (await toutLire((de, a) =>
      admin.from("reglages").select("user_id, rappels_actifs, paliers").order("user_id").range(de, a)
    )) as Reglage[];
    const dejaVus = (await toutLire((de, a) =>
      admin.from("rappels_envoyes").select("element_id, echeance, palier, statut, envoye_le")
        .order("element_id").order("echeance").order("palier").range(de, a)
    )) as LigneRappel[];

    const reglageDe = new Map(reglages.map((r) => [r.user_id, r]));
    const rappelDe = new Map(dejaVus.map((r) => [cleTexte(r), r]));

    type Candidat = { e: Ligne; limite: string; palier: number; jours: number; etat: "nouveau" | "a_reprendre" };
    const parUtilisateur = new Map<string, Candidat[]>();
    for (const row of elements) {
      if (!estActif(row)) continue;
      const reglage = reglageDe.get(row.user_id);
      if (reglage && !reglage.rappels_actifs) continue;
      const limite = dateLimite(row);
      if (!limite) continue;

      const jours = joursRestants(limite);
      const palier = choisirPalier(jours, reglage?.paliers?.length ? reglage.paliers : PALIERS_PAR_DEFAUT);
      if (palier === undefined) continue;
      const etat = etatRappel(rappelDe.get(`${row.id}|${row.date_echeance}|${palier}`), maintenant);
      if (etat === "deja_envoye" || etat === "en_cours") continue;

      const liste = parUtilisateur.get(row.user_id) ?? [];
      liste.push({ e: row, limite, palier, jours, etat });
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

        // 1) Réserver. La clé primaire garantit qu'un seul traitement obtient chaque rappel, même si deux
        //    exécutions tournent en même temps : on ne garde que les lignes réellement obtenues par CE traitement.
        const nouveaux = items.filter((i) => i.etat === "nouveau").map(({ e, palier }): Cle => ({ element_id: e.id, echeance: e.date_echeance!, palier }));
        if (nouveaux.length) {
          const res = await admin
            .from("rappels_envoyes")
            .upsert(nouveaux.map((c) => ({ ...c, statut: "en_cours", envoye_le: new Date().toISOString() })), { onConflict: "element_id,echeance,palier", ignoreDuplicates: true })
            .select("element_id, echeance, palier");
          if (res.error) throw new Error(`Réservation des rappels : ${res.error.message}`);
          reserves.push(...((res.data ?? []) as Cle[]));
        }
        //    Reprise d'une réservation abandonnée (arrêt brutal pendant un envoi précédent) : la condition
        //    « toujours en_cours et ancienne » dans la requête fait que deux exécutions ne la reprennent pas ensemble.
        const limiteAbandon = new Date(maintenant - DELAI_REPRISE_MS).toISOString();
        for (const i of items.filter((x) => x.etat === "a_reprendre")) {
          const res = await admin
            .from("rappels_envoyes")
            .update({ envoye_le: new Date().toISOString() })
            .eq("element_id", i.e.id).eq("echeance", i.e.date_echeance!).eq("palier", i.palier)
            .eq("statut", "en_cours").lt("envoye_le", limiteAbandon)
            .select("element_id, echeance, palier");
          if (res.error) throw new Error(`Reprise d'un rappel : ${res.error.message}`);
          reserves.push(...((res.data ?? []) as Cle[]));
        }
        const miens = new Set(reserves.map(cleTexte));
        const aEnvoyer = items.filter(({ e, palier }) => miens.has(cleTexte({ element_id: e.id, echeance: e.date_echeance!, palier })));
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

        // 3) Marquer « envoyé ». Si cette écriture échoue (deux essais), la réservation restera « en_cours » et
        //    sera reprise après 15 minutes : au pire un doublon, jamais un rappel perdu.
        reserves.length = 0;
        for (const { e, palier } of aEnvoyer) {
          for (let essai = 0; essai < 2; essai++) {
            const m = await admin.from("rappels_envoyes").update({ statut: "envoye", envoye_le: new Date().toISOString() })
              .eq("element_id", e.id).eq("echeance", e.date_echeance!).eq("palier", palier);
            if (!m.error) break;
            if (essai === 1) erreurs.push(`Marquage « envoyé » : ${m.error.message}`);
          }
        }
      } catch (err) {
        erreurs.push(err instanceof Error ? err.message : "Erreur inconnue");
        // Libère ce que ce traitement avait réservé sans pouvoir envoyer.
        for (const c of reserves) {
          const del = await admin.from("rappels_envoyes").delete()
            .eq("element_id", c.element_id).eq("echeance", c.echeance).eq("palier", c.palier).eq("statut", "en_cours");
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
