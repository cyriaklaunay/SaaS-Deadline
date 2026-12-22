import { fmtDate, type Element } from "./types";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export type LigneMail = { e: Pick<Element, "nom" | "fournisseur" | "tacite_reconduction" | "preavis_connu">; limite: string; jours: number };

/** Corps HTML d'un e-mail Préavéo (rappels ou test). Tout texte venant de l'utilisateur est échappé. */
export function construireEmail({
  titre, intro, items, vide, appUrl,
}: { titre: string; intro: string; items: LigneMail[]; vide?: string; appUrl?: string }) {
  const quand = (jours: number) =>
    jours < 0 ? "date limite dépassée" : jours === 0 ? "date limite aujourd'hui" : `date limite dans ${jours} jour${jours > 1 ? "s" : ""}`;

  const lignes = items
    .map(
      ({ e, limite, jours }) =>
        `<li style="margin:0 0 8px"><b>${esc(e.nom)}</b>${e.fournisseur ? ` (${esc(e.fournisseur)})` : ""} — ${quand(jours)}` +
        ` (${fmtDate(limite)})${e.tacite_reconduction ? " — reconduction tacite : résiliez avant cette date pour éviter le renouvellement" : ""}` +
        `${e.preavis_connu === false ? " — préavis non renseigné : la vraie date limite peut être plus tôt" : ""}</li>`
    )
    .join("");

  return (
    `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;color:#101b33;max-width:560px">` +
    `<h2 style="font-size:18px;margin:0 0 12px">${esc(titre)}</h2>` +
    `<p>${esc(intro)}</p>` +
    (items.length ? `<ul style="padding-left:18px">${lignes}</ul>` : `<p>${esc(vide ?? "")}</p>`) +
    (appUrl ? `<p><a href="${esc(appUrl)}">Ouvrir Préavéo</a></p>` : "") +
    `</div>`
  );
}
