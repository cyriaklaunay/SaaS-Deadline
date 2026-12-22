"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Resend } from "resend";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import {
  PALIERS_DISPONIBLES, PERIODES, STATUTS, TYPES, UNITES, dateLimite, datePlausible, dateValide, estActif, joursRestants,
  preavisEnJours, type Element, type StatutElement, type UnitePreavis,
} from "@/lib/types";
import { MAX_LIGNES_IMPORT, type LigneImport } from "@/lib/csv";
import { toutLire } from "@/lib/pagination";
import { nettoyerDocumentsOrphelins } from "@/lib/documents";
import { construireEmail } from "@/lib/mail";

export type Resultat = { ok: true } | { ok: false; error: string };

type Valeurs = {
  nom: string; type: string; periodicite: string; fournisseur: string | null; date_debut: string | null;
  date_echeance: string | null; preavis_valeur: number; preavis_unite: UnitePreavis; preavis_jours: number; preavis_connu: boolean;
  tacite_reconduction: boolean; tacite_connue: boolean; engagement_termine: boolean; montant: number | null; montant_ttc: number | null; notes: string | null; duree_engagement_mois: number | null;
};
type Lu = { error: string } | { valeurs: Valeurs };

function lire(fd: FormData): Lu {
  const texte = (k: string) => String(fd.get(k) ?? "").trim();
  const nombre = (k: string) => {
    const brut = texte(k).replace(/\s/g, "").replace(",", ".");
    if (brut === "") return null;
    const n = Number(brut);
    return Number.isFinite(n) ? n : NaN;
  };

  const nom = texte("nom");
  const type = texte("type");
  const periodicite = texte("periodicite");
  const echeance = texte("date_echeance");
  const debut = texte("date_debut");
  const unite = (texte("preavis_unite") || "jours") as UnitePreavis;
  const preavis = texte("preavis_valeur") === "" ? 0 : Number(texte("preavis_valeur"));
  const montant = nombre("montant");
  const montantTtc = nombre("montant_ttc");
  const tacite = texte("tacite");
  const dureeBrute = texte("duree_engagement_mois");
  const duree = dureeBrute === "" ? null : Number(dureeBrute);

  if (!nom) return { error: "Donnez un nom à cette échéance." };
  if (echeance && !datePlausible(echeance)) return { error: "La date d'expiration n'est pas valide (vérifiez l'année)." };
  if (debut && !datePlausible(debut)) return { error: "La date de début n'est pas valide (vérifiez l'année)." };
  if (echeance && debut && debut > echeance) return { error: "La date de début doit être avant la date d'expiration." };
  if (!(UNITES as readonly string[]).includes(unite)) return { error: "Choisissez jours, semaines ou mois pour le préavis." };
  if (!Number.isInteger(preavis) || preavis < 0 || preavis > 999) return { error: "Le préavis doit être un nombre entier, par exemple 30." };
  if (montant !== null && (Number.isNaN(montant) || montant < 0)) return { error: "Le montant doit être un nombre, par exemple 1200 ou 59,90." };
  if (montantTtc !== null && (Number.isNaN(montantTtc) || montantTtc < 0)) return { error: "Le montant TTC doit être un nombre, par exemple 1200 ou 59,90." };
  if (montant !== null && montantTtc !== null && montantTtc < montant) return { error: "Le montant TTC ne peut pas être inférieur au montant HT." };
  if (duree !== null && (!Number.isInteger(duree) || duree < 1 || duree > 120)) return { error: "La durée d'engagement doit être un nombre entier de mois, par exemple 12." };
  if (!(TYPES as readonly string[]).includes(type)) return { error: "Choisissez un type." };
  if (!(PERIODES as readonly string[]).includes(periodicite)) return { error: "Choisissez à quelle fréquence vous payez." };

  return {
    valeurs: {
      nom,
      type,
      periodicite,
      fournisseur: texte("fournisseur") || null,
      date_debut: debut || null,
      date_echeance: echeance || null,
      preavis_valeur: preavis,
      preavis_unite: unite,
      preavis_jours: preavisEnJours(preavis, unite),
      preavis_connu: texte("preavis_valeur") !== "",
      tacite_reconduction: tacite === "oui",
      tacite_connue: tacite === "oui" || tacite === "non",
      engagement_termine: fd.get("engagement_termine") === "on",
      montant,
      montant_ttc: montantTtc,
      duree_engagement_mois: duree,
      notes: texte("notes") || null,
    },
  };
}

/** Un document ne peut venir que du dossier de l'utilisateur connecté. */
function cheminValide(path: string | null, userId: string) {
  return path === null || (path.startsWith(`${userId}/`) && !path.includes(".."));
}

export async function ajouterElement(fd: FormData): Promise<Resultat> {
  const lu = lire(fd);
  if ("error" in lu) return { ok: false, error: lu.error };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  const document_path = String(fd.get("document_path") ?? "") || null;
  if (!cheminValide(document_path, auth.user.id)) return { ok: false, error: "Document non valide. Importez-le à nouveau." };
  const { error } = await supabase.from("elements").insert({ ...lu.valeurs, document_path });
  if (error) {
    console.error("ajouterElement", error.code, error.message);
    return { ok: false, error: "L'enregistrement a échoué. Réessayez dans un instant." };
  }
  await nettoyerDocumentsOrphelins(supabase, auth.user.id);
  revalidatePath("/");
  return { ok: true };
}

export async function modifierElement(id: string, fd: FormData): Promise<Resultat> {
  const lu = lire(fd);
  if ("error" in lu) return { ok: false, error: lu.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("elements").update(lu.valeurs).eq("id", id).select("id");
  if (error) {
    console.error("modifierElement", error.code, error.message);
    return { ok: false, error: "La modification a échoué. Réessayez dans un instant." };
  }
  // Aucune ligne modifiée : l'échéance a été supprimée entre-temps (ou n'est pas à vous). Ne pas annoncer un succès.
  if (!data || data.length === 0) return { ok: false, error: "Cette échéance n'existe plus. Rechargez la page." };
  revalidatePath("/");
  return { ok: true };
}

export async function renouveler(id: string, nouvelleEcheance: string, nouveauMontant: number | null): Promise<Resultat> {
  if (!dateValide(nouvelleEcheance)) return { ok: false, error: "Indiquez la nouvelle date d'échéance." };
  if (nouveauMontant !== null && (!Number.isFinite(nouveauMontant) || nouveauMontant < 0))
    return { ok: false, error: "Le montant doit être un nombre." };

  // Une seule opération côté base (transaction) : historique + nouvelle date, ou rien.
  const supabase = await createClient();
  const { error } = await supabase.rpc("renouveler_element", {
    p_id: id,
    p_nouvelle_echeance: nouvelleEcheance,
    p_nouveau_montant: nouveauMontant,
  });
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "Cette échéance n'existe plus." };
    console.error("renouveler_element", error.message);
    return { ok: false, error: "Le renouvellement n'a pas pu être enregistré. Rien n'a été modifié." };
  }
  revalidatePath("/");
  return { ok: true };
}

export async function changerStatut(id: string, statut: StatutElement): Promise<Resultat> {
  if (!(STATUTS as readonly string[]).includes(statut)) return { ok: false, error: "Statut inconnu." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("elements").update({ statut }).eq("id", id).select("id");
  if (error) return { ok: false, error: "Le changement a échoué. Réessayez dans un instant." };
  if (!data || data.length === 0) return { ok: false, error: "Cette échéance n'existe plus. Rechargez la page." };
  revalidatePath("/");
  return { ok: true };
}

export async function supprimer(id: string): Promise<Resultat> {
  const supabase = await createClient();
  const lecture = await supabase.from("elements").select("document_path").eq("id", id).maybeSingle();
  if (lecture.error) return { ok: false, error: "La suppression a échoué. Réessayez dans un instant." };
  if (!lecture.data) return { ok: false, error: "Cette échéance n'existe plus. Rechargez la page." };
  // L'échéance d'abord, le document ensuite : si la suppression échoue, rien n'est perdu.
  const { data, error } = await supabase.from("elements").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "La suppression a échoué. Réessayez dans un instant." };
  if (!data || data.length === 0) return { ok: false, error: "Cette échéance n'existe plus. Rechargez la page." };
  if (lecture.data.document_path) {
    const retrait = await supabase.storage.from("documents").remove([lecture.data.document_path]);
    if (retrait.error) console.error("supprimer: document non retiré", retrait.error.message); // nettoyé plus tard comme orphelin
  }
  revalidatePath("/");
  return { ok: true };
}

export async function deconnexion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Supprime le compte de l'utilisateur connecté : ses documents PDF, puis le compte lui-même.
 * Les échéances, l'historique et les réglages partent avec lui (suppression en cascade côté base).
 * L'identité vient de la session, jamais d'un paramètre : on ne peut supprimer que son propre compte.
 */
export async function supprimerCompte(confirmation: string): Promise<Resultat> {
  if (confirmation.trim().toUpperCase() !== "SUPPRIMER") return { ok: false, error: "Tapez SUPPRIMER pour confirmer." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
    return { ok: false, error: "La suppression n'est pas disponible sur ce site pour le moment (clé de service absente)." };

  const echecDocuments = { ok: false, error: "La suppression a échoué en cours de route : certains de vos documents ont peut-être déjà été supprimés, mais votre compte existe toujours. Réessayez : la suppression reprendra là où elle s'est arrêtée." } as const;
  const echecCompte = { ok: false, error: "Vos documents ont été supprimés, mais le compte n'a pas pu l'être. Réessayez dans un instant." } as const;
  const admin = createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const dossier = auth.user.id;

  // 1) Les documents PDF (un dossier par utilisateur).
  for (let tour = 0; tour < 50; tour++) {
    const liste = await admin.storage.from("documents").list(dossier, { limit: 100 });
    if (liste.error) { console.error("supprimerCompte liste", liste.error.message); return echecDocuments; }
    const fichiers = (liste.data ?? []).filter((f) => f.name);
    if (fichiers.length === 0) break;
    const retrait = await admin.storage.from("documents").remove(fichiers.map((f) => `${dossier}/${f.name}`));
    if (retrait.error) { console.error("supprimerCompte retrait", retrait.error.message); return echecDocuments; }
  }

  // 2) Le compte : échéances, historique, réglages et rappels partent en cascade.
  const suppression = await admin.auth.admin.deleteUser(dossier);
  if (suppression.error) { console.error("supprimerCompte compte", suppression.error.message); return echecCompte; }

  await supabase.auth.signOut();
  redirect("/");
}

// ---------- Rappels ----------

export async function enregistrerReglages(rappels_actifs: boolean, paliers: number[]): Promise<Resultat> {
  const valides = [...new Set(paliers)].filter((p) => PALIERS_DISPONIBLES.includes(p)).sort((a, b) => b - a);
  if (rappels_actifs && valides.length === 0) return { ok: false, error: "Choisissez au moins un moment de rappel." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  const { error } = await supabase.from("reglages").upsert({ user_id: auth.user.id, rappels_actifs, paliers: valides });
  if (error) return { ok: false, error: "Les réglages n'ont pas pu être enregistrés. Réessayez dans un instant." };
  revalidatePath("/");
  return { ok: true };
}

export async function envoyerEmailTest(): Promise<Resultat> {
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
    return { ok: false, error: "L'envoi d'e-mails n'est pas encore activé sur ce site (RESEND_API_KEY et MAIL_FROM manquent)." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const email = auth.user?.email;
  if (!email) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };

  let tous: Element[];
  try {
    tous = (await toutLire((de, a) => supabase.from("elements").select("*").order("id").range(de, a))) as Element[];
  } catch {
    return { ok: false, error: "Vos échéances n'ont pas pu être lues. Réessayez dans un instant." };
  }
  const prochaines = tous
    .filter((e) => estActif(e) && dateLimite(e))
    .map((e) => ({ e, limite: dateLimite(e)!, jours: joursRestants(dateLimite(e)!) }))
    .filter((x) => x.jours >= 0)
    .sort((a, b) => a.jours - b.jours)
    .slice(0, 3);

  const mail = construireEmail({
    titre: "E-mail de test",
    intro: "Si vous lisez ce message, les rappels de Préavéo arriveront bien dans cette boîte. Voici, à titre d'exemple, vos prochaines dates limites :",
    items: prochaines,
    vide: "Vous n'avez pas encore de date limite à venir.",
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
  });
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({ from: process.env.MAIL_FROM, to: email, subject: "Préavéo : e-mail de test", html: mail });
  if (error) return { ok: false, error: `L'envoi a échoué : ${error.message}` };
  return { ok: true };
}

// ---------- Import CSV ----------

export type ResultatImportation = { ok: true; importes: number; doublons: number } | { ok: false; error: string };

export async function importerLignes(lignes: LigneImport[]): Promise<ResultatImportation> {
  if (!Array.isArray(lignes) || lignes.length === 0) return { ok: false, error: "Aucune ligne à importer." };
  if (lignes.length > MAX_LIGNES_IMPORT) return { ok: false, error: `Importez ${MAX_LIGNES_IMPORT} lignes au maximum à la fois.` };

  // On revalide tout côté serveur : le navigateur n'est jamais une source fiable.
  const propres: (LigneImport & { preavis_jours: number })[] = [];
  for (const l of lignes) {
    const ok =
      typeof l.nom === "string" && l.nom.trim() !== "" &&
      (TYPES as readonly string[]).includes(l.type) &&
      (PERIODES as readonly string[]).includes(l.periodicite) &&
      (STATUTS as readonly string[]).includes(l.statut) &&
      (UNITES as readonly string[]).includes(l.preavis_unite) &&
      Number.isInteger(l.preavis_valeur) && l.preavis_valeur >= 0 && l.preavis_valeur <= 999 &&
      (l.date_echeance === null || datePlausible(l.date_echeance)) &&
      (l.date_debut === null || datePlausible(l.date_debut)) &&
      !(l.date_echeance && l.date_debut && l.date_debut > l.date_echeance) &&
      (l.montant === null || (Number.isFinite(l.montant) && l.montant >= 0)) &&
      (l.montant_ttc === null || (Number.isFinite(l.montant_ttc) && l.montant_ttc >= (l.montant ?? 0)));
    if (!ok) return { ok: false, error: "Le fichier contient des données non valides. Rechargez-le." };
    propres.push({
      ...l,
      nom: l.nom.trim().slice(0, 200),
      fournisseur: l.fournisseur ? String(l.fournisseur).slice(0, 200) : null,
      notes: l.notes ? String(l.notes).slice(0, 2000) : null,
      tacite_reconduction: Boolean(l.tacite_reconduction),
      tacite_connue: Boolean(l.tacite_connue),
      preavis_connu: Boolean(l.preavis_connu),
      preavis_jours: preavisEnJours(l.preavis_valeur, l.preavis_unite),
    });
  }

  const supabase = await createClient();
  let existants: { nom: string; fournisseur: string | null; date_echeance: string | null }[];
  try {
    existants = await toutLire((de, a) => supabase.from("elements").select("id, nom, fournisseur, date_echeance").order("id").range(de, a));
  } catch {
    return { ok: false, error: "L'import n'a pas pu vérifier les doublons. Rien n'a été enregistré : réessayez." };
  }
  const cle = (nom: string, f: string | null, d: string | null) => `${nom.toLowerCase()}|${(f ?? "").toLowerCase()}|${d ?? ""}`;
  const vus = new Set(existants.map((e) => cle(e.nom, e.fournisseur, e.date_echeance)));
  const nouvelles = propres.filter((l) => {
    const k = cle(l.nom, l.fournisseur, l.date_echeance);
    if (vus.has(k)) return false;
    vus.add(k);
    return true;
  });
  const doublons = propres.length - nouvelles.length;

  if (nouvelles.length > 0) {
    const { error } = await supabase.from("elements").insert(nouvelles);
    if (error) {
      console.error("importerLignes", error.code, error.message);
      return { ok: false, error: "L'import a échoué. Aucune ligne n'a été enregistrée." };
    }
  }
  revalidatePath("/");
  return { ok: true, importes: nouvelles.length, doublons };
}
