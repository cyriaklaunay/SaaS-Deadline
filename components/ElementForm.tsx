"use client";
import { useState, useTransition } from "react";
import { ajouterElement, modifierElement } from "@/app/(app)/actions";
import {
  TYPES, TYPE_LABELS, UNITES, UNITE_LABELS, coutAnnuel, dateLimite, fmtDate, fmtEur, libellePreavis,
  type Element, type Periodicite, type TypeElement, type UnitePreavis,
} from "@/lib/types";
import type { Lecture } from "@/lib/extraction";
import { Icon } from "./icons";
import { Infobulle } from "./menus";

type V = {
  nom: string; fournisseur: string; type: string; periodicite: string;
  date_debut: string; date_echeance: string; preavis_valeur: string; preavis_unite: UnitePreavis;
  montant: string; montant_ttc: string; tacite: Tacite; notes: string; duree: string; termine: boolean;
};
type Tacite = "oui" | "non" | "inconnu";
type Champ = keyof V;

const vide: V = {
  nom: "", fournisseur: "", type: "contrat", periodicite: "annuel",
  date_debut: "", date_echeance: "", preavis_valeur: "", preavis_unite: "jours", montant: "", montant_ttc: "", tacite: "inconnu", notes: "", duree: "", termine: false,
};

const LIBELLES: Record<string, string> = {
  nom: "le nom", fournisseur: "le fournisseur", type: "le type", periodicite: "la fréquence de paiement",
  date_debut: "la date de début", date_echeance: "l'échéance", preavis: "le préavis",
  tacite_reconduction: "la reconduction tacite", montant: "le montant HT", montant_ttc: "le montant TTC",
};

const MAX_OCTETS = 4 * 1024 * 1024;

const FREQUENCES: { v: Periodicite; l: string; d: string }[] = [
  { v: "mensuel", l: "Chaque mois", d: "Abonnement mensuel" },
  { v: "trimestriel", l: "Chaque trimestre", d: "Tous les 3 mois" },
  { v: "annuel", l: "Chaque année", d: "Une fois par an" },
  { v: "unique", l: "Une seule fois", d: "Paiement unique" },
];

const base =
  "w-full rounded-xl border bg-surface px-3.5 py-3 text-[15px] outline-none transition-colors placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/15";

function Etiquette({ texte, detecte, douteux, aide, info }: { texte: string; detecte?: boolean; douteux?: boolean; aide?: string; info?: string }) {
  return (
    <span className="mb-1.5 flex items-center gap-2 text-sm font-medium">
      {texte}
      {info && <Infobulle texte={info} />}
      {detecte && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">détecté</span>}
      {douteux && <span className="rounded-full bg-near-soft px-2 py-0.5 text-xs font-medium text-near">à vérifier</span>}
      {aide && <span className="font-normal text-muted">{aide}</span>}
    </span>
  );
}

function Section({ titre, description, children }: { titre: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-6 first:border-0 first:pt-0">
      <h3 className="font-display text-lg leading-tight">{titre}</h3>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export default function ElementForm({
  mode, element, documentUrl, onClose, onDone,
}: {
  mode: "ajout" | "edition";
  element?: Element;
  documentUrl?: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [v, setV] = useState<V>(
    element
      ? {
          nom: element.nom,
          fournisseur: element.fournisseur ?? "",
          type: element.type,
          periodicite: element.periodicite,
          date_debut: element.date_debut ?? "",
          date_echeance: element.date_echeance ?? "",
          preavis_valeur: element.preavis_connu === false ? "" : String(element.preavis_valeur),
          preavis_unite: element.preavis_unite,
          montant: element.montant != null ? String(element.montant).replace(".", ",") : "",
          montant_ttc: element.montant_ttc != null ? String(element.montant_ttc).replace(".", ",") : "",
          tacite: element.tacite_reconduction ? "oui" : element.tacite_connue === false ? "inconnu" : "non",
          termine: element.engagement_termine ?? false,
          notes: element.notes ?? "",
          duree: element.duree_engagement_mois != null ? String(element.duree_engagement_mois) : "",
        }
      : vide
  );
  const [detectes, setDetectes] = useState<Set<Champ>>(new Set());
  const [incertains, setIncertains] = useState<Set<Champ>>(new Set());
  const [absents, setAbsents] = useState<string[]>([]);
  const [avis, setAvis] = useState<Pick<Lecture, "facture" | "prix_calcule" | "prix_a_preciser"> | null>(null);
  const [lienDoc, setLienDoc] = useState<string | null>(documentUrl ?? null);
  const [docPath, setDocPath] = useState("");
  const [nomFichier, setNomFichier] = useState("");
  const [etat, setEtat] = useState<"repos" | "analyse" | "lu" | "manuel" | "erreur">("repos");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [survol, setSurvol] = useState(false);
  const [envoi, demarrer] = useTransition();

  const maj = (k: Champ, val: string | boolean) => setV((p) => ({ ...p, [k]: val }));
  const ia = (k: Champ) => detectes.has(k) && !incertains.has(k);
  const dout = (k: Champ) => incertains.has(k);
  const cls = (k: Champ) =>
    `${base} ${dout(k) ? "border-near/60 bg-near-soft/60" : ia(k) ? "border-accent/50 bg-accent-soft/50" : "border-line"}`;

  async function lireFichier(file: File) {
    setErreur("");
    if (file.type !== "application/pdf") {
      setEtat("erreur");
      return setMessage("Ce fichier n'est pas un PDF. Choisissez un document au format PDF.");
    }
    if (file.size > MAX_OCTETS) {
      setEtat("erreur");
      return setMessage("Ce document est trop lourd (4 Mo maximum). Réduisez-le ou remplissez les champs à la main.");
    }
    setEtat("analyse");
    setMessage("");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await fetch("/api/extract", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) {
        setEtat("erreur");
        return setMessage(j.error || "Le document n'a pas pu être envoyé. Réessayez.");
      }
      setDocPath(j.document_path);
      setLienDoc(j.document_url ?? null);
      setNomFichier(file.name);
      const x: Lecture["extracted"] | null = j.extracted;
      if (!x) {
        setEtat("manuel");
        return setMessage(j.warning || "");
      }
      const trouves = new Set<Champ>();
      const absentsLus: string[] = [];
      setV((p) => {
        const n = { ...p };
        // Document changé : ce qui venait du précédent ne doit pas rester.
        for (const k of detectes) (n as Record<string, unknown>)[k] = vide[k];
        const pose = (k: Champ, val: string | boolean | null | undefined) => {
          if (val === null || val === undefined || val === "") return;
          (n as Record<string, unknown>)[k] = val;
          trouves.add(k);
        };
        pose("nom", x.nom);
        pose("fournisseur", x.fournisseur);
        pose("type", x.type);
        pose("periodicite", x.periodicite);
        pose("date_debut", x.date_debut);
        pose("date_echeance", x.date_echeance);
        if (x.preavis_valeur !== null) { pose("preavis_valeur", String(x.preavis_valeur)); n.preavis_unite = x.preavis_unite; }
        if (x.montant !== null) pose("montant", String(x.montant).replace(".", ","));
        if (x.montant_ttc !== null) pose("montant_ttc", String(x.montant_ttc).replace(".", ","));
        if (x.tacite_reconduction !== null) pose("tacite", x.tacite_reconduction ? "oui" : "non");
        n.termine = x.engagement_termine;
        for (const [cle, val] of [
          ["date_echeance", x.date_echeance], ["preavis", x.preavis_valeur], ["montant", x.montant], ["montant_ttc", x.montant_ttc],
          ["periodicite", x.periodicite], ["fournisseur", x.fournisseur], ["tacite_reconduction", x.tacite_reconduction],
        ] as const) if (val === null) absentsLus.push(cle);
        return n;
      });
      const doutes = new Set<Champ>(
        ((j.incertains ?? []) as string[]).map((k) => (k === "preavis" ? "preavis_valeur" : k === "tacite_reconduction" ? "tacite" : k) as Champ)
      );
      setDetectes(trouves);
      setIncertains(doutes);
      setAbsents(absentsLus);
      setAvis({ facture: j.facture, prix_calcule: j.prix_calcule, prix_a_preciser: j.prix_a_preciser });
      setEtat("lu");
      setMessage("");
    } catch {
      setEtat("erreur");
      setMessage("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
  }

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    if (v.date_debut && v.date_echeance && v.date_debut > v.date_echeance) return setErreur("La date de début doit être avant la date d'expiration.");
    const fd = new FormData();
    fd.set("nom", v.nom);
    fd.set("fournisseur", v.fournisseur);
    fd.set("type", v.type);
    fd.set("periodicite", v.periodicite);
    fd.set("date_debut", v.date_debut);
    fd.set("date_echeance", v.date_echeance);
    fd.set("preavis_valeur", v.preavis_valeur);
    fd.set("preavis_unite", v.preavis_unite);
    fd.set("notes", v.notes);
    fd.set("duree_engagement_mois", v.duree);
    fd.set("montant", v.montant);
    fd.set("montant_ttc", v.montant_ttc);
    fd.set("tacite", v.tacite);
    if (v.termine) fd.set("engagement_termine", "on");
    if (docPath) fd.set("document_path", docPath);
    demarrer(async () => {
      const r = mode === "edition" && element ? await modifierElement(element.id, fd) : await ajouterElement(fd);
      if (r.ok) onDone(mode === "edition" ? "Modifications enregistrées." : "Échéance ajoutée.");
      else setErreur(r.error);
    });
  }

  const preavis = Number(v.preavis_valeur) || 0;
  const limite = /^\d{4}-\d{2}-\d{2}$/.test(v.date_echeance)
    ? dateLimite({ date_echeance: v.date_echeance, preavis_valeur: preavis, preavis_unite: v.preavis_unite })
    : null;
  const montant = Number(v.montant.replace(/\s/g, "").replace(",", "."));
  const parAn =
    v.montant && Number.isFinite(montant) && v.periodicite !== "unique"
      ? coutAnnuel({ montant, periodicite: v.periodicite as Periodicite })
      : null;

  return (
    <form onSubmit={envoyer} className="space-y-6">
      {mode === "ajout" && (
        <div>
          {etat === "repos" || etat === "erreur" ? (
            <label
              onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
              onDragLeave={() => setSurvol(false)}
              onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files?.[0]; if (f) lireFichier(f); }}
              className={`group flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 transition-colors ${
                survol ? "border-accent bg-accent-soft" : "border-line bg-paper/60 hover:border-accent/60 hover:bg-accent-soft/50"
              }`}
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <Icon name="upload" size={22} />
              </span>
              <span className="min-w-0">
                <span className="block font-medium">Déposez un PDF pour remplir automatiquement</span>
                <span className="block text-sm text-muted">Contrat, assurance, facture… Vous vérifiez avant d'enregistrer.</span>
              </span>
              <span className="ml-auto hidden shrink-0 rounded-lg bg-surface px-3 py-2 text-sm font-medium ring-1 ring-line group-hover:ring-accent sm:block">Choisir un fichier</span>
              <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && lireFichier(e.target.files[0])} />
            </label>
          ) : etat === "analyse" ? (
            <div className="flex items-center gap-3 rounded-2xl bg-accent-soft px-5 py-5 text-accent" role="status">
              <Icon name="spinner" className="spin" size={22} />
              <span className="font-medium">Lecture du document en cours… quelques secondes.</span>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl bg-good-soft px-5 py-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-good text-white"><Icon name="check" size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{nomFichier}</span>
                <span className="block text-sm text-good">{etat === "lu" ? "Document lu" : "Document enregistré"}</span>
              </span>
              {lienDoc && (
                <a href={lienDoc} target="_blank" rel="noreferrer" className="shrink-0 text-sm font-medium text-accent underline-offset-2 hover:underline">
                  Ouvrir
                </a>
              )}
              <label className="shrink-0 cursor-pointer text-sm font-medium text-accent underline-offset-2 hover:underline">
                Changer
                <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && lireFichier(e.target.files[0])} />
              </label>
            </div>
          )}

          {etat === "erreur" && (
            <p className="mt-2 flex gap-2 text-sm text-late" role="alert"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{message}</p>
          )}
          {etat === "lu" && (
            <div className="mt-2 space-y-1.5 text-sm text-muted">
              <p>
                Les champs en bleu ont été lus dans le document. <strong className="font-medium text-ink">Vérifiez-les</strong> avant d'enregistrer.
              </p>
              {incertains.size > 0 && (
                <p className="flex gap-2 text-near"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                  Lecture incertaine, à vérifier (champs en jaune).
                </p>
              )}
              {avis?.facture && !v.date_echeance && (
                <p className="flex gap-2 text-near"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                  <span>
                    {v.termine ? "Cette facture indique que l'engagement est terminé." : "C'est une facture : elle ne donne pas la date de fin du contrat."} Pour connaître le préavis, consultez le contrat.
                  </span>
                </p>
              )}
              {avis?.prix_a_preciser && <p className="text-near">Le document ne dit pas si le prix est HT ou TTC : vérifiez-le.</p>}
              {avis?.prix_calcule && (
                <p className="text-near">Le prix {avis.prix_calcule.toUpperCase()} n'est pas écrit : il est calculé avec le taux de TVA du document.</p>
              )}
              {absents.length > 0 && (
                <p>Non trouvé dans le document : {absents.map((k) => LIBELLES[k]).join(", ")}. Rien n'a été inventé : complétez si vous le connaissez.</p>
              )}
            </div>
          )}
          {etat === "manuel" && (
            <p className="mt-2 text-sm text-muted">
              Le document est enregistré, mais sa lecture automatique n'a pas fonctionné. Remplissez les champs à la main.
              {message && <span className="mt-1 block text-xs">{message}</span>}
            </p>
          )}
        </div>
      )}

      {mode === "edition" && lienDoc && (
        <a href={lienDoc} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 text-sm font-medium hover:bg-line/60">
          <Icon name="file" className="text-accent" /> Voir le document joint
        </a>
      )}

      <Section titre="De quoi s'agit-il ?">
        <label className="block">
          <Etiquette texte="Nom" detecte={ia("nom")} douteux={dout("nom")} />
          <input className={cls("nom")} value={v.nom} onChange={(e) => maj("nom", e.target.value)} placeholder="Par exemple : Assurance des locaux" required />
        </label>
        <label className="block">
          <Etiquette texte="Fournisseur" detecte={ia("fournisseur")} douteux={dout("fournisseur")} aide="facultatif" />
          <input className={cls("fournisseur")} value={v.fournisseur} onChange={(e) => maj("fournisseur", e.target.value)} placeholder="Qui vous le fournit ?" />
        </label>
        <div>
          <Etiquette texte="Type" detecte={ia("type")} douteux={dout("type")} />
          <div role="radiogroup" aria-label="Type" className="flex flex-wrap gap-2">
            {TYPES.map((t: TypeElement) => {
              const actif = v.type === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={actif}
                  onClick={() => maj("type", t)}
                  className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    actif ? "bg-ink text-white" : "bg-paper text-ink hover:bg-line/70"
                  }`}
                >
                  {TYPE_LABELS[t]}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      <Section titre="Quelles dates ?" description="Préavéo vous prévient avant la date limite d'action : la date d'expiration moins le préavis.">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <Etiquette texte="Date d'expiration" detecte={ia("date_echeance")} douteux={dout("date_echeance")} aide="facultatif" info="Fin du contrat ou prochain renouvellement. Sans date, l'échéance est classée dans « Sans échéance » et aucun rappel n'est envoyé." />
            <input type="date" className={cls("date_echeance")} value={v.date_echeance} onChange={(e) => maj("date_echeance", e.target.value)} />
            <span className="mt-1.5 block text-xs text-muted">Laissez vide s'il n'y en a pas.</span>
          </label>
          <label className="block">
            <Etiquette texte="Date de début" detecte={ia("date_debut")} douteux={dout("date_debut")} aide="facultatif" />
            <input type="date" className={cls("date_debut")} value={v.date_debut} onChange={(e) => maj("date_debut", e.target.value)} />
          </label>
        </div>

        <label className="block">
          <Etiquette texte="Durée d'engagement" aide="facultatif" info="La durée du contrat, différente de la façon dont vous payez. Un contrat d'un an payé chaque mois : engagement 12 mois, fréquence « Chaque mois ». Sert à proposer la bonne prochaine date au renouvellement." />
          <div className="flex items-center gap-3">
            <input type="number" min={1} max={120} inputMode="numeric" className={`${cls("duree")} !w-28`} value={v.duree} onChange={(e) => maj("duree", e.target.value)} placeholder="12" aria-label="Durée d'engagement en mois" />
            <span className="text-sm text-muted">mois</span>
          </div>
        </label>

        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-accent" checked={v.termine} onChange={(e) => maj("termine", e.target.checked)} />
          Ma période d'engagement est terminée
        </label>

        <div>
          <Etiquette texte="Préavis" detecte={ia("preavis_valeur")} douteux={dout("preavis_valeur")} info="Délai à respecter avant l'expiration pour résilier ou renégocier. La date limite d'action = expiration moins préavis." />
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number" min={0} inputMode="numeric" aria-label="Durée du préavis"
              className={`${cls("preavis_valeur")} !w-28`}
              value={v.preavis_valeur} onChange={(e) => maj("preavis_valeur", e.target.value)}
            />
            <div role="radiogroup" aria-label="Unité du préavis" className="inline-flex rounded-xl bg-paper p-1">
              {UNITES.map((u) => {
                const actif = v.preavis_unite === u;
                return (
                  <button
                    key={u} type="button" role="radio" aria-checked={actif}
                    onClick={() => maj("preavis_unite", u)}
                    className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${actif ? "bg-surface shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}
                  >
                    {UNITE_LABELS[u].plusieurs}
                  </button>
                );
              })}
            </div>
          </div>
          {v.preavis_valeur === "" && v.date_echeance && (
            <div role="status" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-near-soft px-3 py-2.5 text-sm text-near">
              <span className="min-w-0 flex-1">Préavis non renseigné : la vraie date limite peut être plus tôt.</span>
              <button type="button" onClick={() => maj("preavis_valeur", "0")} className="shrink-0 rounded-lg bg-surface px-3 py-1.5 font-medium text-ink ring-1 ring-line hover:bg-paper">
                Il n'y a pas de préavis
              </button>
            </div>
          )}
          <span className="mt-1.5 block text-xs text-muted">Combien de temps avant l'échéance faut-il prévenir ? Mettez 0 s'il n'y a pas de préavis, laissez vide si vous ne savez pas.</span>
        </div>

        <div aria-live="polite" className={`flex items-center gap-3 rounded-xl px-4 py-3.5 ${limite ? "bg-accent-soft text-ink" : "bg-paper text-muted"}`}>
          <Icon name="calendar" className={limite ? "text-accent" : ""} />
          {limite ? (
            <p className="text-sm">
              Date limite d'action : <strong className="font-semibold">{fmtDate(limite)}</strong>
              <span className="text-muted"> ({preavis > 0 ? `${libellePreavis(preavis, v.preavis_unite)} avant l'échéance` : "jour de l'échéance"})</span>.
            </p>
          ) : (
            <p className="text-sm">Sans échéance : cette ligne sera classée dans « Sans échéance », sans rappel. Vous pourrez ajouter une date plus tard.</p>
          )}
        </div>
      </Section>

      <Section titre="Combien ça coûte ?">
        <div className="grid gap-4 sm:grid-cols-2">
          {([["montant", "Montant HT", "par période", "59,90"], ["montant_ttc", "Montant TTC", "facultatif", "71,88"]] as const).map(([k, texte, aide, exemple]) => (
            <label key={k} className="block">
              <Etiquette texte={texte} detecte={ia(k)} douteux={dout(k)} aide={aide} />
              <div className="relative">
                <input inputMode="decimal" className={`${cls(k)} pr-10`} value={v[k]} onChange={(e) => maj(k, e.target.value)} placeholder={exemple} />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">€</span>
              </div>
            </label>
          ))}
        </div>
        <div>
          <Etiquette texte="Fréquence" detecte={ia("periodicite")} douteux={dout("periodicite")} info="À quel rythme vous payez. Ce n'est pas la durée du contrat : voir « Durée d'engagement »." />
          <div role="radiogroup" aria-label="Fréquence de paiement" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FREQUENCES.map((f) => {
              const actif = v.periodicite === f.v;
              return (
                <button
                  key={f.v}
                  type="button"
                  role="radio"
                  aria-checked={actif}
                  onClick={() => maj("periodicite", f.v)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    actif ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-line bg-surface hover:border-accent/50"
                  }`}
                >
                  <span className={`block text-sm font-semibold ${actif ? "text-accent" : ""}`}>{f.l}</span>
                  <span className="block text-xs text-muted">{f.d}</span>
                </button>
              );
            })}
          </div>
          {parAn != null && (
            <p className="mt-2.5 text-sm text-muted">
              Cela représente <strong className="font-semibold text-ink">{fmtEur(parAn)} HT par an</strong>.
            </p>
          )}
        </div>
      </Section>

      <Section titre="Renouvellement">
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-4 py-3.5 ${dout("tacite") ? "border-near/60 bg-near-soft/60" : ia("tacite") ? "border-accent/50 bg-accent-soft/50" : "border-line"}`}>
          <span className="min-w-48 flex-1">
            <span className="flex items-center gap-1 text-sm font-medium">Reconduction tacite <Infobulle texte="Le contrat se renouvelle automatiquement si vous ne le résiliez pas avant la date limite d'action." /></span>
            <span className="block text-xs text-muted">Se renouvelle tout seul si vous ne le résiliez pas à temps.</span>
          </span>
          <div role="radiogroup" aria-label="Reconduction tacite" className="inline-flex shrink-0 rounded-xl bg-paper p-1">
            {([["oui", "Oui"], ["non", "Non"], ["inconnu", "Je ne sais pas"]] as const).map(([k, l]) => (
              <button
                key={k} type="button" role="radio" aria-checked={v.tacite === k}
                onClick={() => maj("tacite", k)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${v.tacite === k ? "bg-surface shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <label className="block">
        <Etiquette texte="Notes" aide="facultatif" />
        <textarea
          rows={3} value={v.notes} onChange={(e) => maj("notes", e.target.value)}
          placeholder="Interlocuteur, conditions particulières, numéro de contrat…"
          className={`${base} border-line`}
        />
      </label>

      {erreur && (
        <p className="flex gap-2 rounded-xl bg-late-soft px-4 py-3 text-sm text-late" role="alert">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />{erreur}
        </p>
      )}

      <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line bg-surface px-5 py-4 sm:-mx-6 sm:-mb-6 sm:flex-row sm:justify-end sm:px-6">
        <button type="button" onClick={onClose} className="rounded-xl border border-line px-5 py-2.5 text-sm font-medium hover:bg-paper">Annuler</button>
        <button
          disabled={envoi || etat === "analyse"}
          className="rounded-xl bg-ink px-6 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50"
        >
          {envoi ? "Enregistrement…" : mode === "edition" ? "Enregistrer les modifications" : "Ajouter l'échéance"}
        </button>
      </div>
    </form>
  );
}
