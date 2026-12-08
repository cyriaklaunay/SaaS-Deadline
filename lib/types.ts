export const TYPES = ["contrat","assurance","garantie","licence","abonnement","vehicule","equipement","entretien","autre"] as const;
export const PERIODES = ["mensuel","trimestriel","annuel","unique"] as const;

export type Element = {
  id: string;
  type: (typeof TYPES)[number];
  nom: string;
  fournisseur: string | null;
  date_debut: string | null;
  date_echeance: string;
  preavis_jours: number;
  tacite_reconduction: boolean;
  montant: number | null;
  periodicite: (typeof PERIODES)[number];
  document_path: string | null;
  notes: string | null;
};

const FACTEUR = { mensuel: 12, trimestriel: 4, annuel: 1, unique: 0 } as const;

/** Coût annuel équivalent (un paiement unique ne compte pas comme récurrent). */
export function coutAnnuel(e: Pick<Element, "montant" | "periodicite">) {
  return (e.montant ?? 0) * FACTEUR[e.periodicite];
}

const parse = (iso: string) => new Date(iso + "T00:00:00Z");
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function joursRestants(dateIso: string, from = new Date()) {
  const today = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  return Math.round((parse(dateIso).getTime() - today) / 86_400_000);
}

/** Date limite pour résilier ou renégocier = échéance − préavis. */
export function dateLimite(e: Pick<Element, "date_echeance" | "preavis_jours">) {
  const d = parse(e.date_echeance);
  d.setUTCDate(d.getUTCDate() - e.preavis_jours);
  return fmt(d);
}

/** Prochaine échéance après renouvellement. */
export function prochaineEcheance(e: Pick<Element, "date_echeance" | "periodicite">) {
  const d = parse(e.date_echeance);
  const jour = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + { mensuel: 1, trimestriel: 3, annuel: 12, unique: 12 }[e.periodicite]);
  // Évite le débordement (31 janv. + 1 mois = 28 févr., pas 3 mars)
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(jour, fin));
  return fmt(d);
}
