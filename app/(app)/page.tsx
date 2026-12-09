import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Element } from "@/lib/types";
import Dashboard, { type Historique, type Item } from "@/components/Dashboard";

export const dynamic = "force-dynamic";

type LigneHisto = {
  id: string;
  nouvelle_echeance: string;
  ancien_montant: number | null;
  nouveau_montant: number | null;
  elements: { nom: string } | { nom: string }[] | null;
};

export default async function Page() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data } = await supabase.from("elements").select("*").order("date_echeance");
  const elements = (data ?? []) as Element[];

  const { data: histo } = await supabase
    .from("renouvellements")
    .select("id, nouvelle_echeance, ancien_montant, nouveau_montant, elements(nom)")
    .order("created_at", { ascending: false })
    .limit(6);

  // Liens temporaires (1 h) vers les PDF
  const chemins = elements.map((e) => e.document_path).filter(Boolean) as string[];
  const signes = chemins.length ? (await supabase.storage.from("documents").createSignedUrls(chemins, 3600)).data ?? [] : [];
  const items: Item[] = elements.map((e) => ({
    ...e,
    url: signes.find((s) => s.path === e.document_path)?.signedUrl ?? undefined,
  }));

  const historique: Historique[] = ((histo ?? []) as unknown as LigneHisto[]).map((h) => ({
    id: h.id,
    nom: (Array.isArray(h.elements) ? h.elements[0]?.nom : h.elements?.nom) ?? "Échéance supprimée",
    nouvelle_echeance: h.nouvelle_echeance,
    delta: h.ancien_montant != null && h.nouveau_montant != null ? h.nouveau_montant - h.ancien_montant : 0,
  }));

  const emailActif = Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

  return <Dashboard elements={items} historique={historique} emailActif={emailActif} email={auth.user.email ?? ""} />;
}
