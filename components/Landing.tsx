import Link from "next/link";
import { Icon, Logo } from "./icons";
import { lignesExemple } from "@/lib/exemple";
import { CONTACT_EMAIL } from "@/lib/site";
import { SITE_URL } from "@/lib/url";

// Données fictives, uniquement pour illustrer l'écran.
const TONS = {
  late: { pastille: "bg-late-soft text-late", rail: "bg-late" },
  soon: { pastille: "bg-soon-soft text-soon", rail: "bg-soon" },
  near: { pastille: "bg-near-soft text-near", rail: "bg-near" },
  idle: { pastille: "bg-paper text-muted", rail: "bg-line" },
} as const;
const eur = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 0 }).replace(/\u202f|\u00a0/g, " ") + " €";
const ETAPES = [
  { t: "Déposez un document", d: "Un contrat, une assurance, une facture d'abonnement : un PDF, même scanné. Vous pouvez aussi tout saisir à la main ou importer votre tableau Excel." },
  { t: "Vérifiez ce qui a été trouvé", d: "Deadline repère la date d'expiration, le préavis et le montant. Ce qui manque ou semble douteux est signalé : rien n'est inventé." },
  { t: "Agissez avant la date limite", d: "La date limite d'action, c'est l'expiration moins le préavis : le dernier jour pour résilier ou renégocier. Vous la voyez dans votre tableau de bord, triée de la plus proche à la plus lointaine." },
];
const ATOUTS = [
  { t: "Une vraie date limite", d: "Le préavis est déjà déduit : plus de calcul à la main, en jours, semaines ou mois." },
  { t: "Les reconductions tacites repérées", d: "Voyez d'un coup d'œil ce qui se renouvelle tout seul si vous ne faites rien." },
  { t: "L'historique des prix", d: "À chaque renouvellement, la variation du prix est conservée, en euros et en pourcentage." },
  { t: "Vos données restent à vous", d: "Export CSV à tout moment, agenda compatible Outlook et Google Agenda." },
];

export default function Landing() {
  const LIGNES = lignesExemple();
  const total = LIGNES.reduce((t, l) => t + l.cout, 0);
  const KPI = [
    { l: "Échéances actives", v: String(LIGNES.length), d: "en cours ou en négociation", ton: "" },
    { l: "À traiter sous 30 jours", v: String(LIGNES.filter((l) => l.jours <= 30).length), d: "date limite proche", ton: "text-soon" },
    { l: "Dépenses annuelles", v: eur(total), d: "récurrentes, par an", ton: "" },
    { l: "Reconductions tacites", v: String(LIGNES.filter((l) => l.tacite).length), d: "se renouvellent sans action", ton: "" },
  ];
  const donneesStructurees = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Deadline",
    url: SITE_URL,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: "fr",
    description:
      "Logiciel en ligne de suivi des échéances de contrats, assurances, licences et abonnements pour TPE et PME : lecture automatique des PDF, date limite de résiliation, rappels par e-mail.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  };
  return (
    <div className="min-h-dvh">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(donneesStructurees) }} />
      <header className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-4 sm:gap-3 sm:px-6">
        <Logo className="text-ink !text-xl sm:!text-2xl" />
        <nav className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/demo" className="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface sm:block">Démonstration</Link>
          <Link href="/login" className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium hover:bg-surface sm:px-3">Se connecter</Link>
          <Link href="/login?mode=inscription" className="whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-ink/90 sm:px-4">Essayer<span className="hidden sm:inline">&nbsp;Deadline</span></Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pt-16">
          <h1 className="max-w-3xl font-display text-4xl leading-[1.1] sm:text-6xl">Une échéance oubliée coûte plus cher qu'un rappel.</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted sm:text-xl">
            Déposez un contrat en PDF : Deadline lit la date d'expiration, le préavis et le montant à votre place, puis calcule la date limite pour résilier ou renégocier. Plus besoin de tout saisir à la main.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/login?mode=inscription" className="inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-ink/90">
              Essayer Deadline
            </Link>
            <a href="/demo" className="inline-flex items-center gap-2 rounded-xl bg-surface px-6 py-3.5 text-base font-semibold text-ink ring-1 ring-line hover:bg-paper">Voir la démonstration</a>
          </div>
          <p className="mt-3 text-sm text-muted">Gratuit pendant la phase de test. La démonstration s'ouvre sans inscription.</p>
        </section>

        <section id="apercu" aria-labelledby="t-apercu" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="t-apercu" className="font-display text-2xl sm:text-3xl">Votre tableau de bord</h2>
            <p className="text-sm text-muted">Exemple avec des données fictives</p>
          </div>
          <div className="mt-5 rounded-3xl bg-ink/[0.04] p-3 ring-1 ring-line sm:p-5" aria-label="Aperçu du tableau de bord, données fictives">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {KPI.map((k) => (
                <div key={k.l} className="rounded-2xl bg-surface p-4 ring-1 ring-line">
                  <p className="text-sm text-muted">{k.l}</p>
                  <p className={`mt-1 font-display text-3xl tabular-nums ${k.ton}`}>{k.v}</p>
                  <p className="mt-0.5 text-xs text-muted">{k.d}</p>
                </div>
              ))}
            </div>
            <ul className="mt-3 divide-y divide-line rounded-2xl bg-surface ring-1 ring-line">
              {LIGNES.map((l) => (
                <li key={l.nom} className="relative flex flex-col gap-3 py-4 pl-5 pr-4 first:rounded-t-2xl last:rounded-b-2xl sm:flex-row sm:items-center sm:gap-6">
                  <span aria-hidden className={`absolute inset-y-3 left-0 w-1 rounded-r ${TONS[l.tone].rail}`} />
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="w-20 shrink-0 text-center">
                      <span className="block text-[11px] leading-tight text-muted">Date limite</span>
                      <span className="mt-0.5 block text-xs text-muted">{l.mois}</span>
                      <span className="block font-display text-3xl leading-none tabular-nums">{l.jour}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {l.nom}
                        {l.tacite && <span className="rounded bg-paper px-1.5 py-0.5 text-xs font-normal">Reconduction tacite</span>}
                      </p>
                      <p className="text-sm text-muted">{l.info}</p>
                      <p className="text-sm text-muted">Expiration le {l.exp} · préavis {l.preavis}</p>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${TONS[l.tone].pastille}`}>{l.label}</span>
                    <p className="mt-1 text-xs tabular-nums text-muted">{eur(l.cout)} par an</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="t-etapes" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 id="t-etapes" className="font-display text-2xl sm:text-3xl">Comment ça marche</h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {ETAPES.map((e, i) => (
                <li key={e.t} className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-display text-white">{i + 1}</span>
                  <div>
                    <h3 className="font-semibold">{e.t}</h3>
                    <p className="mt-1 text-muted">{e.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="t-atouts" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="t-atouts" className="font-display text-2xl sm:text-3xl">Ce que vous y gagnez</h2>
          <dl className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {ATOUTS.map((a) => (
              <div key={a.t} className="flex gap-3">
                <Icon name="check" className="mt-1 shrink-0 text-good" />
                <div>
                  <dt className="font-semibold">{a.t}</dt>
                  <dd className="mt-0.5 text-muted">{a.d}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="t-confiance" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="rounded-3xl bg-ink px-6 py-10 text-white sm:px-10">
            <h2 id="t-confiance" className="font-display text-2xl sm:text-3xl">Vos documents restent privés</h2>
            <p className="mt-3 max-w-2xl text-white/75">
              Chaque document est stocké dans un espace privé, dans l'Union européenne, accessible uniquement avec votre compte. L'analyse automatique des PDF est facultative : vous pouvez toujours saisir les dates à la main. Vous savez exactement ce qui est transmis, et à qui, dans la page de confidentialité.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/login?mode=inscription" className="rounded-xl bg-white px-6 py-3 font-semibold text-ink hover:bg-white/90">Essayer Deadline</Link>
              <Link href="/confidentialite" className="font-medium text-white underline underline-offset-4 hover:text-white/80">Lire la page de confidentialité</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted sm:px-6">
          <Logo className="!text-lg text-ink" />
          <span>Deadline est en phase de test.</span>
          <Link href="/confidentialite" className="ml-auto hover:text-ink">Confidentialité</Link>
          {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-ink">Contact</a>}
          <Link href="/login" className="hover:text-ink">Se connecter</Link>
        </div>
      </footer>
    </div>
  );
}
