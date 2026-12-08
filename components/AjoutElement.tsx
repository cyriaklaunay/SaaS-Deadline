"use client";
import { useRef, useState, useTransition } from "react";
import { ajouterElement } from "@/app/(app)/actions";
import { TYPES, PERIODES } from "@/lib/types";

type Extracted = {
  type: string; nom: string; fournisseur: string | null; date_debut: string | null;
  date_echeance: string | null; preavis_jours: number; tacite_reconduction: boolean;
  montant: number | null; periodicite: string;
} | null;

const champ = "w-full rounded-lg border bg-white p-2.5 text-sm";

export default function AjoutElement() {
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [analyse, setAnalyse] = useState(false);
  const [msg, setMsg] = useState("");
  const [docPath, setDocPath] = useState("");
  const [vals, setVals] = useState<NonNullable<Extracted> | null>(null);
  const [pending, start] = useTransition();

  async function onFile(file: File) {
    setAnalyse(true);
    setMsg("Analyse du document par l'IA…");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await fetch("/api/extract", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setDocPath(j.document_path);
      setVals(j.extracted);
      setMsg(j.extracted ? "Vérifiez les informations détectées avant d'enregistrer." : j.warning);
    } catch (e) {
      setMsg((e as Error).message || "Erreur lors de l'import");
    }
    setAnalyse(false);
  }

  function reset() {
    formRef.current?.reset();
    setVals(null); setDocPath(""); setMsg(""); setOpen(false);
  }

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">
        + Ajouter une échéance
      </button>
    );

  // La clé force le formulaire à reprendre les valeurs détectées par l'IA.
  const key = vals ? JSON.stringify(vals) : "vide";
  return (
    <div className="rounded-xl border bg-white p-5 shadow-sm">
      <label className="mb-4 flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed p-5 text-center text-sm text-slate-600 hover:bg-slate-50">
        <span className="font-medium">Déposer un PDF (contrat, assurance, licence…)</span>
        <span>Les dates et montants seront détectés automatiquement</span>
        <input type="file" accept="application/pdf" className="hidden" disabled={analyse}
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>
      {msg && <p className="mb-3 text-sm text-slate-600">{msg}</p>}

      <form ref={formRef} key={key} action={(fd) => start(async () => { await ajouterElement(fd); reset(); })}
        className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="document_path" value={docPath} />
        <input name="nom" required placeholder="Nom (ex. Assurance flotte)" defaultValue={vals?.nom} className={champ} />
        <input name="fournisseur" placeholder="Fournisseur" defaultValue={vals?.fournisseur ?? ""} className={champ} />
        <select name="type" defaultValue={vals?.type ?? "contrat"} className={champ}>
          {TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select name="periodicite" defaultValue={vals?.periodicite ?? "annuel"} className={champ}>
          {PERIODES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <label className="text-xs text-slate-500">Début
          <input name="date_debut" type="date" defaultValue={vals?.date_debut ?? ""} className={champ} />
        </label>
        <label className="text-xs text-slate-500">Échéance *
          <input name="date_echeance" type="date" required defaultValue={vals?.date_echeance ?? ""} className={champ} />
        </label>
        <label className="text-xs text-slate-500">Préavis (jours)
          <input name="preavis_jours" type="number" min={0} defaultValue={vals?.preavis_jours ?? 0} className={champ} />
        </label>
        <label className="text-xs text-slate-500">Montant (€)
          <input name="montant" type="number" step="0.01" defaultValue={vals?.montant ?? ""} className={champ} />
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input name="tacite_reconduction" type="checkbox" defaultChecked={vals?.tacite_reconduction} />
          Reconduction tacite
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <button disabled={pending || analyse} className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">
            Enregistrer
          </button>
          <button type="button" onClick={reset} className="rounded-lg border px-4 py-2.5 text-sm">Annuler</button>
        </div>
      </form>
    </div>
  );
}
