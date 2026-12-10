import type { SupabaseClient } from "@supabase/supabase-js";
import { toutLire } from "./pagination";

/**
 * Supprime les PDF de l'utilisateur qui ne sont rattachés à aucune échéance depuis plus d'une heure.
 * Ils viennent d'un formulaire annulé, fermé ou d'un document remplacé : le PDF est envoyé dès l'analyse,
 * avant que l'échéance soit enregistrée. Le délai d'une heure protège un formulaire encore en cours de saisie.
 * Ne bloque jamais l'action en cours : une erreur est seulement journalisée.
 */
export async function nettoyerDocumentsOrphelins(supabase: SupabaseClient, userId: string) {
  try {
    const fichiers: { name: string; created_at: string | null }[] = [];
    for (let offset = 0; offset < 5000; offset += 100) {
      const { data, error } = await supabase.storage.from("documents").list(userId, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(error.message);
      fichiers.push(...(data ?? []).filter((f) => f.name).map((f) => ({ name: f.name, created_at: f.created_at ?? null })));
      if ((data ?? []).length < 100) break;
    }
    if (fichiers.length === 0) return;

    const lies = new Set(
      (await toutLire<{ document_path: string | null }>((de, a) =>
        supabase.from("elements").select("document_path").not("document_path", "is", null).order("id").range(de, a)
      )).map((r) => r.document_path)
    );
    const limite = Date.now() - 60 * 60 * 1000;
    const orphelins = fichiers
      .filter((f) => !lies.has(`${userId}/${f.name}`) && f.created_at && new Date(f.created_at).getTime() < limite)
      .map((f) => `${userId}/${f.name}`);
    if (orphelins.length > 0) {
      const { error } = await supabase.storage.from("documents").remove(orphelins);
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    console.error("nettoyage des documents orphelins", e instanceof Error ? e.message : e);
  }
}
