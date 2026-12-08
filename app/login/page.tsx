"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const supabase = createClient();
    const { error, data } =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    if (error) return setMsg(error.message);
    if (mode === "up" && !data.session) return setMsg("Compte créé : confirmez votre e-mail puis connectez-vous.");
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Deadline</h1>
        <p className="mt-1 text-slate-600">Ne plus oublier aucune échéance.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input className="rounded-lg border p-3" type="email" placeholder="E-mail" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="rounded-lg border p-3" type="password" placeholder="Mot de passe (8 caractères min.)" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="rounded-lg bg-slate-900 p-3 font-medium text-white">{mode === "in" ? "Se connecter" : "Créer mon compte"}</button>
        {msg && <p className="text-sm text-red-600">{msg}</p>}
      </form>
      <button className="text-sm text-slate-600 underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "Pas de compte ? S'inscrire" : "Déjà un compte ? Se connecter"}
      </button>
    </main>
  );
}
