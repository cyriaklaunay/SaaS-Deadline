"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon, Logo } from "@/components/icons";

export default function NouveauMotDePasse() {
  const router = useRouter();
  const [mdp, setMdp] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 8) return setErreur("Le mot de passe doit contenir au moins 8 caractères.");
    if (mdp !== confirmation) return setErreur("Les deux mots de passe ne sont pas identiques.");
    setEnvoi(true);
    const { error } = await createClient().auth.updateUser({ password: mdp });
    setEnvoi(false);
    if (error) return setErreur("Le mot de passe n'a pas pu être changé. Le lien a peut-être expiré : demandez-en un nouveau depuis la page de connexion.");
    router.replace("/");
    router.refresh();
  }

  const champ =
    "w-full rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-12">
      <Logo className="text-ink" />
      <h1 className="mt-8 font-display text-3xl">Nouveau mot de passe</h1>
      <p className="mt-1.5 text-muted">Choisissez le mot de passe que vous utiliserez pour vous connecter.</p>
      <form onSubmit={envoyer} className="mt-7 space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Nouveau mot de passe</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} className={champ} />
          <span className="mt-1 block text-xs text-muted">8 caractères minimum.</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Confirmer le mot de passe</span>
          <input type="password" required autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={champ} />
        </label>
        {erreur && (
          <p role="alert" className="flex gap-2 rounded-lg bg-late-soft px-3 py-2.5 text-sm text-late">
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> {erreur}
          </p>
        )}
        <button disabled={envoi} className="w-full rounded-lg bg-ink px-4 py-3 font-semibold text-white hover:bg-ink/90 disabled:opacity-60">
          {envoi ? "Un instant…" : "Enregistrer le mot de passe"}
        </button>
      </form>
    </main>
  );
}
