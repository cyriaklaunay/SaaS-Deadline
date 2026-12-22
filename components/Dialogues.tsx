"use client";
import { useState, useTransition } from "react";
import { renouveler, supprimer } from "@/app/(app)/actions";
import { dateValide, fmtDate, fmtEur, fmtPct, prochaineEcheance, variation, type Item } from "@/lib/types";
import { lireMontant } from "@/lib/csv";

const champ =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

/** `local` : mode démonstration, le renouvellement reste dans la page et rien n'est envoyé au serveur. */
export function FormRenouvellement({ e, onClose, onDone, local }: { e: Item & { date_echeance: string }; onClose: () => void; onDone: (m: string) => void; local?: (date: string, montant: number | null) => void }) {
  const [date, setDate] = useState(prochaineEcheance(e));
  const [montant, setMontant] = useState(e.montant != null ? String(e.montant).replace(".", ",") : "");
  const [erreur, setErreur] = useState("");
  const [envoi, demarrer] = useTransition();

  const n = montant.trim() === "" ? null : lireMontant(montant);
  const v = n != null ? variation(e.montant, n) : null;

  function valider(ev: React.FormEvent) {
    ev.preventDefault();
    setErreur("");
    if (!dateValide(date)) return setErreur("Indiquez la nouvelle date d'échéance.");
    if (n === undefined) return setErreur("Le montant doit être un nombre, par exemple 1200 ou 59,90.");
    if (local) {
      local(date, n);
      return onDone(`Renouvelé : prochaine échéance le ${fmtDate(date)}.`);
    }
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
        <input type="date" required value={date} onChange={(x) => setDate(x.target.value)} className={champ} />
        <span className="mt-1 block text-xs text-muted">{e.duree_engagement_mois ? `Proposée d'après la durée d'engagement (${e.duree_engagement_mois} mois).` : "Proposée d'après la fréquence de paiement."} Modifiez-la si besoin.</span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Montant HT (€)</span>
        <input inputMode="decimal" value={montant} onChange={(x) => setMontant(x.target.value)} placeholder="Laissez vide si inchangé" className={champ} />
        {e.montant != null && <span className="mt-1 block text-xs text-muted">Montant actuel : {fmtEur(e.montant)} HT.{e.montant_ttc != null && " Si le prix change, le TTC sera vidé : complétez-le ensuite avec « Modifier »."}</span>}
      </label>
      {v && (
        <p className={`rounded-lg px-3 py-2.5 text-sm ${v.delta > 0 ? "bg-late-soft text-late" : "bg-good-soft text-good"}`}>
          {v.delta > 0 ? "Hausse" : "Baisse"} de {fmtEur(Math.abs(v.delta))}
          {v.pct !== null && <> ({fmtPct(v.pct)})</>} par rapport au prix actuel.
        </p>
      )}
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

export function FormSuppression({ e, onClose, onDone, local }: { e: Item; onClose: () => void; onDone: (m: string) => void; local?: () => void }) {
  const [erreur, setErreur] = useState("");
  const [envoi, demarrer] = useTransition();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        <strong className="font-medium text-ink">{e.nom}</strong> sera supprimé, avec son historique{e.document_path ? " et son document PDF" : ""}. Cette action est définitive.
        Pour le garder sans le suivre, utilisez plutôt « Archiver ».
      </p>
      {erreur && <p role="alert" className="rounded-lg bg-late-soft px-3 py-2.5 text-sm text-late">{erreur}</p>}
      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">Annuler</button>
        <button
          disabled={envoi}
          onClick={() => { if (local) { local(); return onDone("Échéance supprimée."); } demarrer(async () => { const r = await supprimer(e.id); if (r.ok) onDone("Échéance supprimée."); else setErreur(r.error); }); }}
          className="rounded-lg bg-late px-5 py-2.5 text-sm font-semibold text-white hover:bg-late/90 disabled:opacity-50"
        >
          {envoi ? "Suppression…" : "Supprimer"}
        </button>
      </div>
    </div>
  );
}
