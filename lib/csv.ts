import {
  STATUT_LABELS, STATUTS, TYPES, TYPE_LABELS, PERIODE_LABELS, UNITES,
  coutAnnuel, dateLimite, datePlausible, dateValide, libellePreavis,
  type Element, type Periodicite, type StatutElement, type TypeElement, type UnitePreavis,
} from "./types";

/** Une ligne d'import prête à être enregistrée. */
export type LigneImport = {
  nom: string;
  fournisseur: string | null;
  type: TypeElement;
  statut: StatutElement;
  date_debut: string | null;
  date_echeance: string | null;
  preavis_valeur: number;
  preavis_unite: UnitePreavis;
  preavis_connu: boolean;
  tacite_reconduction: boolean;
  tacite_connue: boolean;
  montant: number | null;
  montant_ttc: number | null;
  periodicite: Periodicite;
  notes: string | null;
};

export type ResultatImport = {
  lignes: LigneImport[];
  erreurs: { ligne: number; message: string }[];
  total: number;
};

export const MAX_LIGNES_IMPORT = 500;

export const ENTETES = [
  "Nom", "Fournisseur", "Type", "Statut", "Date de début", "Date d'expiration", "Date limite d'action",
  "Préavis", "Reconduction tacite", "Montant par période", "Montant TTC par période", "Fréquence", "Coût annuel estimé", "Notes",
] as const;

const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const norm = (s: string) => sansAccent(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// ---------- Lecture du CSV ----------

/** Découpe un texte CSV (guillemets, retours à la ligne dans une cellule, séparateur ; , ou tabulation). */
export function lireCsv(texte: string): string[][] {
  const t = texte.replace(/^﻿/, "");
  const premiere = t.split(/\r?\n/, 1)[0] ?? "";
  const compte = (c: string) => premiere.split(c).length - 1;
  const sep = [";", "\t", ","].sort((a, b) => compte(b) - compte(a))[0];

  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = "";
  let guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c === '"' && t[i + 1] === '"') { cellule += '"'; i++; }
      else if (c === '"') guillemets = false;
      else cellule += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { ligne.push(cellule); cellule = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      ligne.push(cellule); cellule = "";
      lignes.push(ligne); ligne = [];
    } else cellule += c;
  }
  if (cellule !== "" || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
  return lignes.filter((l) => l.some((c) => c.trim() !== ""));
}

const COLONNES: Record<string, string[]> = {
  nom: ["nom", "contrat", "intitule", "designation", "libelle", "nom du contrat"],
  fournisseur: ["fournisseur", "prestataire", "societe", "editeur"],
  type: ["type", "categorie"],
  statut: ["statut", "etat"],
  debut: ["debut", "date debut", "date de debut", "date de signature", "signature"],
  echeance: ["echeance", "date echeance", "date d echeance", "date de fin", "fin", "expiration", "date d expiration"],
  preavis: ["preavis", "delai de preavis"],
  tacite: ["reconduction tacite", "tacite reconduction", "reconduction", "tacite"],
  montant: ["montant", "prix", "montant ht", "montant par periode", "montant ht par periode", "cout"],
  montant_ttc: ["montant ttc", "prix ttc", "montant ttc par periode"],
  frequence: ["frequence", "periodicite", "paiement"],
  notes: ["notes", "note", "commentaire", "commentaires", "remarques"],
};

function colonne(entete: string) {
  const n = norm(entete);
  return Object.keys(COLONNES).find((k) => COLONNES[k].includes(n));
}

/** "13/01/2027", "13-01-27", "2027-01-13" → "2027-01-13". undefined si illisible. */
export function lireDate(brut: string): string | undefined {
  const s = brut.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let a: number, mo: number, j: number;
  if (m) { a = +m[1]; mo = +m[2]; j = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})$/))) {
    j = +m[1]; mo = +m[2]; a = +m[3]; if (a < 100) a += 2000;
  } else return undefined;
  const iso = `${String(a).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
  return dateValide(iso) ? iso : undefined;
}

/** "59,90 €", "1 200", "1.200,50" → nombre. undefined si illisible. */
export function lireMontant(brut: string): number | undefined {
  let s = brut.replace(/[\s €]/g, "").replace(/eur$/i, "");
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "");
  s = s.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return undefined;
  const n = Number(s);
  return n >= 0 ? n : undefined;
}

/** "30", "30 jours", "4 semaines", "2 mois" → préavis. undefined si illisible. */
export function lirePreavis(brut: string): { valeur: number; unite: UnitePreavis } | undefined {
  const s = norm(brut);
  if (s === "" || /^(aucun|pas de preavis|non|0)$/.test(s)) return { valeur: 0, unite: "jours" };
  const m = s.match(/^(\d+)\s*(j|jour|jours|s|sem|semaine|semaines|m|mois)?$/);
  if (!m) return undefined;
  const u = m[2] ?? "jours";
  const unite: UnitePreavis = u.startsWith("s") ? "semaines" : u === "m" || u === "mois" ? "mois" : "jours";
  return { valeur: Number(m[1]), unite };
}

function lireType(brut: string): TypeElement {
  const n = norm(brut);
  return TYPES.find((t) => t === n || norm(TYPE_LABELS[t]) === n) ?? "autre";
}

function lireStatut(brut: string): StatutElement | undefined {
  const n = norm(brut);
  if (n === "" || n === "en cours") return "actif";
  if (n.startsWith("negoc") || n === "en negociation") return "negociation";
  if (n.startsWith("resili")) return "resilie";
  if (n.startsWith("archiv")) return "archive";
  return (STATUTS as readonly string[]).includes(n) ? (n as StatutElement) : undefined;
}

function lireFrequence(brut: string): Periodicite | undefined {
  const n = norm(brut);
  if (n === "") return "annuel";
  if (/\b(mensuel|mensuelle|mois)\b/.test(n)) return "mensuel";
  if (/\b(trimestriel|trimestrielle|trimestre)\b/.test(n)) return "trimestriel";
  if (/\b(annuel|annuelle|an|ans|annee|annees)\b/.test(n)) return "annuel";
  if (/\b(unique|une fois|une seule fois|ponctuel)\b/.test(n)) return "unique";
  return undefined;
}

const oui = (brut: string) => /^(oui|o|yes|y|true|vrai|x|1)$/.test(norm(brut));
const nettoyer = (s: string) => s.trim().replace(/^'(?=[=+\-@])/, "");

/** Valide une ligne déjà découpée en {colonne: texte}. Renvoie la ligne prête ou un message d'erreur. */
export function normaliserLigne(c: Record<string, string>): { ok: true; ligne: LigneImport } | { ok: false; message: string } {
  const nom = nettoyer(c.nom ?? "");
  if (!nom) return { ok: false, message: "il manque le nom" };

  const echeanceBrute = (c.echeance ?? "").trim();
  const echeance = echeanceBrute ? lireDate(echeanceBrute) : null;
  if (echeanceBrute && !echeance) return { ok: false, message: `date d'échéance illisible (« ${echeanceBrute} »), utilisez JJ/MM/AAAA` };

  const debutBrut = (c.debut ?? "").trim();
  const debut = debutBrut ? lireDate(debutBrut) : null;
  if (debutBrut && !debut) return { ok: false, message: `date de début illisible (« ${debutBrut} »), utilisez JJ/MM/AAAA` };

  if (echeance && !datePlausible(echeance)) return { ok: false, message: `date d'échéance invraisemblable (« ${echeanceBrute} »), vérifiez l'année` };
  if (debut && !datePlausible(debut)) return { ok: false, message: `date de début invraisemblable (« ${debutBrut} »), vérifiez l'année` };
  if (echeance && debut && debut > echeance) return { ok: false, message: "la date de début est après la date d'expiration" };

  const montantBrut = (c.montant ?? "").trim();
  const montant = montantBrut ? lireMontant(montantBrut) : null;
  if (montantBrut && montant === undefined) return { ok: false, message: `montant illisible (« ${montantBrut} »)` };

  const ttcBrut = (c.montant_ttc ?? "").trim();
  const montantTtc = ttcBrut ? lireMontant(ttcBrut) : null;
  if (ttcBrut && montantTtc === undefined) return { ok: false, message: `montant TTC illisible (« ${ttcBrut} »)` };
  if (montant != null && montantTtc != null && montantTtc < montant) return { ok: false, message: "le montant TTC est inférieur au montant HT" };

  const preavis = lirePreavis(c.preavis ?? "");
  if (!preavis) return { ok: false, message: `préavis illisible (« ${c.preavis} »), par exemple 30 jours ou 2 mois` };

  const statut = lireStatut(c.statut ?? "");
  if (!statut) return { ok: false, message: `statut inconnu (« ${c.statut} »)` };

  const periodicite = lireFrequence(c.frequence ?? "");
  if (!periodicite) return { ok: false, message: `fréquence inconnue (« ${c.frequence} »)` };

  return {
    ok: true,
    ligne: {
      nom,
      fournisseur: nettoyer(c.fournisseur ?? "") || null,
      type: lireType(c.type ?? ""),
      statut,
      date_debut: debut ?? null,
      date_echeance: echeance ?? null,
      preavis_valeur: preavis.valeur,
      preavis_unite: preavis.unite,
      preavis_connu: (c.preavis ?? "").trim() !== "",
      tacite_reconduction: oui(c.tacite ?? ""),
      tacite_connue: (c.tacite ?? "").trim() !== "",
      montant: montant ?? null,
      montant_ttc: montantTtc ?? null,
      periodicite,
      notes: nettoyer(c.notes ?? "") || null,
    },
  };
}

/** Lit un fichier CSV complet. La première ligne doit contenir les titres de colonnes. */
export function importerCsv(texte: string): ResultatImport {
  const rows = lireCsv(texte);
  if (rows.length === 0) return { lignes: [], erreurs: [], total: 0 };
  const cols = rows[0].map(colonne);
  const lignes: LigneImport[] = [];
  const erreurs: ResultatImport["erreurs"] = [];

  if (!cols.includes("nom")) {
    return { lignes, erreurs: [{ ligne: 1, message: "colonne « Nom » introuvable dans la première ligne" }], total: 0 };
  }
  const data = rows.slice(1);
  data.forEach((r, i) => {
    const c: Record<string, string> = {};
    cols.forEach((k, j) => { if (k && c[k] === undefined) c[k] = r[j] ?? ""; });
    const res = normaliserLigne(c);
    if (res.ok) lignes.push(res.ligne);
    else erreurs.push({ ligne: i + 2, message: res.message });
  });
  return { lignes, erreurs, total: data.length };
}

// ---------- Écriture du CSV ----------

const fr = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");
// Une cellule qui commence par = + - @ serait interprétée comme une formule par Excel.
const proteger = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
const cellule = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const nombre = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

/** CSV lisible par Excel en français : séparateur « ; », UTF-8 avec BOM, dates JJ/MM/AAAA. */
export function construireCsv(elements: Element[]) {
  const lignes = [ENTETES.join(";")];
  for (const e of elements) {
    const limite = dateLimite(e);
    const annuel = coutAnnuel(e);
    lignes.push(
      [
        proteger(e.nom),
        proteger(e.fournisseur ?? ""),
        TYPE_LABELS[e.type],
        STATUT_LABELS[e.statut],
        fr(e.date_debut),
        fr(e.date_echeance),
        fr(limite),
        e.preavis_connu === false ? "" : libellePreavis(e.preavis_valeur, e.preavis_unite),
        e.tacite_reconduction ? "Oui" : e.tacite_connue === false ? "" : "Non",
        e.montant != null ? nombre(e.montant) : "",
        e.montant_ttc != null ? nombre(e.montant_ttc) : "",
        PERIODE_LABELS[e.periodicite],
        annuel > 0 ? nombre(annuel) : "",
        proteger(e.notes ?? ""),
      ].map(cellule).join(";")
    );
  }
  return "﻿" + lignes.join("\r\n") + "\r\n";
}

export const MODELE_CSV = "\uFEFF" + ENTETES.join(";") + "\r\n";

/** Exemple rempli (données fictives, à supprimer) : montre le format attendu pour chaque colonne. */
export const EXEMPLE_CSV =
  MODELE_CSV +
  [
    ["Exemple : assurance des locaux (à supprimer)", "Assureur Exemple", "Assurance", "En cours", "01/01/2026", "01/01/2027", "", "2 mois", "Oui", "1200", "", "Chaque année", "", "Ligne d'exemple"],
    ["Exemple : licence sans échéance (à supprimer)", "Éditeur Exemple", "Licence", "En cours", "", "", "", "", "Non", "850", "1020", "Paiement unique", "", ""],
  ].map((l) => l.join(";")).join("\r\n") + "\r\n";

export { UNITES };
