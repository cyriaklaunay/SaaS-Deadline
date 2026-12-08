"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { prochaineEcheance, type Element } from "@/lib/types";

export async function ajouterElement(fd: FormData) {
  const supabase = await createClient();
  const num = (k: string) => (fd.get(k) ? Number(fd.get(k)) : null);
  const { error } = await supabase.from("elements").insert({
    type: fd.get("type"),
    nom: fd.get("nom"),
    fournisseur: fd.get("fournisseur") || null,
    date_debut: fd.get("date_debut") || null,
    date_echeance: fd.get("date_echeance"),
    preavis_jours: num("preavis_jours") ?? 0,
    tacite_reconduction: fd.get("tacite_reconduction") === "on",
    montant: num("montant"),
    periodicite: fd.get("periodicite"),
    document_path: fd.get("document_path") || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/");
}

export async function renouveler(id: string, nouveauMontant: number | null) {
  const supabase = await createClient();
  const { data } = await supabase.from("elements").select("*").eq("id", id).single<Element>();
  if (!data) return;
  const nouvelle = prochaineEcheance(data);
  await supabase.from("renouvellements").insert({
    element_id: id,
    ancienne_echeance: data.date_echeance,
    nouvelle_echeance: nouvelle,
    ancien_montant: data.montant,
    nouveau_montant: nouveauMontant ?? data.montant,
  });
  await supabase
    .from("elements")
    .update({ date_echeance: nouvelle, montant: nouveauMontant ?? data.montant })
    .eq("id", id);
  revalidatePath("/");
}

export async function supprimer(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("elements").select("document_path").eq("id", id).single();
  if (data?.document_path) await supabase.storage.from("documents").remove([data.document_path]);
  await supabase.from("elements").delete().eq("id", id);
  revalidatePath("/");
}

export async function deconnexion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
