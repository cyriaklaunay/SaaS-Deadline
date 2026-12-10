import Link from "next/link";
import { Logo } from "./icons";

/** Affichée quand les données n'ont pas pu être lues : mieux vaut le dire que montrer une liste vide qui serait fausse. */
export default function ErreurChargement() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <Logo className="text-ink" />
      <h1 className="mt-8 font-display text-3xl">Vos échéances n'ont pas pu être chargées</h1>
      <p className="mt-3 text-muted">
        Le service est momentanément indisponible. Vos données sont intactes : rien n'a été modifié ni perdu. Réessayez dans un instant.
      </p>
      <Link href="/" className="mt-6 inline-flex w-fit rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-ink/90">Réessayer</Link>
    </main>
  );
}
