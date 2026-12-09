"use client";
import { useState, useTransition } from "react";
import { ajouterElement, modifierElement } from "@/app/(app)/actions";
import {
  PERIODES, PERIODE_LABELS, PERIODE_SUFFIXE, TYPES, TYPE_LABELS,
  coutAnnuel, dateLimite, fmtDate, fmtEur, type Element, type Periodicite,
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

const saisie =
  "w-full rounded-lg border bg-surface px-3 py-2.5 text-[15px] outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/20";

function Champ({
  label, hint, detecte, className = "", children,
}: { label: string; hint?: React.ReactNode; detecte?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 flex items-center gap-2 text-sm font-medium">
        {label}
        {detecte && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-normal text-accent">détecté</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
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
  const cls = (k: Champ) => `${saisie} ${ia(k) ? "border-accent/40 bg-accent-soft/40" : "border-line"}`;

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
  const parAn = v.montant && Number.isFinite(montant) && v.periodicite !== "unique"
    ? coutAnnuel({ montant, periodicite: v.periodicite as Periodicite })
    : null;

  return (
    <form onSubmit={envoyer} className="space-y-5">
      {mode === "ajout" && (
        <div>
          {etat === "repos" || etat === "erreur" ? (
            <label
              onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
              onDragLeave={() => setSurvol(false)}
              onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files?.[0]; if (f) lireFichier(f); }}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                survol ? "border-accent bg-accent-soft" : "border-line hover:border-accent/60 hover:bg-accent-soft/40"
              }`}
            >
              <Icon name="upload" size={26} className="text-accent" />
              <span className="mt-1 font-medium">Déposez votre contrat ou votre facture (PDF)</span>
              <span className="text-sm text-muted">Les dates et le montant sont lus automatiquement. Vous vérifiez avant d'enregistrer.</span>
              <span className="mt-2 rounded-lg border border-line px-3 py-1.5 text-sm font-medium">Choisir un fichier</span>
              <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && lireFichier(e.target.files[0])} />
            </label>
          ) : etat === "analyse" ? (
            <div className="flex items-center gap-3 rounded-xl bg-accent-soft px-4 py-5 text-accent" role="status">
              <Icon name="spinner" className="spin" />
              <span className="font-medium">Lecture du document en cours… (quelques secondes)</span>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
              <Icon name="file" className="shrink-0 text-accent" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{nomFichier}</span>
              <label className="cursor-pointer text-sm text-accent underline-offset-2 hover:underline">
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
              Les champs en bleu ont été détectés dans le document. <strong className="font-medium text-ink">Vérifiez-les</strong> avant d'enregistrer.
              {message === "no-date" && <span className="mt-1 block text-soon">Aucune date d'échéance n'a été trouvée : indiquez-la ci-dessous.</span>}
            </p>
          )}
          {etat === "manuel" && (
            <p className="mt-2 text-sm text-muted">
              Le document est bien enregistré, mais la lecture automatique n'a pas fonctionné. Remplissez les champs à la main.
              {message && <span className="mt-1 block text-xs">{message}</span>}
            </p>
          )}
        </div>
      )}

      {mode === "edition" && documentUrl && (
        <a href={documentUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-medium hover:bg-paper">
          <Icon name="file" className="text-accent" /> Voir le document joint
        </a>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Champ label="Nom" detecte={ia("nom")} className="sm:col-span-2">
          <input className={cls("nom")} value={v.nom} onChange={(e) => maj("nom", e.target.value)} placeholder="Par exemple : Assurance locaux" required />
        </Champ>
        <Champ label="Fournisseur" detecte={ia("fournisseur")}>
          <input className={cls("fournisseur")} value={v.fournisseur} onChange={(e) => maj("fournisseur", e.target.value)} placeholder="Qui vous le fournit ?" />
        </Champ>
        <Champ label="Type" detecte={ia("type")}>
          <select className={cls("type")} value={v.type} onChange={(e) => maj("type", e.target.value)}>
            {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
          </select>
        </Champ>

        <Champ label="Date de début" detecte={ia("date_debut")} hint="Facultatif.">
          <input type="date" className={cls("date_debut")} value={v.date_debut} onChange={(e) => maj("date_debut", e.target.value)} />
        </Champ>
        <Champ label="Date d'échéance" detecte={ia("date_echeance")} hint="Fin du contrat ou prochain renouvellement.">
          <input type="date" required className={cls("date_echeance")} value={v.date_echeance} onChange={(e) => maj("date_echeance", e.target.value)} />
        </Champ>

        <Champ label="Préavis (en jours)" detecte={ia("preavis_jours")} hint="Combien de jours avant l'échéance faut-il prévenir ? Mettez 0 s'il n'y en a pas.">
          <input type="number" min={0} inputMode="numeric" className={cls("preavis_jours")} value={v.preavis_jours} onChange={(e) => maj("preavis_jours", e.target.value)} />
        </Champ>
        <div className="flex items-start sm:pt-6">
          <p className={`w-full rounded-lg px-3 py-2.5 text-sm ${limite ? "bg-paper" : "bg-paper text-muted"}`} aria-live="polite">
            {limite ? (
              <>
                <span className="block text-xs text-muted">Date limite pour agir</span>
                <strong className="font-medium">{fmtDate(limite)}</strong>
                <span className="block text-xs text-muted">{preavis > 0 ? `${preavis} jours avant l'échéance` : "C'est le jour de l'échéance"}</span>
              </>
            ) : "Indiquez une échéance pour voir la date limite."}
          </p>
        </div>

        <Champ label="Montant (€)" detecte={ia("montant")} hint={parAn != null ? `Soit ${fmtEur(parAn)} par an.` : "Le prix d'une seule période."}>
          <input inputMode="decimal" className={cls("montant")} value={v.montant} onChange={(e) => maj("montant", e.target.value)} placeholder="Par exemple : 59,90" />
        </Champ>
        <Champ label="Vous payez" detecte={ia("periodicite")} hint={`Le montant ci-contre est compté ${PERIODE_SUFFIXE[(v.periodicite as Periodicite)] ?? ""}.`}>
          <select className={cls("periodicite")} value={v.periodicite} onChange={(e) => maj("periodicite", e.target.value)}>
            {PERIODES.map((p) => <option key={p} value={p}>{PERIODE_LABELS[p]}</option>)}
          </select>
        </Champ>

        <label className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 sm:col-span-2 ${ia("tacite") ? "border-accent/40 bg-accent-soft/40" : "border-line"}`}>
          <input type="checkbox" className="mt-1 size-4 accent-accent" checked={v.tacite} onChange={(e) => maj("tacite", e.target.checked)} />
          <span>
            <span className="block text-sm font-medium">Reconduction tacite</span>
            <span className="block text-xs text-muted">Se renouvelle tout seul si vous ne le résiliez pas à temps.</span>
          </span>
        </label>
      </div>

      {erreur && <p className="flex gap-2 rounded-lg bg-late-soft px-3 py-2.5 text-sm text-late" role="alert"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{erreur}</p>}

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">Annuler</button>
        <button
          disabled={envoi || etat === "analyse"}
          className="rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50"
        >
          {envoi ? "Enregistrement…" : mode === "edition" ? "Enregistrer les modifications" : "Ajouter l'échéance"}
        </button>
      </div>
    </form>
  );
}
