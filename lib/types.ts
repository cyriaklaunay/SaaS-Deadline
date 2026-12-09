export const TYPES = ["contrat","assurance","garantie","licence","abonnement","vehicule","equipement","entretien","autre"] as const;
export const PERIODES = ["mensuel","trimestriel","annuel","unique"] as const;

export type TypeElement = (typeof TYPES)[number];
export type Periodicite = (typeof PERIODES)[number];

export const TYPE_LABELS: Record<TypeElement, string> = {
  contrat: "Contrat",
  assurance: "Assurance",
  garantie: "Garantie",
  licence: "Licence",
  abonnement: "Abonnement",
  vehicule: "Véhicule",
  equipement: "Équipement",
  entretien: "Entretien",
  autre: "Autre",
};

export const PERIODE_LABELS: Record<Periodicite, string> = {
  mensuel: "Chaque mois",
  trimestriel: "Chaque trimestre",
  annuel: "Chaque année",
  unique: "Paiement unique",
};

export const PERIODE_SUFFIXE: Record<Periodicite, string> = {
  mensuel: "par mois",
  trimestriel: "par trimestre",
  annuel: "par an",
  unique: "en une fois",
};

export type Element = {
  id: string;
  type: TypeElement;
  nom: string;
  fournisseur: string | null;
  date_debut: string | null;
  date_echeance: string;
  preavis_jours: number;
  tacite_reconduction: boolean;
  montant: number | null;
  periodicite: Periodicite;
  document_path: string | null;
  notes: string | null;
};

const FACTEUR = { mensuel: 12, trimestriel: 4, annuel: 1, unique: 0 } as const;

/** Coût annuel équivalent (un paiement unique ne compte pas comme récurrent). */
export function coutAnnuel(e: Pick<Element, "montant" | "periodicite">) {
  return (e.montant ?? 0) * FACTEUR[e.periodicite];
}

// Toutes les dates sont manipulées en UTC pour éviter les décalages d'un jour.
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

export function fmtDate(iso: string, style: "long" | "court" = "long") {
  return parse(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function fmtEur(n: number) {
  const entier = Math.abs(n - Math.round(n)) < 0.005;
  return n.toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: entier ? 0 : 2,
    maximumFractionDigits: entier ? 0 : 2,
  });
}

export type Tone = "late" | "soon" | "near" | "idle";

/** Niveau d'urgence et texte lisible pour un nombre de jours restants avant la date limite. */
export function statut(jours: number): { tone: Tone; label: string } {
  if (jours < 0) return { tone: "late", label: `En retard de ${-jours} j` };
  if (jours === 0) return { tone: "soon", label: "Aujourd'hui" };
  if (jours === 1) return { tone: "soon", label: "Demain" };
  if (jours <= 30) return { tone: "soon", label: `Dans ${jours} jours` };
  if (jours <= 90) return { tone: "near", label: `Dans ${jours} jours` };
  return { tone: "idle", label: `Dans ${Math.round(jours / 30.4)} mois` };
}
