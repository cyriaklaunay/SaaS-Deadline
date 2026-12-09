"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  TYPES, TYPE_LABELS, coutAnnuel, dateLimite, fmtDate, fmtEur, joursRestants,
  prochaineEcheance, statut, type Element, type Tone,
} from "@/lib/types";
import { deconnexion, renouveler, supprimer } from "@/app/(app)/actions";
import { Icon, Logo } from "./icons";
import Modal from "./Modal";
import ElementForm from "./ElementForm";

export type Item = Element & { url?: string };
export type Historique = { id: string; nom: string; nouvelle_echeance: string; delta: number };

type Ouvert =
  | null
  | { k: "ajout" }
  | { k: "edition"; e: Item }
  | { k: "renouveler"; e: Item }
  | { k: "supprimer"; e: Item };

const TON: Record<Tone, { rail: string; pastille: string }> = {
  late: { rail: "bg-late", pastille: "bg-late-soft text-late" },
  soon: { rail: "bg-soon", pastille: "bg-soon-soft text-soon" },
  near: { rail: "bg-near", pastille: "bg-near-soft text-near" },
  idle: { rail: "bg-line", pastille: "bg-paper text-muted" },
};

type Ligne = { e: Item; limite: string; jours: number };

export default function Dashboard({
  elements, historique, emailActif, email,
}: { elements: Item[]; historique: Historique[]; emailActif: boolean; email: string }) {
  const [ouvert, setOuvert] = useState<Ouvert>(null);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<string>("tous");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const fermer = () => setOuvert(null);
  const termine = (message: string) => { setOuvert(null); setToast(message); };

  const lignes: Ligne[] = useMemo(
    () =>
      elements
        .map((e) => { const limite = dateLimite(e); return { e, limite, jours: joursRestants(limite) }; })
        .sort((a, b) => a.limite.localeCompare(b.limite)),
    [elements]
  );

  const typesPresents = useMemo(() => TYPES.filter((t) => elements.some((e) => e.type === t)), [elements]);

  const visibles = lignes.filter(({ e }) => {
    if (filtre !== "tous" && e.type !== filtre) return false;
    const q = recherche.trim().toLowerCase();
    return !q || e.nom.toLowerCase().includes(q) || (e.fournisseur ?? "").toLowerCase().includes(q);
  });

  const groupes = [
    { titre: "À traiter dans les 30 jours", vide: "", items: visibles.filter((l) => l.jours <= 30) },
    { titre: "À venir dans les 3 mois", vide: "", items: visibles.filter((l) => l.jours > 30 && l.jours <= 90) },
    { titre: "Plus tard", vide: "", items: visibles.filter((l) => l.jours > 90) },
  ].filter((g) => g.items.length > 0);

  const urgentes = lignes.filter((l) => l.jours <= 30);
  const enRetard = lignes.filter((l) => l.jours < 0).length;
  const prochaine = lignes.find((l) => l.jours >= 0);

  const recurrentes = elements.filter((e) => e.periodicite !== "unique" && e.montant);
  const total = recurrentes.reduce((s, e) => s + coutAnnuel(e), 0);
  const parFournisseur = Object.entries(
    recurrentes.reduce<Record<string, number>>((acc, e) => {
      const k = e.fournisseur || "Fournisseur non indiqué";
      acc[k] = (acc[k] ?? 0) + coutAnnuel(e);
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);
  const maxFournisseur = parFournisseur[0]?.[1] ?? 1;

  const titre =
    urgentes.length === 0
      ? "Rien d'urgent pour le moment"
      : urgentes.length === 1
      ? "Une échéance demande votre attention"
      : `${urgentes.length} échéances demandent votre attention`;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo className="text-ink" />
          <div className="ml-auto flex items-center gap-2">
            <MenuCompte email={email} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6 sm:pt-10">
        {elements.length === 0 ? (
          <Accueil onAjouter={() => setOuvert({ k: "ajout" })} />
        ) : (
          <>
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl leading-tight sm:text-4xl">{titre}</h1>
              <p className="mt-2 text-muted">
                {enRetard > 0 && <span className="font-medium text-late">{enRetard} en retard. </span>}
                {prochaine && (
                  <>Prochaine date limite : <span className="font-medium text-ink">{prochaine.e.nom}</span>, le {fmtDate(prochaine.limite)}.</>
                )}
              </p>
            </div>

            <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
              <section aria-label="Vos échéances">
                <div className="mb-5 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                  <label className="relative block min-w-0 flex-1 sm:max-w-sm">
                    <span className="sr-only">Rechercher une échéance</span>
                    <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input
                      value={recherche}
                      onChange={(e) => setRecherche(e.target.value)}
                      placeholder="Rechercher une échéance"
                      className="w-full rounded-lg border border-line bg-surface py-2.5 pl-9 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                    />
                  </label>
                  <button
                    onClick={() => setOuvert({ k: "ajout" })}
                    className="ml-auto hidden items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ink/90 sm:inline-flex"
                  >
                    <Icon name="plus" size={16} /> Ajouter une échéance
                  </button>
                  </div>
                  {typesPresents.length > 1 && (
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par type">
                      {["tous", ...typesPresents].map((t) => (
                        <button
                          key={t}
                          onClick={() => setFiltre(t)}
                          aria-pressed={filtre === t}
                          className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                            filtre === t ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink"
                          }`}
                        >
                          {t === "tous" ? "Tout" : TYPE_LABELS[t as keyof typeof TYPE_LABELS]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {visibles.length === 0 ? (
                  <div className="rounded-2xl bg-surface px-6 py-12 text-center ring-1 ring-line">
                    <p className="font-medium">Aucune échéance ne correspond.</p>
                    <button onClick={() => { setRecherche(""); setFiltre("tous"); }} className="mt-2 text-sm text-accent underline-offset-2 hover:underline">
                      Effacer la recherche et les filtres
                    </button>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {groupes.map((g) => (
                      <div key={g.titre}>
                        <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
                          {g.titre}
                          <span className="font-normal text-muted">{g.items.length}</span>
                        </h2>
                        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
                          {g.items.map((l) => (
                            <Rangee
                              key={l.e.id}
                              l={l}
                              onModifier={() => setOuvert({ k: "edition", e: l.e })}
                              onRenouveler={() => setOuvert({ k: "renouveler", e: l.e })}
                              onSupprimer={() => setOuvert({ k: "supprimer", e: l.e })}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <aside className="space-y-7 lg:border-l lg:border-line lg:pl-8">
                <section>
                  <h2 className="text-sm font-semibold">Dépenses récurrentes</h2>
                  {total > 0 ? (
                    <>
                      <p className="mt-2 font-display text-3xl tabular-nums">{fmtEur(total)}</p>
                      <p className="text-sm text-muted">par an, soit {fmtEur(total / 12)} par mois</p>
                      <ul className="mt-4 space-y-3">
                        {parFournisseur.slice(0, 6).map(([nom, val]) => (
                          <li key={nom}>
                            <div className="flex justify-between gap-3 text-sm">
                              <span className="truncate">{nom}</span>
                              <span className="shrink-0 tabular-nums text-muted">{fmtEur(val)}</span>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-line">
                              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(6, (val / maxFournisseur) * 100)}%` }} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-muted">Ajoutez un montant à vos abonnements et contrats pour voir ce qu'ils coûtent par an.</p>
                  )}
                </section>

                <section className="border-t border-line pt-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon name="bell" size={16} /> Rappels par e-mail</h2>
                  {emailActif ? (
                    <p className="mt-2 text-sm text-muted">
                      <span className="font-medium text-good">Activés.</span> Un e-mail vous est envoyé 90, 30 et 7 jours avant chaque date limite, puis le jour même.
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-muted">Pas encore activés. En attendant, ajoutez vos dates à votre agenda ci-dessous.</p>
                  )}
                </section>

                <section className="border-t border-line pt-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon name="calendar" size={16} /> Mon agenda</h2>
                  <p className="mt-2 text-sm text-muted">Ajoutez toutes vos dates limites à Outlook, Google Agenda ou Apple Calendrier.</p>
                  <a href="/api/ics" download className="mt-3 inline-flex rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-paper">
                    Télécharger le fichier agenda
                  </a>
                </section>

                <section className="border-t border-line pt-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon name="refresh" size={16} /> Derniers renouvellements</h2>
                  {historique.length === 0 ? (
                    <p className="mt-2 text-sm text-muted">Quand vous marquez une échéance comme renouvelée, elle apparaît ici avec la variation de prix.</p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {historique.map((h) => (
                        <li key={h.id} className="flex items-start justify-between gap-3 text-sm">
                          <span className="min-w-0">
                            <span className="block truncate">{h.nom}</span>
                            <span className="block text-xs text-muted">prochaine échéance le {fmtDate(h.nouvelle_echeance, "court")}</span>
                          </span>
                          {h.delta !== 0 && (
                            <span className={`shrink-0 tabular-nums ${h.delta > 0 ? "text-late" : "text-good"}`}>
                              {h.delta > 0 ? "+" : "−"}{fmtEur(Math.abs(h.delta))}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </aside>
            </div>
          </>
        )}
      </main>

      {elements.length > 0 && !ouvert && (
        <button
          onClick={() => setOuvert({ k: "ajout" })}
          className="fixed bottom-5 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3.5 text-sm font-semibold text-white shadow-xl sm:hidden"
        >
          <Icon name="plus" size={18} /> Ajouter
        </button>
      )}

      {ouvert?.k === "ajout" && (
        <Modal title="Ajouter une échéance" onClose={fermer} wide>
          <ElementForm mode="ajout" onClose={fermer} onDone={termine} />
        </Modal>
      )}
      {ouvert?.k === "edition" && (
        <Modal title="Modifier l'échéance" onClose={fermer} wide>
          <ElementForm mode="edition" element={ouvert.e} documentUrl={ouvert.e.url} onClose={fermer} onDone={termine} />
        </Modal>
      )}
      {ouvert?.k === "renouveler" && (
        <Modal title="Marquer comme renouvelé" onClose={fermer}>
          <FormRenouvellement e={ouvert.e} onClose={fermer} onDone={termine} />
        </Modal>
      )}
      {ouvert?.k === "supprimer" && (
        <Modal title="Supprimer cette échéance ?" onClose={fermer}>
          <FormSuppression e={ouvert.e} onClose={fermer} onDone={termine} />
        </Modal>
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4">
        {toast && (
          <div className="fade-in pointer-events-auto flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg">
            <Icon name="check" size={16} /> {toast}
          </div>
        )}
      </div>
    </div>
  );
}

function Rangee({
  l, onModifier, onRenouveler, onSupprimer,
}: { l: Ligne; onModifier: () => void; onRenouveler: () => void; onSupprimer: () => void }) {
  const { e, limite, jours } = l;
  const s = statut(jours);
  const t = TON[s.tone];
  const d = new Date(limite + "T00:00:00Z");
  const mois = d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }).replace(".", "");
  const annuel = coutAnnuel(e);

  return (
    <li className="relative flex flex-col gap-3 py-4 pl-5 pr-4 sm:flex-row sm:items-center sm:gap-5 sm:pr-5">
      <span aria-hidden className={`absolute inset-y-3 left-0 w-1 rounded-r ${t.rail}`} />
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="w-12 shrink-0 text-center" title={`Date limite : ${fmtDate(limite)}`}>
          <div className="text-xs text-muted">{mois}</div>
          <div className="font-display text-3xl leading-none tabular-nums">{d.getUTCDate()}</div>
          <div className="mt-1 text-[11px] text-muted">{d.getUTCFullYear()}</div>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-medium">
            <span className="truncate">{e.nom}</span>
            {e.url && (
              <a href={e.url} target="_blank" rel="noreferrer" title="Voir le document" className="shrink-0 text-muted hover:text-accent">
                <Icon name="file" size={15} />
                <span className="sr-only">Voir le document</span>
              </a>
            )}
          </p>
          <p className="truncate text-sm text-muted">
            {TYPE_LABELS[e.type]}{e.fournisseur ? ` chez ${e.fournisseur}` : ""}
          </p>
          <p className="text-sm text-muted">
            Échéance le {fmtDate(e.date_echeance, "court")}
            {e.preavis_jours > 0 && <>, préavis de {e.preavis_jours} jours</>}
            {e.tacite_reconduction && <span className="ml-2 rounded bg-paper px-1.5 py-0.5 text-xs text-ink">Reconduction tacite</span>}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <div className="text-left sm:text-right">
          <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${t.pastille}`}>{s.label}</span>
          {annuel > 0 ? (
            <p className="mt-1 text-xs tabular-nums text-muted">{fmtEur(annuel)} par an</p>
          ) : e.montant ? (
            <p className="mt-1 text-xs tabular-nums text-muted">{fmtEur(e.montant)}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={onRenouveler} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:bg-paper">
            <Icon name="check" size={15} /> Renouvelé
          </button>
          <MenuLigne nom={e.nom} onModifier={onModifier} onSupprimer={onSupprimer} />
        </div>
      </div>
    </li>
  );
}

function useFermerAuClicExterieur(ouvert: boolean, fermer: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const clic = (ev: MouseEvent) => ref.current && !ref.current.contains(ev.target as Node) && fermer();
    const touche = (ev: KeyboardEvent) => ev.key === "Escape" && fermer();
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", touche); };
  }, [ouvert, fermer]);
  return ref;
}

function MenuLigne({ nom, onModifier, onSupprimer }: { nom: string; onModifier: () => void; onSupprimer: () => void }) {
  const [o, setO] = useState(false);
  const ref = useFermerAuClicExterieur(o, () => setO(false));
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setO(!o)}
        aria-haspopup="menu"
        aria-expanded={o}
        aria-label={`Autres actions pour ${nom}`}
        className="grid size-9 place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink"
      >
        <Icon name="dots" />
      </button>
      {o && (
        <div role="menu" className="fade-in absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-xl bg-surface py-1 text-sm shadow-xl ring-1 ring-line">
          <button role="menuitem" onClick={() => { setO(false); onModifier(); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-paper">
            <Icon name="edit" size={15} /> Modifier
          </button>
          <button role="menuitem" onClick={() => { setO(false); onSupprimer(); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-late hover:bg-late-soft">
            <Icon name="trash" size={15} /> Supprimer
          </button>
        </div>
      )}
    </div>
  );
}

function MenuCompte({ email }: { email: string }) {
  const [o, setO] = useState(false);
  const ref = useFermerAuClicExterieur(o, () => setO(false));
  const initiale = (email[0] ?? "?").toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setO(!o)}
        aria-haspopup="menu"
        aria-expanded={o}
        aria-label="Mon compte"
        className="grid size-10 place-items-center rounded-full bg-surface text-sm font-semibold ring-1 ring-line hover:ring-accent"
      >
        {initiale}
      </button>
      {o && (
        <div role="menu" className="fade-in absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl bg-surface text-sm shadow-xl ring-1 ring-line">
          <p className="truncate border-b border-line px-4 py-3 text-muted">{email}</p>
          <form action={deconnexion}>
            <button role="menuitem" className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-paper">
              <Icon name="logout" size={15} /> Se déconnecter
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function Accueil({ onAjouter }: { onAjouter: () => void }) {
  const etapes = [
    { t: "Déposez un document", d: "Un contrat, une assurance, une facture d'abonnement : n'importe quel PDF." },
    { t: "Vérifiez les dates", d: "Deadline repère l'échéance, le préavis et le montant. Vous corrigez si besoin." },
    { t: "Soyez prévenu à temps", d: "Vous voyez ce qui demande une action, avant qu'il ne soit trop tard." },
  ];
  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-12">
      <h1 className="font-display text-4xl leading-tight sm:text-5xl">Ajoutez votre première échéance</h1>
      <p className="mt-3 max-w-xl text-lg text-muted">Contrats, assurances, licences, abonnements : rassemblez toutes vos dates au même endroit.</p>
      <ol className="mt-8 space-y-5">
        {etapes.map((e, i) => (
          <li key={e.t} className="flex gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-display text-sm text-white">{i + 1}</span>
            <div>
              <p className="font-medium">{e.t}</p>
              <p className="text-muted">{e.d}</p>
            </div>
          </li>
        ))}
      </ol>
      <button onClick={onAjouter} className="mt-9 inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-ink/90">
        <Icon name="plus" size={18} /> Ajouter une échéance
      </button>
    </div>
  );
}

function FormRenouvellement({ e, onClose, onDone }: { e: Item; onClose: () => void; onDone: (m: string) => void }) {
  const [date, setDate] = useState(prochaineEcheance(e));
  const [montant, setMontant] = useState(e.montant != null ? String(e.montant).replace(".", ",") : "");
  const [erreur, setErreur] = useState("");
  const [envoi, demarrer] = useTransition();

  function valider(ev: React.FormEvent) {
    ev.preventDefault();
    setErreur("");
    const brut = montant.replace(/\s/g, "").replace(",", ".");
    const n = brut === "" ? null : Number(brut);
    if (n !== null && !Number.isFinite(n)) return setErreur("Le montant doit être un nombre, par exemple 1200 ou 59,90.");
    demarrer(async () => {
      const r = await renouveler(e.id, date, n);
      if (r.ok) onDone(`Renouvelé : prochaine échéance le ${fmtDate(date)}.`);
      else setErreur(r.error);
    });
  }

  return (
    <form onSubmit={valider} className="space-y-4">
      <p className="text-sm text-muted">
        <strong className="font-medium text-ink">{e.nom}</strong> arrivait à échéance le {fmtDate(e.date_echeance)}. Indiquez la nouvelle échéance et le prix, s'il a changé.
      </p>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Nouvelle échéance</span>
        <input type="date" required value={date} onChange={(x) => setDate(x.target.value)} className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" />
        <span className="mt-1 block text-xs text-muted">Proposée d'après la fréquence de paiement. Modifiez-la si besoin.</span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Montant (€)</span>
        <input inputMode="decimal" value={montant} onChange={(x) => setMontant(x.target.value)} placeholder="Laissez vide si inchangé" className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" />
        {e.montant != null && <span className="mt-1 block text-xs text-muted">Montant actuel : {fmtEur(e.montant)}.</span>}
      </label>
      {erreur && <p role="alert" className="rounded-lg bg-late-soft px-3 py-2.5 text-sm text-late">{erreur}</p>}
      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">Annuler</button>
        <button disabled={envoi} className="rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50">
          {envoi ? "Enregistrement…" : "Confirmer le renouvellement"}
        </button>
      </div>
    </form>
  );
}

function FormSuppression({ e, onClose, onDone }: { e: Item; onClose: () => void; onDone: (m: string) => void }) {
  const [erreur, setErreur] = useState("");
  const [envoi, demarrer] = useTransition();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        <strong className="font-medium text-ink">{e.nom}</strong> sera supprimé, avec son historique{e.document_path ? " et son document PDF" : ""}. Cette action est définitive.
      </p>
      {erreur && <p role="alert" className="rounded-lg bg-late-soft px-3 py-2.5 text-sm text-late">{erreur}</p>}
      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">Annuler</button>
        <button
          disabled={envoi}
          onClick={() => demarrer(async () => { const r = await supprimer(e.id); if (r.ok) onDone("Échéance supprimée."); else setErreur(r.error); })}
          className="rounded-lg bg-late px-5 py-2.5 text-sm font-semibold text-white hover:bg-late/90 disabled:opacity-50"
        >
          {envoi ? "Suppression…" : "Supprimer"}
        </button>
      </div>
    </div>
  );
}
