export const TYPES = ["contrat","assurance","garantie","licence","abonnement","vehicule","equipement","entretien","autre"] as const;
export const PERIODES = ["mensuel","trimestriel","annuel","unique"] as const;
export const STATUTS = ["actif","negociation","resilie","archive"] as const;
export const UNITES = ["jours","semaines","mois"] as const;

export type TypeElement = (typeof TYPES)[number];
export type Periodicite = (typeof PERIODES)[number];
export type StatutElement = (typeof STATUTS)[number];
export type UnitePreavis = (typeof UNITES)[number];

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

export const STATUT_LABELS: Record<StatutElement, string> = {
  actif: "En cours",
  negociation: "En négociation",
  resilie: "Résilié",
  archive: "Archivé",
};

export const UNITE_LABELS: Record<UnitePreavis, { un: string; plusieurs: string }> = {
  jours: { un: "jour", plusieurs: "jours" },
  semaines: { un: "semaine", plusieurs: "semaines" },
  mois: { un: "mois", plusieurs: "mois" },
};

export type Element = {
  id: string;
  type: TypeElement;
  nom: string;
  fournisseur: string | null;
  date_debut: string | null;
  /** null = document sans date d'échéance : classé dans « Sans échéance », aucun rappel. */
  date_echeance: string | null;
  /** Équivalent en jours (approximatif pour les mois) : conservé pour compatibilité. */
  preavis_jours: number;
  preavis_valeur: number;
  preavis_unite: UnitePreavis;
  /** false = préavis non renseigné (à ne pas confondre avec « pas de préavis », valeur 0). */
  preavis_connu: boolean;
  statut: StatutElement;
  tacite_reconduction: boolean;
  /** false = le document n'en parle pas (à ne pas confondre avec « non »). */
  tacite_connue: boolean;
  /** true = le document indique que la période d'engagement est terminée. */
  engagement_termine: boolean;
  /** Prix HT par période. Tous les totaux sont en HT. */
  montant: number | null;
  /** Prix TTC par période, s'il est connu. Jamais additionné au HT. */
  montant_ttc: number | null;
  periodicite: Periodicite;
  /** Durée d'un engagement (en mois), distincte de la fréquence de paiement. null = inconnue. */
  duree_engagement_mois: number | null;
  document_path: string | null;
  notes: string | null;
};

/** Élément avec lien temporaire vers son PDF. */
export type Item = Element & { url?: string };

export type Historique = {
  id: string;
  element_id: string;
  nom: string;
  date_renouvellement: string;
  ancienne_echeance: string | null;
  nouvelle_echeance: string;
  ancien_montant: number | null;
  nouveau_montant: number | null;
};

export type Reglages = { rappels_actifs: boolean; paliers: number[] };
export const PALIERS_PAR_DEFAUT = [90, 30, 7, 0];
/** Paliers proposés dans les réglages : jours avant la date limite (0 = le jour même). */
export const PALIERS_DISPONIBLES = [90, 60, 30, 14, 7, 1, 0];

/** Un élément suivi activement (rappels, indicateurs) : en cours ou en négociation. */
export const estActif = (e: Pick<Element, "statut">) => e.statut === "actif" || e.statut === "negociation";

/**
 * Une échéance génère encore des dépenses si elle est suivie, ou si elle est résiliée mais pas encore expirée
 * (on paie jusqu'à la fin effective du contrat).
 */
export function genereDesDepenses(e: Pick<Element, "statut" | "date_echeance">, from = new Date()) {
  if (estActif(e)) return true;
  return e.statut === "resilie" && e.date_echeance !== null && joursRestants(e.date_echeance, from) >= 0;
}

const FACTEUR = { mensuel: 12, trimestriel: 4, annuel: 1, unique: 0 } as const;

/** Coût annuel équivalent (un paiement unique ne compte pas comme récurrent). */
export function coutAnnuel(e: Pick<Element, "montant" | "periodicite">) {
  return (e.montant ?? 0) * FACTEUR[e.periodicite];
}

// Toutes les dates sont manipulées en UTC pour éviter les décalages d'un jour.
const parse = (iso: string) => new Date(iso + "T00:00:00Z");
const fmt = (d: Date) => d.toISOString().slice(0, 10);

/** Une date saisie à la main doit tomber dans une plage crédible (évite 0026 ou 2262 par faute de frappe). */
export function datePlausible(iso: string) {
  return dateValide(iso) && iso >= "1990-01-01" && iso <= "2100-12-31";
}

/** true si la chaîne est une vraie date AAAA-MM-JJ (refuse 2026-02-31). */
export function dateValide(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = parse(iso);
  return !Number.isNaN(d.getTime()) && fmt(d) === iso;
}

/**
 * Date du jour en France (Europe/Paris), au format AAAA-MM-JJ.
 * Les serveurs et certains navigateurs sont en UTC : entre minuit et 1 h/2 h du matin à Paris,
 * la date UTC serait celle de la veille et décalerait tous les « dans X jours ».
 */
export function aujourdhuiParis(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function joursRestants(dateIso: string, from = new Date()) {
  const today = parse(aujourdhuiParis(from)).getTime();
  return Math.round((parse(dateIso).getTime() - today) / 86_400_000);
}

export function ajouterJours(iso: string, jours: number) {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + jours);
  return fmt(d);
}

/** Ajoute des mois sans déborder (31 janv. + 1 mois = 28 févr., pas 3 mars). */
export function ajouterMois(iso: string, mois: number) {
  const d = parse(iso);
  const jour = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + mois);
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(jour, fin));
  return fmt(d);
}

/** Préavis converti en jours (approximation : 1 mois = 30 jours). Sert au champ historique preavis_jours. */
export function preavisEnJours(valeur: number, unite: UnitePreavis) {
  return unite === "jours" ? valeur : unite === "semaines" ? valeur * 7 : valeur * 30;
}

export function libellePreavis(valeur: number, unite: UnitePreavis) {
  if (valeur <= 0) return "Pas de préavis";
  const u = UNITE_LABELS[unite];
  return `${valeur} ${valeur > 1 ? u.plusieurs : u.un}`;
}

/** Libellé du préavis d'une échéance, en distinguant « pas de préavis » et « non renseigné ». */
export function preavisDe(e: Pick<Element, "preavis_valeur" | "preavis_unite" | "preavis_connu">) {
  return e.preavis_connu === false ? "Non renseigné" : libellePreavis(e.preavis_valeur, e.preavis_unite);
}

/**
 * Date limite pour résilier ou renégocier = échéance − préavis.
 * Les semaines et les jours se soustraient en jours ; les mois en mois calendaires.
 * Renvoie null s'il n'y a pas d'échéance.
 */
export function dateLimite(e: Pick<Element, "date_echeance" | "preavis_valeur" | "preavis_unite">) {
  if (!e.date_echeance) return null;
  if (e.preavis_unite === "mois") return ajouterMois(e.date_echeance, -e.preavis_valeur);
  const d = parse(e.date_echeance);
  d.setUTCDate(d.getUTCDate() - preavisEnJours(e.preavis_valeur, e.preavis_unite));
  return fmt(d);
}

/**
 * Prochaine échéance proposée au renouvellement.
 * On utilise la durée d'engagement si elle est connue (contrat de 12 mois payé chaque mois : +12 mois).
 * Sinon on retombe sur la fréquence de paiement, comme avant.
 */
export function prochaineEcheance(e: { date_echeance: string; periodicite: Periodicite; duree_engagement_mois?: number | null }) {
  const parFrequence = { mensuel: 1, trimestriel: 3, annuel: 12, unique: 12 }[e.periodicite];
  return ajouterMois(e.date_echeance, e.duree_engagement_mois ?? parFrequence);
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

/** Variation de prix entre deux montants (null si l'un manque ou si le prix est inchangé). */
export function variation(ancien: number | null, nouveau: number | null) {
  if (ancien == null || nouveau == null) return null;
  const delta = Math.round((nouveau - ancien) * 100) / 100;
  if (delta === 0) return null;
  return { delta, pct: ancien > 0 ? (delta / ancien) * 100 : null };
}

export function fmtPct(p: number) {
  return `${p > 0 ? "+" : "−"}${Math.abs(p).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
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

/**
 * Palier de rappel à envoyer : le plus proche déjà franchi (ex. 25 jours restants → palier 30).
 * undefined si aucun palier n'est atteint, ou si la date limite est dépassée depuis plus de 7 jours.
 */
export function choisirPalier(jours: number, paliers: number[]) {
  if (jours < -7) return undefined;
  const franchis = paliers.filter((p) => jours <= p);
  return franchis.length ? Math.min(...franchis) : undefined;
}
