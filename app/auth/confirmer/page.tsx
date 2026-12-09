import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Logo } from "@/components/icons";

export const metadata: Metadata = { title: "Confirmer — Deadline", robots: { index: false } };

const TEXTES = {
  recovery: { titre: "Choisir un nouveau mot de passe", texte: "Votre lien est valable. Continuez pour choisir votre nouveau mot de passe.", bouton: "Continuer" },
  email: { titre: "Confirmer votre adresse e-mail", texte: "Un dernier clic pour activer votre compte.", bouton: "Confirmer mon adresse" },
  signup: { titre: "Confirmer votre adresse e-mail", texte: "Un dernier clic pour activer votre compte.", bouton: "Confirmer mon adresse" },
} as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams;
  const un = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const tokenHash = un("token_hash");
  const type = un("type") as keyof typeof TEXTES;
  if (!tokenHash || !(type in TEXTES)) redirect("/login?lien=invalide");
  const t = TEXTES[type];

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-md">
        <Link href="/" aria-label="Deadline, accueil"><Logo className="text-ink" /></Link>
        <h1 className="mt-8 font-display text-3xl">{t.titre}</h1>
        <p className="mt-2 text-muted">{t.texte}</p>
        <form method="post" action="/auth/confirm" className="mt-6">
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="next" value={un("next")} />
          <button className="w-full rounded-xl bg-ink px-5 py-3.5 text-base font-semibold text-white hover:bg-ink/90">{t.bouton}</button>
        </form>
      </div>
    </div>
  );
}
