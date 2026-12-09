"use client";
import { useState, useTransition } from "react";
import { enregistrerReglages, envoyerEmailTest, importerLignes, supprimerCompte } from "@/app/(app)/actions";
import { importerCsv, MAX_LIGNES_IMPORT, type ResultatImport } from "@/lib/csv";
import { PALIERS_DISPONIBLES, fmtDate, fmtEur, type Reglages } from "@/lib/types";
import { Icon } from "./icons";

const nomPalier = (p: number) => (p === 0 ? "Le jour de la date limite" : p === 1 ? "La veille (J-1)" : `${p} jours avant (J-${p})`);

/** Lit un CSV en UTF-8, ou en Windows-1252 si Excel l'a enregistré à l'ancienne (accents sinon cassés). */
async function lireFichierTexte(f: File) {
  const buf = await f.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

export default function Parametres({
  email, reglages, emailActif, onClose, onDone,
}: { email: string; reglages: Reglages; emailActif: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const [actifs, setActifs] = useState(reglages.rappels_actifs);
  const [paliers, setPaliers] = useState<number[]>(reglages.paliers);
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [envoi, demarrer] = useTransition();
  const [confirmation, setConfirmation] = useState("");
  const [erreurSuppression, setErreurSuppression] = useState("");
  const [suppressionEnCours, demarrerSuppression] = useTransition();

  const [analyse, setAnalyse] = useState<ResultatImport | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [erreurImport, setErreurImport] = useState("");
  const [importEnCours, demarrerImport] = useTransition();

  const bascule = (p: number) => setPaliers((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]));

  function enregistrer() {
    setErreur(""); setInfo("");
    demarrer(async () => {
      const r = await enregistrerReglages(actifs, paliers);
      if (r.ok) onDone("Réglages des rappels enregistrés.");
      else setErreur(r.error);
    });
  }

  function tester() {
    setErreur(""); setInfo("");
    demarrer(async () => {
      const r = await envoyerEmailTest();
      if (r.ok) setInfo(`E-mail de test envoyé à ${email}. Pensez à regarder vos courriers indésirables.`);
      else setErreur(r.error);
    });
  }

  async function choisirFichier(f: File | undefined) {
    setErreurImport(""); setAnalyse(null);
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return setErreurImport("Ce fichier est trop lourd (2 Mo maximum).");
    if (!/\.(csv|txt)$/i.test(f.name)) return setErreurImport("Choisissez un fichier .csv. Dans Excel : Fichier, Enregistrer sous, CSV.");
    const res = importerCsv(await lireFichierTexte(f));
    setNomFichier(f.name);
    if (res.total === 0 && res.erreurs.length === 0) return setErreurImport("Le fichier est vide.");
    if (res.total > MAX_LIGNES_IMPORT) return setErreurImport(`Ce fichier contient ${res.total} lignes. Importez ${MAX_LIGNES_IMPORT} lignes au maximum à la fois.`);
    setAnalyse(res);
  }

  function importer() {
    if (!analyse) return;
    setErreurImport("");
    demarrerImport(async () => {
      const r = await importerLignes(analyse.lignes);
      if (!r.ok) return setErreurImport(r.error);
      onDone(
        `${r.importes} échéance${r.importes > 1 ? "s importées" : " importée"}` +
          (r.doublons ? `, ${r.doublons} doublon${r.doublons > 1 ? "s ignorés" : " ignoré"}.` : ".")
      );
    });
  }

  return (
    <div className="space-y-8">
      <section>
        <h3 className="font-display text-lg">Rappels par e-mail</h3>
        <p className="mt-0.5 text-sm text-muted">
          Envoyés à <strong className="font-medium text-ink">{email}</strong>, avant la date limite d'action (échéance moins préavis), jamais deux fois pour le même moment.
        </p>

        {!emailActif && (
          <p className="mt-3 flex gap-2 rounded-xl bg-near-soft px-4 py-3 text-sm text-near">
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            L'envoi d'e-mails n'est pas encore activé sur ce site. Vos réglages sont conservés et s'appliqueront dès l'activation.
          </p>
        )}

        <div className="mt-4 flex items-center gap-4 rounded-xl border border-line px-4 py-3.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Recevoir les rappels</span>
            <span className="block text-xs text-muted">Désactivez pour ne recevoir aucun e-mail.</span>
          </span>
          <button
            type="button" role="switch" aria-checked={actifs} aria-label="Recevoir les rappels"
            onClick={() => setActifs(!actifs)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${actifs ? "bg-accent" : "bg-line"}`}
          >
            <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${actifs ? "translate-x-5" : ""}`} />
          </button>
        </div>

        <fieldset className={`mt-4 ${actifs ? "" : "pointer-events-none opacity-50"}`} disabled={!actifs}>
          <legend className="mb-2 text-sm font-medium">Quand me prévenir ?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PALIERS_DISPONIBLES.map((p) => {
              const on = paliers.includes(p);
              return (
                <label key={p} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${on ? "border-accent bg-accent-soft" : "border-line hover:border-accent/50"}`}>
                  <input type="checkbox" checked={on} onChange={() => bascule(p)} className="size-4 accent-[var(--color-accent)]" />
                  {nomPalier(p)}
                </label>
              );
            })}
          </div>
        </fieldset>

        {erreur && <p role="alert" className="mt-3 flex gap-2 rounded-xl bg-late-soft px-4 py-3 text-sm text-late"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{erreur}</p>}
        {info && <p role="status" className="mt-3 rounded-xl bg-good-soft px-4 py-3 text-sm text-good">{info}</p>}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button onClick={enregistrer} disabled={envoi} className="rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50">
            {envoi ? "Un instant…" : "Enregistrer les rappels"}
          </button>
          <button onClick={tester} disabled={envoi} className="rounded-xl border border-line px-5 py-2.5 text-sm font-medium hover:bg-paper disabled:opacity-50">
            Envoyer un e-mail de test
          </button>
        </div>
      </section>

      <section className="border-t border-line pt-7">
        <h3 className="font-display text-lg">Mes données</h3>
        <p className="mt-0.5 text-sm text-muted">Récupérez toutes vos échéances dans un fichier lisible par Excel, ou importez-en depuis un tableau.</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <a href="/api/export" download className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">
            <Icon name="download" size={16} /> Exporter mes échéances (CSV)
          </a>
          <a href="/api/export?modele=1" download className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">
            <Icon name="download" size={16} /> Modèle d'import vide
          </a>
          <a href="/api/export?exemple=1" download className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper">
            <Icon name="download" size={16} /> Exemple rempli
          </a>
        </div>

        <div className="mt-5 rounded-2xl border-2 border-dashed border-line p-4">
          <p className="text-sm font-medium">Importer un tableau</p>
          <p className="mt-0.5 text-sm text-muted">
            Depuis Excel : Fichier, Enregistrer sous, CSV. La première ligne contient les titres de colonnes.
            <strong className="font-medium text-ink"> Seul le nom est obligatoire</strong> ; sans date d'expiration, la ligne va dans « Sans échéance ».
            Dates au format JJ/MM/AAAA, préavis comme « 30 jours » ou « 2 mois ». Les doublons sont ignorés. Téléchargez l'exemple rempli pour voir le format.
          </p>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-paper px-4 py-2.5 text-sm font-medium hover:bg-line/60">
            <Icon name="upload" size={16} /> Choisir un fichier CSV
            <input type="file" accept=".csv,.txt,text/csv" className="sr-only" onChange={(e) => { void choisirFichier(e.target.files?.[0]); e.target.value = ""; }} />
          </label>

          {erreurImport && <p role="alert" className="mt-3 flex gap-2 text-sm text-late"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{erreurImport}</p>}

          {analyse && (
            <div className="mt-4 space-y-3 text-sm">
              <p>
                <strong className="font-medium">{nomFichier}</strong> : {analyse.lignes.length} ligne{analyse.lignes.length > 1 ? "s" : ""} prête{analyse.lignes.length > 1 ? "s" : ""}
                {analyse.erreurs.length > 0 && <>, <span className="text-late">{analyse.erreurs.length} ignorée{analyse.erreurs.length > 1 ? "s" : ""}</span></>}.
              </p>
              {analyse.lignes.length > 0 && (
                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                  {analyse.lignes.slice(0, 5).map((l, i) => (
                    <li key={i} className="flex justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{l.nom}</span>
                      <span className="shrink-0 text-muted">
                        {l.date_echeance ? fmtDate(l.date_echeance, "court") : "sans échéance"}{l.montant != null && ` · ${fmtEur(l.montant)}`}
                      </span>
                    </li>
                  ))}
                  {analyse.lignes.length > 5 && <li className="px-3 py-2 text-muted">… et {analyse.lignes.length - 5} autres</li>}
                </ul>
              )}
              {analyse.erreurs.length > 0 && (
                <ul className="space-y-1 text-late">
                  {analyse.erreurs.slice(0, 5).map((er) => <li key={er.ligne}>Ligne {er.ligne} : {er.message}</li>)}
                  {analyse.erreurs.length > 5 && <li>… et {analyse.erreurs.length - 5} autres lignes à corriger</li>}
                </ul>
              )}
              {analyse.lignes.length > 0 && (
                <button onClick={importer} disabled={importEnCours} className="rounded-xl bg-ink px-5 py-2.5 font-semibold text-white hover:bg-ink/90 disabled:opacity-50">
                  {importEnCours ? "Import en cours…" : `Importer ${analyse.lignes.length} échéance${analyse.lignes.length > 1 ? "s" : ""}`}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <details className="rounded-2xl border border-line p-4">
        <summary className="cursor-pointer text-sm font-medium">Supprimer mon compte</summary>
        <div className="mt-3 space-y-3 text-sm">
          <p className="text-muted">
            Supprime définitivement votre compte, toutes vos échéances, leur historique et vos documents PDF. Cette action est irréversible.
            Pensez à télécharger vos données avant (bouton « Exporter » ci-dessus).
          </p>
          <label className="block">
            <span className="mb-1.5 block font-medium">Pour confirmer, tapez SUPPRIMER</span>
            <input
              value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off"
              className="w-full max-w-xs rounded-lg border border-line bg-surface px-3 py-2.5 outline-none focus:border-late focus:ring-2 focus:ring-late/20"
            />
          </label>
          {erreurSuppression && <p role="alert" className="text-late">{erreurSuppression}</p>}
          <button
            disabled={suppressionEnCours || confirmation.trim().toUpperCase() !== "SUPPRIMER"}
            onClick={() => demarrerSuppression(async () => {
              setErreurSuppression("");
              const r = await supprimerCompte(confirmation);
              if (r && !r.ok) setErreurSuppression(r.error);
            })}
            className="rounded-lg bg-late px-5 py-2.5 font-semibold text-white hover:bg-late/90 disabled:opacity-40"
          >
            {suppressionEnCours ? "Suppression…" : "Supprimer définitivement mon compte"}
          </button>
        </div>
      </details>

      <div className="flex justify-end border-t border-line pt-5">
        <button onClick={onClose} className="rounded-xl border border-line px-5 py-2.5 text-sm font-medium hover:bg-paper">Fermer</button>
      </div>
    </div>
  );
}
