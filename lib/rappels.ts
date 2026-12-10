/** Un rappel passe par deux états : « en_cours » (réservé, envoi en route) puis « envoye ». */
export type LigneRappel = { element_id: string; echeance: string; palier: number; statut: "en_cours" | "envoye"; envoye_le: string };
export type EtatRappel = "nouveau" | "deja_envoye" | "en_cours" | "a_reprendre";

/** Au-delà de ce délai, une réservation jamais finalisée est considérée comme abandonnée (arrêt brutal, délai dépassé). */
export const DELAI_REPRISE_MS = 15 * 60 * 1000;

export function etatRappel(existant: LigneRappel | undefined, maintenant: number): EtatRappel {
  if (!existant) return "nouveau";
  if (existant.statut === "envoye") return "deja_envoye";
  return maintenant - new Date(existant.envoye_le).getTime() >= DELAI_REPRISE_MS ? "a_reprendre" : "en_cours";
}
