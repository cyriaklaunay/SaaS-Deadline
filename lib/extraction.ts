import { z } from "zod";
import { PERIODES, TYPES, ajouterJours } from "./types";

export const CHAMPS = [
  "nom", "fournisseur", "type", "date_debut", "date_echeance", "preavis", "tacite_reconduction", "montant", "montant_ttc", "periodicite",
] as const;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null);
const prix = z.number().min(0).nullable().catch(null);

const Reponse = z.object({
  nature: z.enum(["facture", "contrat", "autre"]).catch("autre"),
  type: z.enum(TYPES).nullable().catch(null),
  nom: z.string().nullable().catch(null),
  fournisseur: z.string().nullable().catch(null),
  date_debut: date,
  date_echeance: date,
  periode_facturee_debut: date,
  periode_facturee_fin: date,
  engagement_termine: z.boolean().catch(false),
  preavis_valeur: z.number().int().min(0).nullable().catch(null),
  preavis_unite: z.enum(["jours", "semaines", "mois"]).catch("jours"),
  tacite_reconduction: z.boolean().nullable().catch(null),
  montant_ht: prix,
  montant_ttc: prix,
  montant_sans_precision: prix,
  taux_tva: z.number().min(0).max(100).nullable().catch(null),
  periodicite: z.enum(PERIODES).nullable().catch(null),
  incertains: z.array(z.string()).catch([]),
});

export const PROMPT = `Tu analyses un document (contrat, assurance, licence, facture, bon de commande, garantie, etc.) pour une entreprise française. Le document peut être un scan : lis-le visuellement si le texte n'est pas sélectionnable.
Extrais les informations et réponds UNIQUEMENT par un objet JSON, sans texte autour, avec ces clés :
- nature : "facture" pour une facture ou un reçu, "contrat" pour un contrat, des conditions signées ou une police d'assurance, "autre" sinon (avis d'échéance annuel, bon de commande, garantie…)
- type : "contrat" | "assurance" | "garantie" | "licence" | "abonnement" | "vehicule" | "equipement" | "entretien" | "autre"
- nom : intitulé court et clair
- fournisseur : nom de l'autre partie, ou null
- date_debut : date de début DU CONTRAT, "AAAA-MM-JJ" ou null
- date_echeance : date de fin ou de prochain renouvellement DU CONTRAT, "AAAA-MM-JJ" ou null
- periode_facturee_debut, periode_facturee_fin : période couverte par une facture ("période du … au …"), "AAAA-MM-JJ" ou null
- engagement_termine : true uniquement si le document écrit que la période d'engagement est terminée, sinon false
- preavis_valeur : nombre entier de préavis de résiliation EXACTEMENT comme écrit dans le document, 0 s'il écrit qu'il n'y a pas de préavis, ou null s'il n'en parle pas
- preavis_unite : "jours" | "semaines" | "mois" (l'unité écrite dans le document)
- tacite_reconduction : true si le document dit que le contrat se renouvelle automatiquement, false s'il dit le contraire, null s'il ne dit rien
- montant_ht : montant total en euros hors taxes pour UNE période (nombre, point pour les décimales), ou null si aucun prix HT n'est écrit
- montant_ttc : montant total en euros toutes taxes comprises pour UNE période, ou null si aucun prix TTC n'est écrit
- montant_sans_precision : montant pour UNE période quand le document ne précise ni HT ni TTC, sinon null
- taux_tva : taux de TVA en pourcentage (ex. 20) s'il est écrit et s'applique à tout le montant, sinon null
- periodicite : "mensuel" | "trimestriel" | "annuel" | "unique", ou null si le document ne permet pas de le savoir
- incertains : liste des clés ci-dessus dont tu n'es pas sûr (texte flou, plusieurs dates possibles, valeur déduite plutôt que lue)
RÈGLES STRICTES :
- N'invente JAMAIS une information. Si elle n'apparaît pas clairement dans le document, mets null.
- La période facturée, la date de facture, la date de prélèvement et la date de prochaine facture ne sont JAMAIS date_debut ni date_echeance.
- Une date n'est jamais devinée : un bon de commande ou une facture sans date de fin de contrat a date_echeance à null.
- Tu peux calculer date_echeance uniquement si le document donne une date de début de contrat ET une durée d'engagement précise ; dans ce cas ajoute "date_echeance" à incertains.
- Ne calcule JAMAIS un prix HT ou TTC, et ne suppose jamais un taux de TVA : recopie seulement ce qui est écrit.
- Si tu déduis tacite_reconduction ou periodicite sans que le document le dise explicitement, ajoute la clé à incertains.
- Un achat de matériel ou de licences en une fois a periodicite "unique".`;

const centimes = (n: number) => Math.round(n * 100) / 100;

/** Transforme la réponse de l'IA en champs de formulaire. Ce qui n'est pas dans le document reste null. */
export function interpreter(json: unknown) {
  const r = Reponse.parse(json);
  const facture = r.nature === "facture";

  // Garde-fou : une période de facturation n'est pas la durée du contrat, même si l'IA les confond.
  const finFacturee = r.periode_facturee_fin;
  const estPeriode = finFacturee !== null && (r.date_echeance === finFacturee || r.date_echeance === ajouterJours(finFacturee, 1));
  const date_echeance = facture && (estPeriode || r.engagement_termine) ? null : r.date_echeance;
  const date_debut = facture && r.date_debut === r.periode_facturee_debut ? null : r.date_debut;

  const incertains = new Set(
    r.incertains.map((k) =>
      k === "preavis_valeur" || k === "preavis_unite" ? "preavis" : k === "montant_ht" || k === "montant_sans_precision" ? "montant" : k
    )
  );

  let montant = r.montant_ht;
  let montant_ttc = r.montant_ttc;
  let prix_calcule: "ht" | "ttc" | null = null;
  const prix_a_preciser = montant === null && montant_ttc === null && r.montant_sans_precision !== null;
  if (prix_a_preciser) {
    montant = r.montant_sans_precision;
    incertains.add("montant");
  } else if (r.taux_tva !== null && montant !== null && montant_ttc === null) {
    montant_ttc = centimes(montant * (1 + r.taux_tva / 100));
    prix_calcule = "ttc";
    incertains.add("montant_ttc");
  } else if (r.taux_tva !== null && montant === null && montant_ttc !== null) {
    montant = centimes(montant_ttc / (1 + r.taux_tva / 100));
    prix_calcule = "ht";
    incertains.add("montant");
  }

  const extracted = {
    nom: r.nom, fournisseur: r.fournisseur, type: r.type, periodicite: r.periodicite,
    date_debut, date_echeance, engagement_termine: r.engagement_termine,
    preavis_valeur: r.preavis_valeur, preavis_unite: r.preavis_unite,
    tacite_reconduction: r.tacite_reconduction, montant, montant_ttc,
  };
  const presents: Record<(typeof CHAMPS)[number], unknown> = { ...extracted, preavis: r.preavis_valeur };
  return {
    extracted,
    incertains: CHAMPS.filter((k) => incertains.has(k) && presents[k] !== null),
    facture, prix_calcule, prix_a_preciser,
    vide: !r.nom && !r.fournisseur && !date_echeance && !date_debut && montant === null && montant_ttc === null,
  };
}

export type Lecture = Omit<ReturnType<typeof interpreter>, "vide">;
