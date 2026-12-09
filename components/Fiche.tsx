"use client";
import {
  PERIODE_LABELS, PERIODE_SUFFIXE, STATUT_LABELS, TYPE_LABELS, coutAnnuel, dateLimite, fmtDate, fmtEur, fmtPct,
  joursRestants, libellePreavis, statut, variation, type Historique, type Item,
} from "@/lib/types";
import { Icon } from "./icons";

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

/** Fiche complète d'une échéance : toutes les informations, le document et l'historique des renouvellements. */
export default function Fiche({
  e, historique, onModifier, onClose,
}: { e: Item; historique: Historique[]; onModifier: () => void; onClose: () => void }) {
  const limite = dateLimite(e);
  const s = limite ? statut(joursRestants(limite)) : null;
  const annuel = coutAnnuel(e);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted">
          {TYPE_LABELS[e.type]}{e.fournisseur ? ` chez ${e.fournisseur}` : ""} · {STATUT_LABELS[e.statut]}
        </p>
        <h3 className="mt-1 font-display text-2xl leading-tight [overflow-wrap:anywhere]">{e.nom}</h3>
      </div>

      <div className={`rounded-xl px-4 py-3.5 ${limite ? "bg-accent-soft" : "bg-paper text-muted"}`}>
        {limite ? (
          <p className="text-sm">
            <strong className="font-semibold">Date limite d'action : {fmtDate(limite)}</strong>
            {s && <span className="text-muted"> ({s.label.toLowerCase()})</span>}
            <span className="mt-0.5 block text-muted">
              C'est le dernier jour pour résilier ou renégocier avant l'expiration du {fmtDate(e.date_echeance!)}.
            </span>
          </p>
        ) : (
          <p className="text-sm">Pas d'échéance : aucun rappel n'est envoyé. Ajoutez une date avec « Modifier » pour être prévenu.</p>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Info label="Expiration">{e.date_echeance ? fmtDate(e.date_echeance) : "Non renseignée"}</Info>
        <Info label="Préavis">{libellePreavis(e.preavis_valeur, e.preavis_unite)}</Info>
        <Info label="Début">{e.date_debut ? fmtDate(e.date_debut) : "Non renseigné"}</Info>
        <Info label="Reconduction tacite">{e.tacite_reconduction ? "Oui, se renouvelle seul" : "Non"}</Info>
        <Info label="Montant HT">
          {e.montant != null ? `${fmtEur(e.montant)} (${PERIODE_LABELS[e.periodicite].toLowerCase()})` : "Non renseigné"}
        </Info>
        <Info label="Coût annuel">
          {annuel > 0 ? `${fmtEur(annuel)} ${PERIODE_SUFFIXE.annuel}` : e.montant != null ? "Paiement unique, non récurrent" : "—"}
        </Info>
      </dl>

      {e.notes && (
        <div>
          <p className="text-sm text-muted">Notes</p>
          <p className="mt-0.5 whitespace-pre-line [overflow-wrap:anywhere]">{e.notes}</p>
        </div>
      )}

      {e.url ? (
        <a href={e.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl bg-paper px-4 py-3 text-sm font-medium hover:bg-line/60">
          <Icon name="file" className="text-accent" /> Voir le document original
        </a>
      ) : (
        <p className="text-sm text-muted">Aucun document joint.</p>
      )}

      <section>
        <h4 className="font-display text-lg">Historique des renouvellements</h4>
        {historique.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Pas encore de renouvellement. Chaque renouvellement enregistré apparaîtra ici avec la variation de prix.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-xl ring-1 ring-line">
            {historique.map((h) => {
              const v = variation(h.ancien_montant, h.nouveau_montant);
              return (
                <li key={h.id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
                  <span>
                    <span className="block font-medium">Renouvelé le {fmtDate(h.date_renouvellement, "court")}</span>
                    <span className="block text-muted">Nouvelle échéance : {fmtDate(h.nouvelle_echeance, "court")}</span>
                  </span>
                  <span className="text-right">
                    {h.nouveau_montant != null && <span className="block tabular-nums">{fmtEur(h.nouveau_montant)}</span>}
                    {v ? (
                      <span className={`block text-xs tabular-nums ${v.delta > 0 ? "text-late" : "text-good"}`}>
                        {v.delta > 0 ? "+" : "−"}{fmtEur(Math.abs(v.delta))}{v.pct !== null && ` (${fmtPct(v.pct)})`}
                      </span>
                    ) : (
                      <span className="block text-xs text-muted">prix inchangé</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-xl border border-line px-5 py-2.5 text-sm font-medium hover:bg-paper">Fermer</button>
        <button type="button" onClick={onModifier} className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/90">
          <Icon name="edit" size={15} /> Modifier
        </button>
      </div>
    </div>
  );
}
