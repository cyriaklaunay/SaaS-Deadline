import { aujourdhuiParis, ajouterMois, preavisEnJours, type Historique, type Item, type UnitePreavis } from "./types";

// Données FICTIVES de la démonstration. Ce fichier ne lit aucune base de données :
// il fabrique tout en mémoire, à partir de la date du jour (Europe/Paris).
const ajd = () => new Date(aujourdhuiParis() + "T00:00:00Z");
const plus = (jours: number) => new Date(ajd().getTime() + jours * 86_400_000).toISOString().slice(0, 10);

type Modele = {
  nom: string; fournisseur: string | null; type: Item["type"]; statut?: Item["statut"]; dans: number | null;
  pv: number; pu: UnitePreavis; tacite?: boolean; montant: number | null; ttc?: number; periodicite: Item["periodicite"]; muet?: boolean;
  engagement?: number; notes?: string;
};

const MODELES: Modele[] = [
  { nom: "Contrôle technique du camion", fournisseur: "Centre Exemple", type: "vehicule", dans: -4, pv: 0, pu: "jours", montant: 95, periodicite: "annuel", notes: "Date dépassée : exemple d'échéance en retard." },
  { nom: "Assurance des locaux", fournisseur: "Assureur Exemple", type: "assurance", dans: 40, pv: 15, pu: "jours", tacite: true, montant: 1200, periodicite: "annuel" },
  { nom: "Licence antivirus", fournisseur: "Éditeur Exemple", type: "licence", dans: 100, pv: 1, pu: "mois", tacite: true, montant: 480, periodicite: "annuel" },
  { nom: "Contrat de maintenance", fournisseur: "Prestataire Exemple", type: "contrat", dans: 220, pv: 90, pu: "jours", tacite: true, montant: 1800, periodicite: "annuel" },
  { nom: "Abonnement internet fibre", fournisseur: "Opérateur Exemple", type: "abonnement", dans: 75, pv: 1, pu: "mois", montant: 59.9, ttc: 71.88, periodicite: "mensuel", engagement: 24, notes: "Payé chaque mois, engagement de 24 mois." },
  { nom: "Location du photocopieur", fournisseur: "Bureautique Exemple", type: "equipement", statut: "negociation", dans: 130, pv: 3, pu: "mois", montant: 150, periodicite: "trimestriel", notes: "En discussion pour baisser le loyer." },
  { nom: "Ancien contrat de téléphonie", fournisseur: "Opérateur Exemple", type: "contrat", statut: "resilie", dans: 25, pv: 30, pu: "jours", montant: 45, periodicite: "mensuel", notes: "Résilié : encore payé jusqu'à la fin du contrat." },
  { nom: "Garantie du serveur", fournisseur: null, type: "garantie", dans: null, pv: 0, pu: "jours", montant: null, periodicite: "unique", muet: true, notes: "Pas de date indiquée sur le document." },
];

export function demoElements(): Item[] {
  return MODELES.map((m, i) => ({
    id: `demo-${i + 1}`,
    type: m.type,
    nom: m.nom,
    fournisseur: m.fournisseur,
    date_debut: m.dans === null ? null : ajouterMois(plus(m.dans), -(m.engagement ?? 12)),
    date_echeance: m.dans === null ? null : plus(m.dans),
    preavis_jours: preavisEnJours(m.pv, m.pu),
    preavis_valeur: m.pv,
    preavis_unite: m.pu,
    preavis_connu: !m.muet,
    statut: m.statut ?? "actif",
    tacite_reconduction: m.tacite ?? false,
    tacite_connue: !m.muet,
    engagement_termine: false,
    montant: m.montant,
    montant_ttc: m.ttc ?? null,
    periodicite: m.periodicite,
    duree_engagement_mois: m.engagement ?? null,
    document_path: null,
    notes: m.notes ?? null,
  }));
}

export function demoHistorique(elements: Item[]): Historique[] {
  const assurance = elements.find((e) => e.nom === "Assurance des locaux")!;
  const licence = elements.find((e) => e.nom === "Licence antivirus")!;
  return [
    {
      id: "demo-h1", element_id: assurance.id, nom: assurance.nom, date_renouvellement: plus(-325),
      ancienne_echeance: plus(-325), nouvelle_echeance: plus(40), ancien_montant: 1000, nouveau_montant: 1200,
    },
    {
      id: "demo-h2", element_id: licence.id, nom: licence.nom, date_renouvellement: plus(-265),
      ancienne_echeance: plus(-265), nouvelle_echeance: plus(100), ancien_montant: 480, nouveau_montant: 480,
    },
  ];
}
