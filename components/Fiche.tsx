"use client";
import {
  PERIODE_LABELS, PERIODE_SUFFIXE, STATUT_LABELS, TYPE_LABELS, coutAnnuel, dateLimite, fmtDate, fmtEur, fmtPct,
  joursRestants, preavisDe, statut, variation, type Historique, type Item,
} from "@/lib/types";
import { Icon } from "./icons";
import { Infobulle } from "./menus";

function Info({ label, aide, children }: { label: string; aide?: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-sm text-muted">{label}{aide && <Infobulle texte={aide} />}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

function Ttc({ n }: { n: number }) {
  return <span className="block text-sm font-normal text-muted">{fmtEur(n)} TTC</span>;
}

/** Fiche complète d'une échéance : toutes les informations, le document et l'historique des renouvellements. */
export default function Fiche({
  e, historique, onModifier, onClose,
}: { e: Item; historique: Historique[]; onModifier: () => void; onClose: () => void }) {
  const limite = dateLimite(e);
  const s = limite ? statut(joursRestants(limite)) : null;
  const annuel = coutAnnuel(e);
  const annuelTtc = coutAnnuel({ montant: e.montant_ttc, periodicite: e.periodicite });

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
            <strong className="font-semibold">Date limite d'action : {fmtDate(limite)}</strong> <Infobulle texte="Dernier jour pour résilier ou renégocier : date d'expiration moins préavis." />
            {s && <span className="text-muted"> ({s.label.toLowerCase()})</span>}
            <span className="mt-0.5 block text-muted">
              Dernier jour pour agir avant l'expiration du {fmtDate(e.date_echeance!)}.
              {e.preavis_connu === false && " Préavis non renseigné : la vraie date limite peut être plus tôt."}
            </span>
          </p>
        ) : e.engagement_termine ? (
          <p className="text-sm">
            <strong className="font-semibold text-ink">Engagement terminé, d'après le document.</strong>
            <span className="mt-0.5 block">Aucune date limite trouvée. C'est le bon moment pour comparer ou renégocier ; vérifiez le préavis dans votre contrat.</span>
          </p>
        ) : (
          <p className="text-sm">Pas d'échéance : aucun rappel n'est envoyé. Ajoutez une date avec « Modifier » pour être prévenu.</p>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Info label="Date d'expiration">{e.date_echeance ? fmtDate(e.date_echeance) : "Non renseignée"}</Info>
        <Info label="Préavis" aide="Délai à respecter avant l'expiration pour résilier ou renégocier.">{preavisDe(e)}</Info>
        <Info label="Date de début">{e.date_debut ? fmtDate(e.date_debut) : "Non renseignée"}</Info>
        <Info label="Reconduction tacite" aide="Le contrat se renouvelle automatiquement si vous ne le résiliez pas à temps.">{e.tacite_reconduction ? "Oui, se renouvelle seul" : e.tacite_connue === false ? "Non renseignée" : "Non"}</Info>
        <Info label="Montant par période (HT)">
          {e.montant != null ? fmtEur(e.montant) : "Non renseigné"}
          {e.montant_ttc != null && <Ttc n={e.montant_ttc} />}
        </Info>
        <Info label="Fréquence de paiement">{PERIODE_LABELS[e.periodicite]}</Info>
        <Info label="Durée d'engagement" aide="La durée du contrat, distincte du rythme de paiement.">{e.duree_engagement_mois ? `${e.duree_engagement_mois} mois` : "Non renseignée"}</Info>
        <Info label="Coût annuel estimé (HT)">
          {annuel > 0 ? `${fmtEur(annuel)} ${PERIODE_SUFFIXE.annuel}` : e.periodicite === "unique" && (e.montant ?? e.montant_ttc) != null ? "Paiement unique, non récurrent" : "—"}
          {annuelTtc > 0 && <Ttc n={annuelTtc} />}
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
