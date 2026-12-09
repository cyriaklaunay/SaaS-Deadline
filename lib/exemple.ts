import { aujourdhuiParis, dateLimite, fmtDate, joursRestants, libellePreavis, statut, type UnitePreavis } from "./types";

// Exemples fictifs pour les pages publiques. Les dates sont calculées à partir
// d'aujourd'hui, pour que « Dans X jours » et le compteur soient toujours justes.
const MODELES: { nom: string; info: string; expDans: number; pv: number; pu: UnitePreavis; tacite: boolean; cout: number }[] = [
  { nom: "Assurance des locaux", info: "Assurance chez Assureur Exemple", expDans: 40, pv: 15, pu: "jours", tacite: false, cout: 1200 },
  { nom: "Licence antivirus", info: "Licence chez Éditeur Exemple", expDans: 100, pv: 1, pu: "mois", tacite: true, cout: 480 },
  { nom: "Contrat de maintenance", info: "Contrat chez Prestataire Exemple", expDans: 220, pv: 90, pu: "jours", tacite: true, cout: 1800 },
];

export type LigneExemple = {
  nom: string; info: string; tacite: boolean; cout: number;
  mois: string; jour: string; exp: string; preavis: string;
  jours: number; label: string; tone: "late" | "soon" | "near" | "idle";
};

export function lignesExemple(now = new Date()): LigneExemple[] {
  const ajd = new Date(aujourdhuiParis(now) + "T00:00:00Z").getTime();
  return MODELES.map((m) => {
    const exp = new Date(ajd + m.expDans * 86_400_000).toISOString().slice(0, 10);
    const limite = dateLimite({ date_echeance: exp, preavis_valeur: m.pv, preavis_unite: m.pu })!;
    const jours = joursRestants(limite, now);
    const s = statut(jours);
    return {
      nom: m.nom, info: m.info, tacite: m.tacite, cout: m.cout,
      mois: fmtDate(limite, "court").split(" ")[1],
      jour: String(new Date(limite + "T00:00:00Z").getUTCDate()).padStart(2, "0"),
      exp: fmtDate(exp, "court"), preavis: libellePreavis(m.pv, m.pu),
      jours, label: s.label, tone: s.tone,
    };
  });
}
