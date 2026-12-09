"use client";
import { useEffect, useRef, useState } from "react";
import { deconnexion } from "@/app/(app)/actions";
import type { Item, StatutElement } from "@/lib/types";
import { Icon } from "./icons";

export function useFermerAuClicExterieur(ouvert: boolean, fermer: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const clic = (ev: MouseEvent) => ref.current && !ref.current.contains(ev.target as Node) && fermer();
    const touche = (ev: KeyboardEvent) => ev.key === "Escape" && fermer();
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", touche); };
  }, [ouvert, fermer]);
  return ref;
}

const entree = "flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-paper";

export type ActionTraiter = "renouveler" | StatutElement;

/** Bouton « Traiter » : renouveler, négocier, résilier ou archiver. */
export function MenuTraiter({ e, onAction }: { e: Item; onAction: (a: ActionTraiter) => void }) {
  const [o, setO] = useState(false);
  const ref = useFermerAuClicExterieur(o, () => setO(false));
  const suivi = e.statut === "actif" || e.statut === "negociation";

  if (!suivi) {
    return (
      <button onClick={() => onAction("actif")} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:bg-paper">
        <Icon name="refresh" size={15} /> Remettre en cours
      </button>
    );
  }
  const choisir = (a: ActionTraiter) => { setO(false); onAction(a); };
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setO(!o)}
        aria-haspopup="menu"
        aria-expanded={o}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:bg-paper"
      >
        Mettre à jour <Icon name="chevron" size={15} />
      </button>
      {o && (
        <div role="menu" className="fade-in absolute right-0 z-20 mt-1 w-60 overflow-hidden rounded-xl bg-surface py-1 text-sm shadow-xl ring-1 ring-line">
          {e.date_echeance && (
            <button role="menuitem" onClick={() => choisir("renouveler")} className={entree}>
              <Icon name="check" size={15} /> Renouveler
            </button>
          )}
          {e.date_echeance && <div className="my-1 border-t border-line" role="separator" />}
          <p className="px-3 pb-1 pt-1.5 text-xs text-muted">Changer le statut</p>
          {e.statut === "negociation" ? (
            <button role="menuitem" onClick={() => choisir("actif")} className={entree}>
              <Icon name="refresh" size={15} /> Fin de la négociation
            </button>
          ) : (
            <button role="menuitem" onClick={() => choisir("negociation")} className={entree}>
              <Icon name="edit" size={15} /> Mettre en négociation
            </button>
          )}
          <button role="menuitem" onClick={() => choisir("resilie")} className={entree}>
            <Icon name="x" size={15} /> Résilier
          </button>
          <button role="menuitem" onClick={() => choisir("archive")} className={entree}>
            <Icon name="file" size={15} /> Archiver
          </button>
        </div>
      )}
    </div>
  );
}

export function MenuLigne({
  nom, onVoir, onModifier, onSupprimer,
}: { nom: string; onVoir: () => void; onModifier: () => void; onSupprimer: () => void }) {
  const [o, setO] = useState(false);
  const ref = useFermerAuClicExterieur(o, () => setO(false));
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setO(!o)}
        aria-haspopup="menu"
        aria-expanded={o}
        aria-label={`Autres actions pour ${nom}`}
        className="grid size-9 place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink"
      >
        <Icon name="dots" />
      </button>
      {o && (
        <div role="menu" className="fade-in absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-xl bg-surface py-1 text-sm shadow-xl ring-1 ring-line">
          <button role="menuitem" onClick={() => { setO(false); onVoir(); }} className={entree}>
            <Icon name="eye" size={15} /> Voir la fiche
          </button>
          <button role="menuitem" onClick={() => { setO(false); onModifier(); }} className={entree}>
            <Icon name="edit" size={15} /> Modifier
          </button>
          <button role="menuitem" onClick={() => { setO(false); onSupprimer(); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-late hover:bg-late-soft">
            <Icon name="trash" size={15} /> Supprimer
          </button>
        </div>
      )}
    </div>
  );
}

export function MenuCompte({ email, onParametres }: { email: string; onParametres: () => void }) {
  const [o, setO] = useState(false);
  const ref = useFermerAuClicExterieur(o, () => setO(false));
  const initiale = (email[0] ?? "?").toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setO(!o)}
        aria-haspopup="menu"
        aria-expanded={o}
        aria-label="Mon compte"
        className="grid size-10 place-items-center rounded-full bg-surface text-sm font-semibold ring-1 ring-line hover:ring-accent"
      >
        {initiale}
      </button>
      {o && (
        <div role="menu" className="fade-in absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl bg-surface text-sm shadow-xl ring-1 ring-line">
          <p className="truncate border-b border-line px-4 py-3 text-muted">{email}</p>
          <button role="menuitem" onClick={() => { setO(false); onParametres(); }} className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-paper">
            <Icon name="sliders" size={15} /> Rappels et données
          </button>
          <form action={deconnexion}>
            <button role="menuitem" className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-paper">
              <Icon name="logout" size={15} /> Se déconnecter
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/** Petite icône « i » : l'explication s'affiche au survol ou au focus clavier. */
export function Infobulle({ texte }: { texte: string }) {
  return (
    <span className="group relative inline-flex align-middle">
      <button type="button" aria-label={texte} className="grid size-5 place-items-center rounded-full text-muted hover:text-accent">
        <Icon name="info" size={15} />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden w-60 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-xs font-normal leading-snug text-white shadow-lg group-focus-within:block group-hover:block"
      >
        {texte}
      </span>
    </span>
  );
}
