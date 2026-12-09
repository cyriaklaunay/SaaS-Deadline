"use client";
import { useState, useTransition } from "react";
import { ajouterElement, modifierElement } from "@/app/(app)/actions";
import {
  TYPES, TYPE_LABELS, coutAnnuel, dateLimite, fmtDate, fmtEur, type Element, type Periodicite, type TypeElement,
} from "@/lib/types";
import { Icon } from "./icons";

type V = {
  nom: string; fournisseur: string; type: string; periodicite: string;
  date_debut: string; date_echeance: string; preavis_jours: string; montant: string; tacite: boolean;
};
type Champ = keyof V;

const vide: V = {
  nom: "", fournisseur: "", type: "contrat", periodicite: "annuel",
  date_debut: "", date_echeance: "", preavis_jours: "0", montant: "", tacite: false,
};

type Extrait = {
  nom?: string; fournisseur?: string | null; type?: string; periodicite?: string;
  date_debut?: string | null; date_echeance?: string | null; preavis_jours?: number;
  montant?: number | null; tacite_reconduction?: boolean;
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

function Etiquette({ texte, detecte, aide }: { texte: string; detecte?: boolean; aide?: string }) {
  return (
    <span className="mb-1.5 flex items-center gap-2 text-sm font-medium">
      {texte}
      {detecte && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">détecté</span>}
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
          date_echeance: element.date_echeance,
          preavis_jours: String(element.preavis_jours),
          montant: element.montant != null ? String(element.montant).replace(".", ",") : "",
          tacite: element.tacite_reconduction,
        }
      : vide
  );
  const [detectes, setDetectes] = useState<Set<Champ>>(new Set());
  const [docPath, setDocPath] = useState("");
  const [nomFichier, setNomFichier] = useState("");
  const [etat, setEtat] = useState<"repos" | "analyse" | "lu" | "manuel" | "erreur">("repos");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [survol, setSurvol] = useState(false);
  const [envoi, demarrer] = useTransition();

  const maj = (k: Champ, val: string | boolean) => setV((p) => ({ ...p, [k]: val }));
  const ia = (k: Champ) => detectes.has(k);
  const cls = (k: Champ) => `${base} ${ia(k) ? "border-accent/50 bg-accent-soft/50" : "border-line"}`;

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
      setNomFichier(file.name);
      const x: Extrait | null = j.extracted;
      if (!x) {
        setEtat("manuel");
        return setMessage(j.warning || "");
      }
      const trouves = new Set<Champ>();
      setV((p) => {
        const n = { ...p };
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
        if (x.preavis_jours) pose("preavis_jours", String(x.preavis_jours));
        if (x.montant != null) pose("montant", String(x.montant).replace(".", ","));
        if (x.tacite_reconduction) pose("tacite", true);
        return n;
      });
      setDetectes(trouves);
      setEtat("lu");
      setMessage(x.date_echeance ? "" : "no-date");
    } catch {
      setEtat("erreur");
      setMessage("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
  }

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    const fd = new FormData();
    fd.set("nom", v.nom);
    fd.set("fournisseur", v.fournisseur);
    fd.set("type", v.type);
    fd.set("periodicite", v.periodicite);
    fd.set("date_debut", v.date_debut);
    fd.set("date_echeance", v.date_echeance);
    fd.set("preavis_jours", v.preavis_jours);
    fd.set("montant", v.montant);
    if (v.tacite) fd.set("tacite_reconduction", "on");
    if (docPath) fd.set("document_path", docPath);
    demarrer(async () => {
      const r = mode === "edition" && element ? await modifierElement(element.id, fd) : await ajouterElement(fd);
      if (r.ok) onDone(mode === "edition" ? "Modifications enregistrées." : "Échéance ajoutée.");
      else setErreur(r.error);
    });
  }

  const preavis = Number(v.preavis_jours) || 0;
  const limite = /^\d{4}-\d{2}-\d{2}$/.test(v.date_echeance) ? dateLimite({ date_echeance: v.date_echeance, preavis_jours: preavis }) : null;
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
            <p className="mt-2 text-sm text-muted">
              Les champs en bleu ont été remplis d'après le document. <strong className="font-medium text-ink">Vérifiez-les</strong> avant d'enregistrer.
              {message === "no-date" && <span className="mt-1 block font-medium text-soon">Aucune date d'échéance trouvée : indiquez-la ci-dessous.</span>}
            </p>
          )}
          {etat === "manuel" && (
            <p className="mt-2 text-sm text-muted">
              Le document est enregistré, mais sa lecture automatique n'a pas fonctionné. Remplissez les champs à la main.
              {message && <span className="mt-1 block text-xs">{message}</span>}
            </p>
          )}
        </div>
      )}

      {mode === "edition" && documentUrl && (
        <a href={documentUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 text-sm font-medium hover:bg-line/60">
          <Icon name="file" className="text-accent" /> Voir le document joint
        </a>
      )}

      <Section titre="De quoi s'agit-il ?">
        <label className="block">
          <Etiquette texte="Nom" detecte={ia("nom")} />
          <input className={cls("nom")} value={v.nom} onChange={(e) => maj("nom", e.target.value)} placeholder="Par exemple : Assurance des locaux" required />
        </label>
        <label className="block">
          <Etiquette texte="Fournisseur" detecte={ia("fournisseur")} aide="facultatif" />
          <input className={cls("fournisseur")} value={v.fournisseur} onChange={(e) => maj("fournisseur", e.target.value)} placeholder="Qui vous le fournit ?" />
        </label>
        <div>
          <Etiquette texte="Type" detecte={ia("type")} />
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

      <Section titre="Quelles dates ?" description="Deadline vous prévient avant la date limite : l'échéance moins le préavis.">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <Etiquette texte="Échéance" detecte={ia("date_echeance")} />
            <input type="date" required className={cls("date_echeance")} value={v.date_echeance} onChange={(e) => maj("date_echeance", e.target.value)} />
            <span className="mt-1.5 block text-xs text-muted">Fin du contrat ou prochain renouvellement.</span>
          </label>
          <label className="block">
            <Etiquette texte="Début" detecte={ia("date_debut")} aide="facultatif" />
            <input type="date" className={cls("date_debut")} value={v.date_debut} onChange={(e) => maj("date_debut", e.target.value)} />
          </label>
        </div>

        <label className="block">
          <Etiquette texte="Préavis" detecte={ia("preavis_jours")} />
          <div className="relative sm:max-w-[14rem]">
            <input type="number" min={0} inputMode="numeric" className={`${cls("preavis_jours")} pr-16`} value={v.preavis_jours} onChange={(e) => maj("preavis_jours", e.target.value)} />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">jours</span>
          </div>
          <span className="mt-1.5 block text-xs text-muted">Combien de temps avant l'échéance faut-il prévenir ? Laissez 0 s'il n'y en a pas.</span>
        </label>

        <div aria-live="polite" className={`flex items-center gap-3 rounded-xl px-4 py-3.5 ${limite ? "bg-accent-soft text-ink" : "bg-paper text-muted"}`}>
          <Icon name="calendar" className={limite ? "text-accent" : ""} />
          {limite ? (
            <p className="text-sm">
              Vous devrez agir avant le <strong className="font-semibold">{fmtDate(limite)}</strong>
              <span className="text-muted">{preavis > 0 ? ` (${preavis} jours avant l'échéance)` : " (jour de l'échéance)"}</span>.
            </p>
          ) : (
            <p className="text-sm">Indiquez une échéance pour voir la date limite.</p>
          )}
        </div>
      </Section>

      <Section titre="Combien ça coûte ?">
        <label className="block">
          <Etiquette texte="Montant" detecte={ia("montant")} aide="le prix d'une seule période" />
          <div className="relative sm:max-w-[14rem]">
            <input inputMode="decimal" className={`${cls("montant")} pr-10`} value={v.montant} onChange={(e) => maj("montant", e.target.value)} placeholder="59,90" />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">€</span>
          </div>
        </label>
        <div>
          <Etiquette texte="Vous payez" detecte={ia("periodicite")} />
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
              Cela représente <strong className="font-semibold text-ink">{fmtEur(parAn)} par an</strong>.
            </p>
          )}
        </div>
      </Section>

      <Section titre="Renouvellement">
        <div className={`flex items-center gap-4 rounded-xl border px-4 py-3.5 ${ia("tacite") ? "border-accent/50 bg-accent-soft/50" : "border-line"}`}>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Reconduction tacite</span>
            <span className="block text-xs text-muted">Se renouvelle tout seul si vous ne le résiliez pas à temps.</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={v.tacite}
            aria-label="Reconduction tacite"
            onClick={() => maj("tacite", !v.tacite)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${v.tacite ? "bg-accent" : "bg-line"}`}
          >
            <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${v.tacite ? "translate-x-5" : ""}`} />
          </button>
        </div>
      </Section>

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
