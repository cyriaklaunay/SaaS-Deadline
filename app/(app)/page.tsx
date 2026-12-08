import { createClient } from "@/lib/supabase/server";
import { coutAnnuel, dateLimite, joursRestants, type Element } from "@/lib/types";
import AjoutElement from "@/components/AjoutElement";
import Actions from "@/components/Actions";
import { deconnexion } from "./actions";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const date = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC" });

function badge(jours: number) {
  if (jours < 0) return ["Dépassée", "bg-red-100 text-red-700"];
  if (jours <= 30) return [`J-${jours}`, "bg-orange-100 text-orange-700"];
  if (jours <= 90) return [`J-${jours}`, "bg-yellow-100 text-yellow-700"];
  return [`J-${jours}`, "bg-slate-100 text-slate-600"];
}

export default async function Dashboard() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data } = await supabase.from("elements").select("*").order("date_echeance");
  const elements = (data ?? []) as Element[];
  const { data: histo } = await supabase
    .from("renouvellements")
    .select("*, elements(nom)")
    .order("created_at", { ascending: false })
    .limit(10);

  // Liens de téléchargement temporaires pour les PDF
  const paths = elements.map((e) => e.document_path).filter(Boolean) as string[];
  const signed = paths.length ? (await supabase.storage.from("documents").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlOf = (p: string | null) => signed.find((s) => s.path === p)?.signedUrl;

  // Tri par date limite d'action (échéance − préavis)
  const tries = [...elements].sort((a, b) => dateLimite(a).localeCompare(dateLimite(b)));
  const urgentes = tries.filter((e) => joursRestants(dateLimite(e)) <= 30).length;

  const recurrent = elements.filter((e) => e.periodicite !== "unique" && e.montant);
  const totalAnnuel = recurrent.reduce((s, e) => s + coutAnnuel(e), 0);
  const parFournisseur = Object.entries(
    recurrent.reduce<Record<string, number>>((acc, e) => {
      const k = e.fournisseur || "Sans fournisseur";
      acc[k] = (acc[k] ?? 0) + coutAnnuel(e);
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Deadline</h1>
        <form action={async () => { "use server"; await deconnexion(); redirect("/login"); }}>
          <button className="text-sm text-slate-500 underline">Déconnexion</button>
        </form>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Éléments suivis" value={String(elements.length)} />
        <Stat label="Actions à faire sous 30 jours" value={String(urgentes)} alert={urgentes > 0} />
        <Stat label="Dépenses récurrentes / an" value={eur(totalAnnuel)} />
      </section>

      <AjoutElement />

      <section className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3">Élément</th><th>Échéance</th><th>Date limite d'action</th><th>Coût annuel</th><th></th>
            </tr>
          </thead>
          <tbody>
            {tries.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-slate-500">Aucune échéance pour l'instant. Déposez un premier PDF.</td></tr>
            )}
            {tries.map((e) => {
              const [txt, cls] = badge(joursRestants(dateLimite(e)));
              const url = urlOf(e.document_path);
              return (
                <tr key={e.id} className="border-t">
                  <td className="p-3">
                    <div className="font-medium">{url ? <a href={url} target="_blank" className="text-blue-700 hover:underline">{"📄 "}{e.nom}</a> : e.nom}</div>
                    <div className="text-xs text-slate-500">
                      {e.type}{e.fournisseur ? ` · ${e.fournisseur}` : ""}{e.tacite_reconduction ? " · reconduction tacite" : ""}
                    </div>
                  </td>
                  <td>{date(e.date_echeance)}</td>
                  <td>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{txt}</span>{" "}
                    <span className="text-xs text-slate-500">{date(dateLimite(e))}</span>
                  </td>
                  <td>{e.montant && e.periodicite !== "unique" ? eur(coutAnnuel(e)) : "—"}</td>
                  <td className="pr-3"><Actions id={e.id} montant={e.montant} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <section className="rounded-xl border bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Dépenses récurrentes par fournisseur</h2>
          {parFournisseur.length === 0 ? <p className="text-sm text-slate-500">Aucune dépense détectée.</p> : (
            <ul className="space-y-1.5 text-sm">
              {parFournisseur.map(([f, v]) => (
                <li key={f} className="flex justify-between"><span>{f}</span><span className="font-medium">{eur(v)}/an</span></li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Historique des renouvellements</h2>
          {!histo?.length ? <p className="text-sm text-slate-500">Aucun renouvellement enregistré.</p> : (
            <ul className="space-y-1.5 text-sm">
              {histo.map((h: any) => {
                const delta = h.ancien_montant != null && h.nouveau_montant != null ? h.nouveau_montant - h.ancien_montant : 0;
                return (
                  <li key={h.id} className="flex justify-between gap-2">
                    <span>{h.elements?.nom} → {date(h.nouvelle_echeance)}</span>
                    {delta !== 0 && <span className={delta > 0 ? "text-red-600" : "text-green-600"}>{delta > 0 ? "+" : ""}{eur(delta)}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${alert ? "text-orange-600" : ""}`}>{value}</div>
    </div>
  );
}
