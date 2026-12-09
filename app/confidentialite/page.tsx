import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/icons";
import { CONTACT_EMAIL, MISE_A_JOUR_CONFIDENTIALITE } from "@/lib/site";

export const metadata: Metadata = { title: "Confidentialité — Deadline" };

const PARTIES = [
  {
    t: "Ce que Deadline enregistre",
    p: [
      "Votre adresse e-mail et votre mot de passe (le mot de passe n'est jamais lisible : il est enregistré sous forme d'empreinte irréversible (hachage) par le service d'authentification).",
      "Les échéances que vous saisissez ou importez : nom, fournisseur, dates, préavis, montant, notes.",
      "Les documents PDF que vous déposez.",
    ],
  },
  {
    t: "Où sont vos données",
    p: [
      "Les données et les documents sont stockés chez Supabase, dans un projet hébergé à Francfort (Union européenne). Les documents sont dans un espace privé : seul votre compte peut y accéder, par des liens temporaires d'une heure.",
      "L'application est hébergée chez Vercel. Elle ne sert qu'à afficher vos données et à les transmettre aux services ci-dessous.",
    ],
  },
  {
    t: "L'analyse automatique des PDF",
    p: [
      "Quand vous déposez un PDF, son contenu est transmis à Anthropic (l'éditeur de l'assistant Claude) pour en lire les dates, le préavis et le montant. Ce traitement peut avoir lieu hors de l'Union européenne.",
      "Cette analyse est facultative : sans elle, vous saisissez les informations à la main. Deadline ne remplit que ce qui est lu dans le document et signale ce qui manque ou semble douteux.",
    ],
  },
  {
    t: "Les e-mails de rappel",
    p: ["Les rappels sont envoyés à l'adresse de votre compte, par le service d'envoi Resend. Vous choisissez les délais, et vous pouvez les désactiver dans « Rappels et données »."],
  },
  {
    t: "Cookies",
    p: ["Deadline n'utilise que le cookie de session nécessaire à votre connexion. Il n'y a ni publicité, ni suivi statistique."],
  },
  {
    t: "Vos droits",
    p: [
      "Exporter : « Rappels et données » vous permet de télécharger toutes vos échéances au format CSV.",
      "Supprimer : supprimer une échéance supprime aussi son document et son historique. Pour tout effacer, « Rappels et données » contient « Supprimer mon compte » : votre compte, vos échéances, votre historique et vos documents sont alors effacés définitivement.",
      CONTACT_EMAIL
        ? `Pour poser une question, écrivez à ${CONTACT_EMAIL}.`
        : "Pour poser une question, contactez la personne qui vous a invité à tester Deadline.",
    ],
  },
];

export default function Confidentialite() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center px-4 py-4 sm:px-6">
        <Link href="/" aria-label="Accueil Deadline"><Logo className="text-ink" /></Link>
        <Link href="/login" className="ml-auto rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface">Se connecter</Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-6">
        <h1 className="font-display text-4xl leading-tight">Confidentialité</h1>
        <p className="mt-3 text-lg text-muted">
          Vous déposez des documents d'entreprise : voici, simplement, ce qui en est fait. Deadline est en phase de test. Dernière mise à jour : {MISE_A_JOUR_CONFIDENTIALITE}.
        </p>
        <div className="mt-10 space-y-9">
          {PARTIES.map((x) => (
            <section key={x.t}>
              <h2 className="font-display text-2xl">{x.t}</h2>
              <ul className="mt-3 space-y-2 text-[17px] leading-relaxed">
                {x.p.map((l) => <li key={l}>{l}</li>)}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
