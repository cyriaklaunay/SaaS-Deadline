import { createClient } from "@/lib/supabase/server";
import { PALIERS_PAR_DEFAUT, type Element, type Historique, type Item, type Reglages } from "@/lib/types";
import Dashboard from "@/components/Dashboard";
import Landing from "@/components/Landing";

export const dynamic = "force-dynamic";

type LigneHisto = Omit<Historique, "nom"> & { elements: { nom: string } | { nom: string }[] | null };

export default async function Page() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  // Visiteur non connecté : page d'accueil publique.
  if (!auth.user) return <Landing />;

  const { data } = await supabase.from("elements").select("*").order("date_echeance", { nullsFirst: false });
  const elements = (data ?? []) as Element[];

  const { data: histo } = await supabase
    .from("renouvellements")
    .select("id, element_id, date_renouvellement, ancienne_echeance, nouvelle_echeance, ancien_montant, nouveau_montant, elements(nom)")
    .order("created_at", { ascending: false })
    .limit(500);

  const { data: reg } = await supabase.from("reglages").select("rappels_actifs, paliers").maybeSingle();
  const reglages: Reglages = {
    rappels_actifs: reg?.rappels_actifs ?? true,
    paliers: reg?.paliers?.length ? [...reg.paliers].sort((a: number, b: number) => b - a) : PALIERS_PAR_DEFAUT,
  };

  // Liens temporaires (1 h) vers les PDF
  const chemins = elements.map((e) => e.document_path).filter(Boolean) as string[];
  const signes = chemins.length ? (await supabase.storage.from("documents").createSignedUrls(chemins, 3600)).data ?? [] : [];
  const items: Item[] = elements.map((e) => ({
    ...e,
    url: signes.find((s) => s.path === e.document_path)?.signedUrl ?? undefined,
  }));

  const historique: Historique[] = ((histo ?? []) as unknown as LigneHisto[]).map(({ elements: el, ...h }) => ({
    ...h,
    nom: (Array.isArray(el) ? el[0]?.nom : el?.nom) ?? "Échéance supprimée",
  }));

  const emailActif = Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

  return (
    <Dashboard elements={items} historique={historique} reglages={reglages} emailActif={emailActif} email={auth.user.email ?? ""} />
  );
}
