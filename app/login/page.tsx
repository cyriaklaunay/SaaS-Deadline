"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Icon, Logo } from "@/components/icons";
import { lignesExemple, type LigneExemple } from "@/lib/exemple";
import ChampMotDePasse from "@/components/ChampMotDePasse";

const TON_PASTILLE = {
  late: "bg-late-soft text-late",
  soon: "bg-soon-soft text-soon",
  near: "bg-near-soft text-near",
  idle: "bg-white/10 text-white/80",
} as const;

function traduireOubli(message: string) {
  const m = message.toLowerCase();
  if (m.includes("seconds") || m.includes("after")) return "Patientez quelques secondes avant de refaire une demande.";
  if (m.includes("rate limit") || m.includes("too many")) return "Trop de demandes pour le moment. Patientez environ une heure avant de réessayer.";
  if (m.includes("valid") && m.includes("email")) return "Cette adresse e-mail n'est pas valide.";
  return "Le message n'a pas pu être envoyé. Réessayez dans quelques minutes.";
}

function traduire(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou mot de passe incorrect.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Un compte existe déjà avec cet e-mail. Connectez-vous.";
  if (m.includes("email not confirmed")) return "Votre e-mail n'est pas encore confirmé. Ouvrez le message de confirmation reçu par e-mail.";
  if (m.includes("password")) return "Le mot de passe doit contenir au moins 8 caractères.";
  if (m.includes("rate limit") || m.includes("too many")) return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
  return "La connexion a échoué. Vérifiez vos informations et réessayez.";
}

export default function LoginPage() {
  const [exemples, setExemples] = useState<LigneExemple[]>([]);
  useEffect(() => setExemples(lignesExemple()), []);
  const [mode, setMode] = useState<"connexion" | "inscription" | "oubli">("connexion");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [envoi, setEnvoi] = useState(false);

  // Arrivée depuis la page d'accueil (?mode=inscription) ou depuis un lien d'e-mail expiré (?lien=invalide).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("mode") === "inscription") setMode("inscription");
    if (p.get("lien") === "invalide") setErreur("Ce lien n'est plus valable. Demandez-en un nouveau avec « Mot de passe oublié ».");
  }, []);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    setInfo("");
    setEnvoi(true);
    const supabase = createClient();
    if (mode === "oubli") {
      const { error: erreurOubli } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/nouveau-mot-de-passe` });
      setEnvoi(false);
      // Une demande refusée (limite d'envois, panne d'e-mail) ne doit pas être présentée comme un succès.
      // Un compte inconnu, lui, ne produit pas d'erreur : le message reste identique pour ne pas révéler les inscrits.
      if (erreurOubli) return setErreur(traduireOubli(erreurOubli.message));
      // Même message que le compte existe ou non : on ne révèle pas quelles adresses sont inscrites.
      return setInfo("Si un compte existe avec cette adresse, un lien pour choisir un nouveau mot de passe vient d'être envoyé. Pensez à regarder vos courriers indésirables.");
    }
    let resultat;
    try {
      resultat =
        mode === "connexion"
          ? await supabase.auth.signInWithPassword({ email, password: mdp })
          : await supabase.auth.signUp({ email, password: mdp, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    } catch {
      setEnvoi(false);
      return setErreur("Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.");
    }
    const { error, data } = resultat;
    if (error) {
      setEnvoi(false);
      return setErreur(traduire(error.message));
    }
    if (mode === "inscription" && !data.session) {
      setEnvoi(false);
      setMode("connexion");
      return setInfo("Compte créé. Ouvrez le message de confirmation envoyé à votre adresse e-mail, puis connectez-vous.");
    }
    if (!data.session) {
      setEnvoi(false);
      return setErreur("La connexion n'a pas abouti. Réessayez.");
    }
    // Rechargement complet : le serveur relit la session toute neuve, sans dépendre de la navigation en douceur.
    window.location.assign("/");
  }

  const champ =
    "w-full rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="order-2 flex min-w-0 flex-col justify-between gap-12 overflow-hidden bg-ink px-6 py-10 text-white sm:px-12 lg:order-1 lg:py-14">
        <Link href="/" aria-label="Accueil Préavéo"><Logo className="text-white" inverse /></Link>
        <div className="max-w-xl">
          <h1 className="font-display text-3xl leading-[1.12] min-[400px]:text-4xl sm:text-5xl">Une échéance oubliée coûte plus cher qu'un rappel.</h1>
          <p className="mt-5 text-lg text-white/70">
            Contrats, assurances, licences, abonnements : déposez le document, Préavéo repère les dates et vous montre ce qui demande une action.
          </p>
          <div className="mt-9 max-w-md" aria-label="Exemple d'affichage">
            <p className="mb-2 text-sm text-white/55">Exemple de ce que vous verrez</p>
            <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/10">
              {exemples.map((x) => (
                <li key={x.nom} className="flex items-center gap-4 px-4 py-3.5">
                  <div className="w-10 text-center">
                    <div className="text-xs text-white/55">{x.mois}</div>
                    <div className="font-display text-2xl leading-none">{x.jour}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{x.nom}</p>
                    <p className="text-sm text-white/55">{x.tacite ? "Reconduction tacite" : `Préavis de ${x.preavis}`}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${TON_PASTILLE[x.tone]}`}>{x.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-sm text-white/45">Vos documents sont stockés en privé, dans l'Union européenne. <Link href="/confidentialite" className="underline underline-offset-2 hover:text-white/70">Confidentialité</Link></p>
      </section>

      <section className="order-1 flex items-center justify-center px-6 py-12 sm:px-12 lg:order-2">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-3xl">{mode === "connexion" ? "Connexion" : mode === "inscription" ? "Créer un compte" : "Mot de passe oublié"}</h2>
          <p className="mt-1.5 text-muted">
            {mode === "connexion" ? "Retrouvez vos échéances." : mode === "inscription" ? "Gratuit pendant la phase de test. Il suffit d'un e-mail." : "Indiquez votre adresse : nous vous envoyons un lien pour en choisir un nouveau."}
          </p>

          <form onSubmit={envoyer} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Adresse e-mail</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={champ} placeholder="vous@entreprise.fr" />
            </label>
            {mode !== "oubli" && (
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Mot de passe</span>
              <ChampMotDePasse
                value={mdp}
                onChange={setMdp}
                minLength={8}
                autoComplete={mode === "connexion" ? "current-password" : "new-password"}
                className={champ}
              />
              {mode === "inscription" && <span className="mt-1 block text-xs text-muted">8 caractères minimum.</span>}
              {mode === "connexion" && (
                <button type="button" onClick={() => { setMode("oubli"); setErreur(""); setInfo(""); }} className="mt-1.5 text-sm text-accent underline-offset-2 hover:underline">
                  Mot de passe oublié ?
                </button>
              )}
            </label>
            )}

            {erreur && (
              <p role="alert" className="flex gap-2 rounded-lg bg-late-soft px-3 py-2.5 text-sm text-late">
                <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> {erreur}
              </p>
            )}
            {info && <p role="status" className="rounded-lg bg-good-soft px-3 py-2.5 text-sm text-good">{info}</p>}

            <button disabled={envoi} className="w-full rounded-lg bg-ink px-4 py-3 font-semibold text-white hover:bg-ink/90 disabled:opacity-60">
              {envoi ? "Un instant…" : mode === "connexion" ? "Se connecter" : mode === "inscription" ? "Créer mon compte" : "Envoyer le lien"}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            {mode === "connexion" ? "Pas encore de compte ? " : mode === "inscription" ? "Vous avez déjà un compte ? " : "Vous vous en souvenez ? "}
            <button
              type="button"
              onClick={() => { setMode(mode === "connexion" ? "inscription" : "connexion"); setErreur(""); setInfo(""); }}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              {mode === "connexion" ? "Créer un compte" : "Se connecter"}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
