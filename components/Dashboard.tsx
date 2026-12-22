"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  TYPES, TYPE_LABELS, STATUT_LABELS, aujourdhuiParis, coutAnnuel, dateLimite, estActif, fmtDate, fmtEur, fmtPct, genereDesDepenses, joursRestants,
  preavisDe, statut, variation,
  type Historique, type Item, type Reglages, type StatutElement, type Tone, type TypeElement,
} from "@/lib/types";
import { changerStatut } from "@/app/(app)/actions";
import { CONTACT_EMAIL } from "@/lib/site";
import { Icon, Logo, type IconName } from "./icons";
import Modal from "./Modal";
import ElementForm from "./ElementForm";
import Fiche from "./Fiche";
import Parametres from "./Parametres";
import { FormRenouvellement, FormSuppression } from "./Dialogues";
import { Infobulle, MenuCompte, MenuLigne, MenuTraiter, type ActionTraiter } from "./menus";

type Ouvert =
  | null
  | { k: "ajout" }
  | { k: "fiche"; id: string }
  | { k: "edition"; e: Item }
  | { k: "renouveler"; e: Item & { date_echeance: string } }
  | { k: "supprimer"; e: Item }
  | { k: "parametres" };

const TON: Record<Tone, { rail: string; pastille: string }> = {
  late: { rail: "bg-late", pastille: "bg-late-soft text-late" },
  soon: { rail: "bg-soon", pastille: "bg-soon-soft text-soon" },
  near: { rail: "bg-near", pastille: "bg-near-soft text-near" },
  idle: { rail: "bg-line", pastille: "bg-paper text-muted" },
};

type Ligne = { e: Item; limite: string | null; jours: number | null };
type Vue = "tous" | "traiter" | "negociation" | "tacite" | "sans" | "archives";

export default function Dashboard({
  elements: elementsProp, historique: historiqueProp, reglages, emailActif, email, demo = false,
}: { elements: Item[]; historique: Historique[]; reglages: Reglages; emailActif: boolean; email: string; demo?: boolean }) {
  // Mode démonstration : les données vivent uniquement dans cette page (aucun appel serveur, aucune base).
  const [locaux, setLocaux] = useState<Item[]>(elementsProp);
  const [histoLocal, setHistoLocal] = useState<Historique[]>(historiqueProp);
  const elements = demo ? locaux : elementsProp;
  const historique = demo ? histoLocal : historiqueProp;
  const [ouvert, setOuvert] = useState<Ouvert>(null);
  const [recherche, setRecherche] = useState("");
  const [vue, setVue] = useState<Vue>("tous");
  const [type, setType] = useState<"tous" | TypeElement>("tous");
  const [toast, setToast] = useState<string | null>(null);
  const [, demarrer] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const fermer = () => setOuvert(null);
  const termine = (message: string) => { setOuvert(null); setToast(message); };

  const lignes: Ligne[] = useMemo(
    () =>
      elements
        .map((e) => { const limite = dateLimite(e); return { e, limite, jours: limite ? joursRestants(limite) : null }; })
        .sort((a, b) => (a.limite ?? "9999").localeCompare(b.limite ?? "9999") || a.e.nom.localeCompare(b.e.nom)),
    [elements]
  );

  const suivies = lignes.filter((l) => estActif(l.e));
  const aTraiter = suivies.filter((l) => l.jours !== null && l.jours <= 30);
  const enRetard = aTraiter.filter((l) => (l.jours ?? 0) < 0).length;
  const tacites = suivies.filter((l) => l.e.tacite_reconduction);
  const enDepenses = lignes.filter((l) => genereDesDepenses(l.e));
  const recurrentes = enDepenses.filter((l) => l.e.periodicite !== "unique" && l.e.montant);
  const total = recurrentes.reduce((s, l) => s + coutAnnuel(l.e), 0);
  const uniques = enDepenses.filter((l) => l.e.periodicite === "unique" && l.e.montant).reduce((s, l) => s + (l.e.montant ?? 0), 0);
  // Prix connus en TTC seulement : signalés, jamais additionnés aux montants HT.
  const sansHt = enDepenses.filter((l) => l.e.montant == null && l.e.montant_ttc != null).length;
  const prochaine = suivies.find((l) => l.jours !== null && l.jours >= 0);

  const compte: Record<Vue, number> = {
    tous: suivies.length,
    traiter: aTraiter.length,
    negociation: lignes.filter((l) => l.e.statut === "negociation").length,
    tacite: tacites.length,
    sans: suivies.filter((l) => l.jours === null).length,
    archives: lignes.filter((l) => !estActif(l.e)).length,
  };
  const VUES: { v: Vue; l: string }[] = [
    { v: "tous", l: "Actifs" },
    { v: "negociation", l: "En négociation" },
    { v: "archives", l: "Résiliés et archivés" },
    { v: "traiter", l: "À traiter sous 30 jours" },
    { v: "tacite", l: "Reconduction tacite" },
    { v: "sans", l: "Sans échéance" },
  ];
  const estStatut = (v: Vue) => v === "tous" || v === "negociation" || v === "archives";

  const typesPresents = useMemo(() => TYPES.filter((t) => elements.some((e) => e.type === t)), [elements]);

  const visibles = lignes.filter((l) => {
    const { e } = l;
    if (vue === "archives" ? estActif(e) : !estActif(e)) return false;
    if (vue === "traiter" && !(l.jours !== null && l.jours <= 30)) return false;
    if (vue === "negociation" && e.statut !== "negociation") return false;
    if (vue === "tacite" && !e.tacite_reconduction) return false;
    if (vue === "sans" && l.jours !== null) return false;
    if (type !== "tous" && e.type !== type) return false;
    const q = recherche.trim().toLowerCase();
    return !q || e.nom.toLowerCase().includes(q) || (e.fournisseur ?? "").toLowerCase().includes(q);
  });

  const groupes =
    vue === "archives"
      ? [{ titre: "Résiliés et archivés", items: visibles }]
      : vue === "traiter" || vue === "negociation" || vue === "tacite" || vue === "sans"
      ? [{ titre: VUES.find((x) => x.v === vue)!.l, items: visibles }]
      : [
          { titre: "À traiter dans les 30 jours", items: visibles.filter((l) => l.jours !== null && l.jours <= 30) },
          { titre: "À venir dans les 3 mois", items: visibles.filter((l) => l.jours !== null && l.jours > 30 && l.jours <= 90) },
          { titre: "Plus tard", items: visibles.filter((l) => l.jours !== null && l.jours > 90) },
          { titre: "Sans échéance", items: visibles.filter((l) => l.jours === null) },
        ];
  const groupesAffiches = groupes.filter((g) => g.items.length > 0);

  // « AXIANS » et « Axians » sont le même fournisseur : on regroupe sans tenir compte des majuscules, accents et espaces en trop.
  const cleFournisseur = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const parFournisseur = Object.values(
    recurrentes.reduce<Record<string, { nom: string; total: number }>>((acc, l) => {
      const nom = (l.e.fournisseur ?? "").replace(/\s+/g, " ").trim() || "Fournisseur non indiqué";
      const k = cleFournisseur(nom);
      acc[k] = { nom: acc[k]?.nom ?? nom, total: (acc[k]?.total ?? 0) + coutAnnuel(l.e) };
      return acc;
    }, {})
  )
    .sort((a, b) => b.total - a.total)
    .map((f): [string, number] => [f.nom, f.total]);

  const titre =
    aTraiter.length === 0
      ? "Rien d'urgent pour le moment"
      : aTraiter.length === 1
      ? "Une échéance demande votre attention"
      : `${aTraiter.length} échéances demandent votre attention`;

  function agir(e: Item, a: ActionTraiter) {
    if (a === "renouveler") {
      if (e.date_echeance) setOuvert({ k: "renouveler", e: { ...e, date_echeance: e.date_echeance } });
      return;
    }
    if (demo) {
      setLocaux((l) => l.map((x) => (x.id === e.id ? { ...x, statut: a } : x)));
      setToast({ actif: "Remis en cours.", negociation: "Mis en négociation.", resilie: "Marqué comme résilié.", archive: "Archivé." }[a]);
      return;
    }
    demarrer(async () => {
      const r = await changerStatut(e.id, a);
      setToast(
        r.ok
          ? { actif: "Remis en cours.", negociation: "Mis en négociation.", resilie: "Marqué comme résilié.", archive: "Archivé." }[a]
          : r.error
      );
    });
  }

  function renouvelerLocal(e: Item, date: string, montant: number | null) {
    const nouveau = montant ?? e.montant;
    setLocaux((l) => l.map((x) => (x.id === e.id ? { ...x, date_echeance: date, montant: nouveau, montant_ttc: nouveau === x.montant ? x.montant_ttc : null, engagement_termine: false, statut: "actif" } : x)));
    setHistoLocal((h) => [
      { id: `demo-h-${Date.now()}`, element_id: e.id, nom: e.nom, date_renouvellement: aujourdhuiParis(), ancienne_echeance: e.date_echeance, nouvelle_echeance: date, ancien_montant: e.montant, nouveau_montant: nouveau },
      ...h,
    ]);
  }

  const ficheElement = ouvert?.k === "fiche" ? elements.find((x) => x.id === ouvert.id) : undefined;
  const reglagesTexte = reglages.paliers.map((p) => (p === 0 ? "le jour même" : `J-${p}`)).join(", ");

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo className="text-ink" />
          <div className="ml-auto flex items-center gap-2">
            {demo ? (
              <Link href="/login?mode=inscription" className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90">Créer mon compte</Link>
            ) : (
              <>
                {CONTACT_EMAIL && (
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Mon avis sur Préavéo")}`}
                    className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface hover:text-ink sm:block"
                  >
                    Donner mon avis
                  </a>
                )}
                <MenuCompte email={email} onParametres={() => setOuvert({ k: "parametres" })} />
              </>
            )}
          </div>
        </div>
      </header>

      {demo && (
        <div role="note" className="border-b border-line bg-accent-soft">
          <p className="mx-auto max-w-7xl px-4 py-2.5 text-sm sm:px-6">
            <strong className="font-semibold">Démonstration.</strong> Ces données sont fictives et rien n'est enregistré : tout disparaît quand vous rechargez la page.
          </p>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:pt-10">
        {elements.length === 0 ? (
          <Accueil onAjouter={() => setOuvert({ k: "ajout" })} onImporter={() => setOuvert({ k: "parametres" })} />
        ) : (
          <>
            <h1 className="font-display text-3xl leading-tight sm:text-4xl">Tableau de bord</h1>

            {aTraiter.length > 0 ? (
              <div role="status" className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3 ring-1 ${enRetard > 0 ? "bg-late-soft ring-late/20" : "bg-soon-soft ring-soon/20"}`}>
                <Icon name="alert" size={20} className={enRetard > 0 ? "text-late" : "text-soon"} />
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{titre}.</span>{" "}
                  {enRetard > 0 && <span className="font-medium text-late">{enRetard} en retard. </span>}
                  {prochaine && prochaine.limite && (
                    <>Prochaine date limite : <span className="font-medium">{prochaine.e.nom}</span>, le {fmtDate(prochaine.limite)}.</>
                  )}
                </p>
                <button onClick={() => setVue("traiter")} className="rounded-lg bg-surface px-3 py-1.5 text-sm font-medium ring-1 ring-line hover:bg-paper">Voir</button>
              </div>
            ) : (
              <p className="mt-2 text-muted">
                {titre}.{" "}
                {prochaine && prochaine.limite && (
                  <>Prochaine date limite : <span className="font-medium text-ink">{prochaine.e.nom}</span>, le {fmtDate(prochaine.limite)}.</>
                )}
              </p>
            )}

            <section aria-label="Indicateurs" className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Indicateur icone="calendar" label="Échéances actives" valeur={String(suivies.length)} detail="en cours ou en négociation" onClick={() => setVue("tous")} />
              <Indicateur
                icone="alert" label="À traiter sous 30 jours" valeur={String(aTraiter.length)} ton={aTraiter.length > 0 ? "soon" : undefined}
                detail={enRetard > 0 ? `dont ${enRetard} en retard` : "date limite proche"} onClick={() => setVue("traiter")}
              />
              <Indicateur
                icone="wallet" label="Dépenses annuelles" valeur={total > 0 ? fmtEur(total) : "—"}
                detail={total > 0 ? `récurrentes HT, ${fmtEur(total / 12)} par mois` : "ajoutez des montants"}
              />
              <Indicateur
                icone="refresh" label="Reconductions tacites" valeur={String(tacites.length)}
                detail="se renouvellent sans action" onClick={() => setVue("tacite")}
              />
            </section>

            <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section aria-label="Vos échéances" className="min-w-0">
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
                      aria-label="Ajouter une échéance"
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-ink px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ink/90 sm:ml-auto sm:px-4"
                    >
                      <Icon name="plus" size={16} /> <span className="hidden sm:inline">Ajouter une échéance</span><span className="sm:hidden">Ajouter</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
                    <div className="-mx-4 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Afficher">
                      <div className="flex w-max items-center gap-1.5 sm:w-auto sm:flex-wrap">
                        <span className="mr-1 shrink-0 text-sm text-muted">Statut</span>
                        {VUES.filter((x) => estStatut(x.v) && (x.v === "tous" || compte[x.v] > 0 || vue === x.v)).map((x) => (
                          <button
                            key={x.v}
                            onClick={() => setVue(x.v)}
                            aria-pressed={vue === x.v}
                            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${
                              vue === x.v ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink"
                            }`}
                          >
                            {x.l} <span className={vue === x.v ? "text-white/70" : "text-muted/70"}>{compte[x.v]}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="-mx-4 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer">
                      <div className="flex w-max items-center gap-1.5 sm:w-auto sm:flex-wrap">
                        <span className="mr-1 shrink-0 text-sm text-muted">Filtrer</span>
                        {VUES.filter((x) => !estStatut(x.v) && (x.v === "traiter" || compte[x.v] > 0 || vue === x.v)).map((x) => (
                          <button
                            key={x.v}
                            onClick={() => setVue(vue === x.v ? "tous" : x.v)}
                            aria-pressed={vue === x.v}
                            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${
                              vue === x.v ? "bg-accent text-white" : "bg-accent-soft/60 text-ink hover:bg-accent-soft"
                            }`}
                          >
                            {x.l} <span className={vue === x.v ? "text-white/70" : "text-muted"}>{compte[x.v]}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  {typesPresents.length > 1 && (
                    <div className="-mx-4 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer par type">
                      <div className="flex w-max items-center gap-1.5 sm:w-auto sm:flex-wrap">
                        <span className="mr-1 shrink-0 text-sm text-muted">Type</span>
                        {(["tous", ...typesPresents] as const).map((t) => (
                          <button
                            key={t}
                            onClick={() => setType(t)}
                            aria-pressed={type === t}
                            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors ${
                              type === t ? "bg-accent text-white" : "bg-accent-soft/60 text-ink hover:bg-accent-soft"
                            }`}
                          >
                            {t === "tous" ? "Tous" : TYPE_LABELS[t]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {visibles.length === 0 ? (
                  <div className="rounded-2xl bg-surface px-6 py-12 text-center ring-1 ring-line">
                    <p className="font-medium">Aucune échéance ne correspond.</p>
                    <button onClick={() => { setRecherche(""); setType("tous"); setVue("tous"); }} className="mt-2 text-sm text-accent underline-offset-2 hover:underline">
                      Effacer la recherche et les filtres
                    </button>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {groupesAffiches.map((g) => (
                      <div key={g.titre}>
                        <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
                          {g.titre}
                          <span className="font-normal text-muted">{g.items.length}</span>
                          {g.titre === "Sans échéance" && <Infobulle texte="Documents sans date d'expiration : conservés, mais aucun rappel n'est envoyé." />}
                        </h2>
                        {g.titre === "Sans échéance" && (
                          <p className="mb-2 text-sm text-muted">Pas de date : aucun rappel. Ajoutez une date d'expiration avec « Modifier » pour être prévenu.</p>
                        )}
                        <ul className="divide-y divide-line rounded-2xl bg-surface ring-1 ring-line shadow-[0_1px_2px_rgba(17,27,48,0.05)]">
                          {g.items.map((l) => (
                            <Rangee
                              key={l.e.id}
                              l={l}
                              onVoir={() => setOuvert({ k: "fiche", id: l.e.id })}
                              onModifier={() => setOuvert({ k: "edition", e: l.e })}
                              onAction={(a) => agir(l.e, a)}
                              onSupprimer={() => setOuvert({ k: "supprimer", e: l.e })}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <aside className="space-y-7 lg:sticky lg:top-20 lg:self-start lg:border-l lg:border-line lg:pl-8">
                <section>
                  <h2 className="text-sm font-semibold">Dépenses par fournisseur</h2>
                  {total > 0 ? (
                    <ul className="mt-3 space-y-3">
                      {parFournisseur.slice(0, 6).map(([nom, val]) => (
                        <li key={nom}>
                          <div className="flex justify-between gap-3 text-sm">
                            <span className="truncate" title={nom}>{nom}</span>
                            <span className="shrink-0 tabular-nums text-muted">
                              {fmtEur(val)} <span className="text-xs">({Math.round((val / total) * 100)} %)</span>
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-line">
                            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (val / total) * 100)}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-muted">Ajoutez un montant à vos abonnements et contrats pour voir ce qu'ils coûtent par an.</p>
                  )}
                  {uniques > 0 && (
                    <p className="mt-3 text-sm text-muted">
                      Hors récurrent : <span className="tabular-nums text-ink">{fmtEur(uniques)}</span> de paiements uniques.
                    </p>
                  )}
                  {sansHt > 0 && (
                    <p className="mt-3 text-sm text-muted">
                      {sansHt > 1 ? `${sansHt} échéances n'ont` : "1 échéance n'a"} qu'un prix TTC : non compté dans ces totaux HT.
                    </p>
                  )}
                </section>

                {!demo && (<>
                <section className="border-t border-line pt-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon name="bell" size={16} /> Rappels par e-mail</h2>
                  {!emailActif ? (
                    <p className="mt-2 text-sm text-muted">Pas encore activés sur ce site. En attendant, ajoutez vos dates à votre agenda ci-dessous.</p>
                  ) : !reglages.rappels_actifs ? (
                    <p className="mt-2 text-sm text-muted"><span className="font-medium text-ink">Désactivés.</span> Aucun e-mail n'est envoyé.</p>
                  ) : (
                    <p className="mt-2 text-sm text-muted">
                      <span className="font-medium text-good">Activés.</span> Vous êtes prévenu à : {reglagesTexte}.
                    </p>
                  )}
                  <button onClick={() => setOuvert({ k: "parametres" })} className="mt-2 text-sm font-medium text-accent underline-offset-2 hover:underline">
                    Régler les rappels
                  </button>
                </section>

                <section className="border-t border-line pt-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon name="calendar" size={16} /> Mon agenda</h2>
                  <p className="mt-2 text-sm text-muted">Ajoutez toutes vos dates limites à Outlook, Google Agenda ou Apple Calendrier.</p>
                  <a href="/api/ics" download className="mt-3 inline-flex rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-paper">
                    Télécharger le fichier agenda
                  </a>
                </section>
                </>)}

                {historique.length > 0 && (
                  <section className="border-t border-line pt-6">
                    <h2 className="flex items-center gap-2 text-sm font-semibold"><Icon name="refresh" size={16} /> Derniers renouvellements</h2>
                    <ul className="mt-3 space-y-2.5">
                      {historique.slice(0, 5).map((h) => {
                        const v = variation(h.ancien_montant, h.nouveau_montant);
                        return (
                          <li key={h.id} className="flex items-start justify-between gap-3 text-sm">
                            <span className="min-w-0">
                              <span className="block [overflow-wrap:anywhere]">{h.nom}</span>
                              <span className="block text-xs text-muted">prochaine échéance le {fmtDate(h.nouvelle_echeance, "court")}</span>
                            </span>
                            {v && (
                              <span className={`shrink-0 text-right tabular-nums ${v.delta > 0 ? "text-late" : "text-good"}`}>
                                {v.delta > 0 ? "+" : "−"}{fmtEur(Math.abs(v.delta))}
                                {v.pct !== null && <span className="block text-xs">{fmtPct(v.pct)}</span>}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
              </aside>
            </div>
          </>
        )}
      </main>


      {demo && (ouvert?.k === "ajout" || ouvert?.k === "edition" || ouvert?.k === "parametres") && (
        <Modal title="Disponible avec un compte" onClose={fermer}>
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Dans la démonstration, vous pouvez filtrer, ouvrir une fiche, changer un statut, renouveler et supprimer. L'ajout, la modification, l'import de documents, les rappels et l'export demandent un compte.
            </p>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
              <button onClick={fermer} className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">Continuer la démonstration</button>
              <Link href="/login?mode=inscription" className="rounded-lg bg-ink px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-ink/90">Créer mon compte</Link>
            </div>
          </div>
        </Modal>
      )}
      {!demo && ouvert?.k === "ajout" && (
        <Modal title="Ajouter une échéance" onClose={fermer} wide>
          <ElementForm mode="ajout" onClose={fermer} onDone={termine} />
        </Modal>
      )}
      {ouvert?.k === "fiche" && ficheElement && (
        <Modal title="Fiche de l'échéance" onClose={fermer} wide>
          <Fiche
            e={ficheElement}
            historique={historique.filter((h) => h.element_id === ficheElement.id)}
            onModifier={() => setOuvert({ k: "edition", e: ficheElement })}
            onClose={fermer}
          />
        </Modal>
      )}
      {!demo && ouvert?.k === "edition" && (
        <Modal title="Modifier l'échéance" onClose={fermer} wide>
          <ElementForm mode="edition" element={ouvert.e} documentUrl={ouvert.e.url} onClose={fermer} onDone={termine} />
        </Modal>
      )}
      {ouvert?.k === "renouveler" && (
        <Modal title="Renouveler cette échéance" onClose={fermer}>
          <FormRenouvellement e={ouvert.e} onClose={fermer} onDone={termine} local={demo ? (d, m) => renouvelerLocal(ouvert.e, d, m) : undefined} />
        </Modal>
      )}
      {ouvert?.k === "supprimer" && (
        <Modal title="Supprimer cette échéance ?" onClose={fermer}>
          <FormSuppression e={ouvert.e} onClose={fermer} onDone={termine} local={demo ? () => setLocaux((l) => l.filter((x) => x.id !== ouvert.e.id)) : undefined} />
        </Modal>
      )}
      {!demo && ouvert?.k === "parametres" && (
        <Modal title="Rappels et données" onClose={fermer} wide>
          <Parametres email={email} reglages={reglages} emailActif={emailActif} onClose={fermer} onDone={termine} />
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

function Indicateur({
  icone, label, valeur, detail, ton, onClick,
}: { icone: IconName; label: string; valeur: string; detail: string; ton?: Tone; onClick?: () => void }) {
  const corps = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm text-muted">
        {label}
        <Icon name={icone} size={16} className={ton === "soon" ? "text-soon" : "text-muted/70"} />
      </span>
      <span className={`mt-1 block font-display text-3xl tabular-nums ${ton === "soon" ? "text-soon" : ""}`}>{valeur}</span>
      <span className="mt-0.5 block text-xs text-muted">{detail}</span>
    </>
  );
  const base = "rounded-2xl bg-surface p-4 text-left ring-1 ring-line shadow-[0_1px_2px_rgba(17,27,48,0.05)]";
  return onClick ? (
    <button onClick={onClick} className={`${base} transition-colors hover:ring-accent`}>{corps}</button>
  ) : (
    <div className={base}>{corps}</div>
  );
}

function Rangee({
  l, onVoir, onModifier, onAction, onSupprimer,
}: { l: Ligne; onVoir: () => void; onModifier: () => void; onAction: (a: ActionTraiter) => void; onSupprimer: () => void }) {
  const { e, limite, jours } = l;
  const suivi = estActif(e);
  const s = jours !== null && suivi ? statut(jours) : null;
  const t = s ? TON[s.tone] : TON.idle;
  const d = limite ? new Date(limite + "T00:00:00Z") : null;
  const mois = d?.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }).replace(".", "");
  const annuel = coutAnnuel(e);

  return (
    <li className="relative flex flex-col gap-3 py-4 pl-5 pr-4 first:rounded-t-2xl last:rounded-b-2xl lg:flex-row lg:items-center lg:gap-6 lg:pr-5">
      <span aria-hidden className={`absolute inset-y-3 left-0 w-1 rounded-r ${t.rail}`} />
      <div className="flex min-w-0 flex-1 items-start gap-4 lg:items-center">
        <button
          onClick={onVoir}
          aria-label={`Voir la fiche : ${e.nom}`}
          title={limite ? `Date limite d'action : ${fmtDate(limite)}` : "Pas de date limite d'action"}
          className="w-20 shrink-0 rounded-lg py-1 text-center hover:bg-paper"
        >
          {d ? (
            <>
              <span className="block whitespace-nowrap text-[11px] leading-tight text-muted">Date limite</span>
              <span className="mt-0.5 block text-xs text-muted">{mois}</span>
              <span className="block font-display text-3xl leading-none tabular-nums">{d.getUTCDate()}</span>
              <span className="mt-0.5 block text-[11px] text-muted">{d.getUTCFullYear()}</span>
            </>
          ) : (
            <>
              <Icon name="calendar" className="mx-auto text-muted" />
              <span className="mt-1 block text-[11px] leading-tight text-muted">Sans échéance</span>
            </>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button onClick={onVoir} className="text-left font-medium [overflow-wrap:anywhere] hover:text-accent">
              {e.nom}
            </button>
            {e.url && (
              <a href={e.url} target="_blank" rel="noreferrer" title="Voir le document" className="shrink-0 text-muted hover:text-accent">
                <Icon name="file" size={15} />
                <span className="sr-only">Voir le document</span>
              </a>
            )}
            {e.statut !== "actif" && (
              <span className="rounded bg-paper px-1.5 py-0.5 text-xs font-medium text-ink">{STATUT_LABELS[e.statut]}</span>
            )}
            {e.tacite_reconduction && suivi && (
              <span className="rounded bg-paper px-1.5 py-0.5 text-xs text-ink">Reconduction tacite</span>
            )}
          </div>
          <p className="text-sm text-muted [overflow-wrap:anywhere]">
            {TYPE_LABELS[e.type]}{e.fournisseur ? ` chez ${e.fournisseur}` : ""}
          </p>
          <p className="text-sm text-muted">
            {e.date_echeance ? (
              <>Expiration le {fmtDate(e.date_echeance, "court")} · {preavisDe(e).replace("Pas de préavis", "sans préavis").replace("Non renseigné", "préavis non renseigné").replace(/^(\d)/, "préavis $1")}</>
            ) : (
              e.engagement_termine ? "Engagement terminé, pas de date d'expiration" : "Pas de date d'expiration"
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 lg:justify-end">
        <div className="text-left lg:min-w-[8.5rem] lg:text-right">
          {s && <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${t.pastille}`}>{s.label}</span>}
          {annuel > 0 ? (
            <p className="mt-1 text-xs tabular-nums text-muted">{fmtEur(annuel)} par an</p>
          ) : e.montant ? (
            <p className="mt-1 text-xs tabular-nums text-muted">{fmtEur(e.montant)}</p>
          ) : e.montant_ttc ? (
            <p className="mt-1 text-xs tabular-nums text-muted">{fmtEur(e.montant_ttc)} TTC</p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <MenuTraiter e={e} onAction={onAction} />
          <MenuLigne nom={e.nom} onVoir={onVoir} onModifier={onModifier} onSupprimer={onSupprimer} />
        </div>
      </div>
    </li>
  );
}

function Accueil({ onAjouter, onImporter }: { onAjouter: () => void; onImporter: () => void }) {
  const etapes = [
    { t: "Déposez un document", d: "Un contrat, une assurance, une facture d'abonnement : n'importe quel PDF, même scanné." },
    { t: "Vérifiez les dates", d: "Préavéo repère l'échéance, le préavis et le montant, et signale ce qu'il n'a pas trouvé. Vous corrigez si besoin." },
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
      <p className="mt-9 text-sm font-medium">Comment voulez-vous commencer ?</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          { icone: "file", t: "Déposer un PDF", d: "Contrat, assurance, facture : Préavéo lit les dates et vous les fait vérifier.", f: onAjouter },
          { icone: "plus", t: "Saisir à la main", d: "Vous connaissez la date : renseignez-la en quelques champs.", f: onAjouter },
          { icone: "upload", t: "Importer un tableau", d: "Vous avez déjà un fichier Excel ? Enregistrez-le en CSV et importez-le.", f: onImporter },
        ].map((c) => (
          <button key={c.t} onClick={c.f} className="rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-accent hover:bg-accent-soft/40">
            <span className="grid size-9 place-items-center rounded-lg bg-paper text-accent"><Icon name={c.icone as "file" | "plus" | "upload"} size={18} /></span>
            <span className="mt-3 block font-medium">{c.t}</span>
            <span className="mt-1 block text-sm text-muted">{c.d}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
