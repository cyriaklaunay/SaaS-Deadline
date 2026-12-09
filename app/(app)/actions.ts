"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PERIODES, TYPES, type Element } from "@/lib/types";

export type Resultat = { ok: true } | { ok: false; error: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Valeurs = {
  nom: string; type: string; periodicite: string; fournisseur: string | null; date_debut: string | null;
  date_echeance: string; preavis_jours: number; tacite_reconduction: boolean; montant: number | null;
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
  const preavis = texte("preavis_jours") === "" ? 0 : Number(texte("preavis_jours"));
  const montant = nombre("montant");

  if (!nom) return { error: "Donnez un nom à cette échéance." };
  if (!DATE.test(echeance)) return { error: "Indiquez la date d'échéance." };
  if (debut && !DATE.test(debut)) return { error: "La date de début n'est pas valide." };
  if (!Number.isInteger(preavis) || preavis < 0) return { error: "Le préavis doit être un nombre de jours, par exemple 30." };
  if (montant !== null && (Number.isNaN(montant) || montant < 0)) return { error: "Le montant doit être un nombre, par exemple 1200 ou 59,90." };
  if (!(TYPES as readonly string[]).includes(type)) return { error: "Choisissez un type." };
  if (!(PERIODES as readonly string[]).includes(periodicite)) return { error: "Choisissez à quelle fréquence vous payez." };

  return {
    valeurs: {
      nom,
      type,
      periodicite,
      fournisseur: texte("fournisseur") || null,
      date_debut: debut || null,
      date_echeance: echeance,
      preavis_jours: preavis,
      tacite_reconduction: fd.get("tacite_reconduction") === "on",
      montant,
    },
  };
}

export async function ajouterElement(fd: FormData): Promise<Resultat> {
  const lu = lire(fd);
  if ("error" in lu) return { ok: false, error: lu.error };
  const supabase = await createClient();
  const document_path = String(fd.get("document_path") ?? "") || null;
  const { error } = await supabase.from("elements").insert({ ...lu.valeurs, document_path });
  if (error) return { ok: false, error: "L'enregistrement a échoué. Réessayez dans un instant." };
  revalidatePath("/");
  return { ok: true };
}

export async function modifierElement(id: string, fd: FormData): Promise<Resultat> {
  const lu = lire(fd);
  if ("error" in lu) return { ok: false, error: lu.error };
  const supabase = await createClient();
  const { error } = await supabase.from("elements").update(lu.valeurs).eq("id", id);
  if (error) return { ok: false, error: "La modification a échoué. Réessayez dans un instant." };
  revalidatePath("/");
  return { ok: true };
}

export async function renouveler(id: string, nouvelleEcheance: string, nouveauMontant: number | null): Promise<Resultat> {
  if (!DATE.test(nouvelleEcheance)) return { ok: false, error: "Indiquez la nouvelle date d'échéance." };
  if (nouveauMontant !== null && (!Number.isFinite(nouveauMontant) || nouveauMontant < 0))
    return { ok: false, error: "Le montant doit être un nombre." };

  const supabase = await createClient();
  const { data } = await supabase.from("elements").select("*").eq("id", id).single<Element>();
  if (!data) return { ok: false, error: "Cette échéance n'existe plus." };

  const montant = nouveauMontant ?? data.montant;
  const histo = await supabase.from("renouvellements").insert({
    element_id: id,
    ancienne_echeance: data.date_echeance,
    nouvelle_echeance: nouvelleEcheance,
    ancien_montant: data.montant,
    nouveau_montant: montant,
  });
  if (histo.error) return { ok: false, error: "Le renouvellement n'a pas pu être enregistré." };

  const maj = await supabase.from("elements").update({ date_echeance: nouvelleEcheance, montant }).eq("id", id);
  if (maj.error) return { ok: false, error: "Le renouvellement n'a pas pu être enregistré." };
  revalidatePath("/");
  return { ok: true };
}

export async function supprimer(id: string): Promise<Resultat> {
  const supabase = await createClient();
  const { data } = await supabase.from("elements").select("document_path").eq("id", id).single();
  if (data?.document_path) await supabase.storage.from("documents").remove([data.document_path]);
  const { error } = await supabase.from("elements").delete().eq("id", id);
  if (error) return { ok: false, error: "La suppression a échoué. Réessayez dans un instant." };
  revalidatePath("/");
  return { ok: true };
}

export async function deconnexion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
