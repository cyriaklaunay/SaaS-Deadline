import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/icons";
import { CONTACT_EMAIL, EDITEUR } from "@/lib/site";

export const metadata: Metadata = { title: "Mentions légales — Préavéo", robots: { index: false } };

function Ligne({ label, valeur }: { label: string; valeur: string }) {
  return (
    <div className="sm:flex sm:gap-4">
      <dt className="shrink-0 text-muted sm:w-56">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">
        {valeur || <span className="rounded bg-near-soft px-1.5 py-0.5 text-near">À compléter</span>}
      </dd>
    </div>
  );
}

export default function MentionsLegales() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center px-4 py-4 sm:px-6">
        <Link href="/" aria-label="Accueil Préavéo"><Logo className="text-ink" /></Link>
        <Link href="/login" className="ml-auto rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface">Se connecter</Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-6">
        <h1 className="font-display text-4xl leading-tight">Mentions légales</h1>
        <div className="mt-10 space-y-9 text-[17px] leading-relaxed">
          <section>
            <h2 className="font-display text-2xl">Éditeur du site</h2>
            <dl className="mt-3 space-y-2">
              <Ligne label="Nom" valeur={EDITEUR.nom} />
              <Ligne label="Statut" valeur={EDITEUR.statut} />
              <Ligne label="SIRET" valeur={EDITEUR.siret} />
              <Ligne label="Adresse" valeur={EDITEUR.adresse} />
              <Ligne label="Téléphone" valeur={EDITEUR.telephone} />
              <Ligne label="E-mail" valeur={CONTACT_EMAIL} />
              <Ligne label="Responsable de la publication" valeur={EDITEUR.responsable} />
            </dl>
          </section>
          <section>
            <h2 className="font-display text-2xl">Hébergement</h2>
            <dl className="mt-3 space-y-2">
              <Ligne label="Application" valeur="Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis — vercel.com" />
              <Ligne label="Données et documents" valeur="Supabase, projet hébergé à Francfort (Union européenne) — supabase.com" />
            </dl>
          </section>
          <section>
            <h2 className="font-display text-2xl">Données personnelles</h2>
            <p className="mt-3">
              Ce qui est enregistré et la façon de tout supprimer sont décrits dans la page{" "}
              <Link href="/confidentialite" className="text-accent underline underline-offset-2">Confidentialité</Link>.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
