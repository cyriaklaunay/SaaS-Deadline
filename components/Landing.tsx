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
  { t: "Déposez un document", d: "Un contrat, une assurance, une facture d'abonnement : un PDF, même scanné. Vous pouvez aussi tout saisir à la main, ou importer votre tableau enregistré en CSV." },
  { t: "Vérifiez ce qui a été trouvé", d: "Préavéo repère la date d'expiration, le préavis et le montant. Ce qui manque ou semble douteux est signalé : rien n'est inventé." },
  { t: "Agissez avant la date limite", d: "La date limite d'action, c'est l'expiration moins le préavis : le dernier jour pour résilier ou renégocier. Vous la voyez dans votre tableau de bord, triée de la plus proche à la plus lointaine." },
];
const ATOUTS: { t: string; d: string; icone: "calendar" | "refresh" | "wallet" | "download" }[] = [
  { icone: "calendar", t: "Une vraie date limite", d: "Le préavis est déjà déduit : plus de calcul à la main, en jours, semaines ou mois." },
  { icone: "refresh", t: "Les reconductions tacites repérées", d: "Voyez d'un coup d'œil ce qui se renouvelle tout seul si vous ne faites rien." },
  { icone: "wallet", t: "L'historique des prix", d: "À chaque renouvellement, la variation du prix est conservée, en euros et en pourcentage." },
  { icone: "download", t: "Vos données restent à vous", d: "Export CSV à tout moment, agenda compatible Outlook et Google Agenda." },
];
const FAQ: { q: string; r: string; lien?: { href: string; texte: string } }[] = [
  { q: "Dois-je tout saisir à la main ?", r: "Non. Déposez un PDF, même scanné : Préavéo lit la date d'expiration, le préavis et le montant. Vous pouvez aussi tout saisir à la main si vous préférez." },
  { q: "Puis-je importer ma liste de contrats existante ?", r: "Oui, au format CSV. Dans Excel : Fichier, Enregistrer sous, CSV. Importez ensuite le fichier dans « Rappels et données ». Un modèle à remplir est téléchargeable au même endroit." },
  { q: "Et si une date est mal lue ?", r: "Rien n'est enregistré sans votre accord. Les champs lus dans le document s'affichent pour vérification, ceux dont la lecture est incertaine sont signalés en jaune, et vous corrigez avant d'enregistrer." },
  { q: "Pourquoi pas un simple rappel dans mon agenda ?", r: "Un rappel donne une date, sans son contexte. Préavéo calcule la date limite (expiration moins préavis), garde le document, le montant et l'historique des prix, et envoie des e-mails avant l'échéance. Si la personne qui suivait le contrat change de poste, l'information reste." },
  { q: "Où sont stockés mes documents ?", r: "Chez Supabase, à Francfort (Union européenne), dans un espace privé accessible uniquement avec votre compte. Si vous utilisez la lecture automatique, le contenu du PDF est transmis à Anthropic (l'assistant Claude), ce qui peut se faire hors de l'Union européenne.", lien: { href: "/confidentialite", texte: "Voir la page de confidentialité" } },
  { q: "Combien de temps faut-il pour démarrer ?", r: "Quelques minutes : créez un compte, déposez un premier document, vérifiez, enregistrez. Vous pouvez d'abord regarder la démonstration, sans inscription." },
  { q: "Combien ça coûte ?", r: "Préavéo est gratuit pendant la phase de test. Le tarif sera annoncé avant tout passage payant, et vous pouvez exporter toutes vos données à tout moment." },
];
const MAIL_DEMO = "mailto:" + CONTACT_EMAIL + "?subject=" + encodeURIComponent("Demande de démonstration Préavéo");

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
    name: "Préavéo",
    url: SITE_URL,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: "fr",
    description:
      "Logiciel en ligne de suivi des échéances de contrats, assurances, licences et abonnements pour TPE et PME : lecture automatique des PDF, date limite de résiliation, rappels par e-mail.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  };
  const donneesFaq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.r } })),
  };
  const vedette = LIGNES[LIGNES.length - 1];
  return (
    <div className="min-h-dvh">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(donneesStructurees) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(donneesFaq) }} />
      <header className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-4 sm:gap-3 sm:px-6">
        <Logo className="text-ink !text-xl sm:!text-2xl" />
        <nav className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/demo" className="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface sm:block">Démonstration</Link>
          <Link href="/login" className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium hover:bg-surface sm:px-3">Se connecter</Link>
          <Link href="/login?mode=inscription" className="whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-ink/90 sm:px-4">Essayer<span className="hidden sm:inline">&nbsp;Préavéo</span></Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14">
            <div className="min-w-0">
              <h1 className="font-display text-4xl leading-[1.1] sm:text-6xl">Sachez jusqu'à quand vous pouvez résilier vos contrats.</h1>
              <p className="mt-5 max-w-xl text-lg text-muted sm:text-xl">
                Importez un PDF : Préavéo lit la date d'expiration, le préavis et le montant, puis calcule la date limite pour résilier ou renégocier.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link href="/login?mode=inscription" className="inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-ink/90">
                  Essayer Préavéo
                </Link>
                <a href="/demo" className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-accent/90">Voir la démonstration</a>
                {CONTACT_EMAIL && <a href={MAIL_DEMO} className="text-base font-semibold text-ink underline underline-offset-4 hover:text-accent">Demander une démo</a>}
              </div>
              <p className="mt-3 text-sm text-muted">Gratuit pendant la phase de test. La démonstration s'ouvre sans inscription.</p>
            </div>
            <figure className="min-w-0 rounded-3xl bg-surface p-5 shadow-sm ring-1 ring-line sm:p-6" aria-label="Exemple fictif d'un contrat suivi dans Préavéo">
              <figcaption className="flex items-center justify-between gap-3 text-sm text-muted">
                <span>{vedette.nom}</span>
                <span className="rounded bg-paper px-1.5 py-0.5 text-xs">Exemple fictif</span>
              </figcaption>
              <p className="mt-5 text-sm text-muted">Date limite pour agir</p>
              <p className="font-display text-4xl leading-tight sm:text-5xl">
                {vedette.jour} {vedette.mois}
              </p>
              <p className="mt-1">
                <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${TONS[vedette.tone].pastille}`}>{vedette.label}</span>
              </p>
              <p className="mt-3 text-sm text-muted">Le contrat expire le {vedette.exp}, mais il faut agir avant.</p>
              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm">
                <div>
                  <dt className="text-muted">Expiration</dt>
                  <dd className="font-medium">{vedette.exp}</dd>
                </div>
                <div>
                  <dt className="text-muted">Préavis</dt>
                  <dd className="font-medium">{vedette.preavis}</dd>
                </div>
                <div>
                  <dt className="text-muted">Coût</dt>
                  <dd className="font-medium tabular-nums">{eur(vedette.cout)} par an</dd>
                </div>
                <div>
                  <dt className="text-muted">Si rien n'est fait</dt>
                  <dd className="font-medium">{vedette.tacite ? "Il se renouvelle" : "Il prend fin"}</dd>
                </div>
              </dl>
            </figure>
          </div>
        </section>

        <section aria-labelledby="t-retard" className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
          <div className="grid items-center gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
            <div className="min-w-0">
              <h2 id="t-retard" className="font-display text-2xl sm:text-3xl">Quand la date de fin arrive trop tard</h2>
              <p className="mt-3 max-w-lg text-muted">
                Un {vedette.nom.toLowerCase()} expire le {vedette.exp}. Mais pour l'arrêter ou le renégocier, il fallait agir avant le {Number(vedette.jour)} {vedette.mois}. C'est la date limite : l'expiration moins le préavis ({vedette.preavis}).
              </p>
              <p className="mt-3 max-w-lg text-muted">Préavéo calcule cette date pour vous et la place en tête de votre liste.</p>
            </div>
            <div className="min-w-0 rounded-3xl bg-surface p-5 ring-1 ring-line sm:p-6" role="img" aria-label={`Ligne de temps : aujourd'hui, date limite le ${Number(vedette.jour)} ${vedette.mois}, expiration le ${vedette.exp}`}>
              <div className="flex h-3 w-full overflow-hidden rounded-full">
                <div className="w-[55%] bg-good/70" />
                <div className="w-[45%] bg-late/70" />
              </div>
              <div className="mt-3 flex justify-between gap-2 text-sm">
                <div>
                  <p className="text-muted">Aujourd'hui</p>
                </div>
                <div className="text-center">
                  <p className="text-muted">Date limite</p>
                  <p className="font-display text-xl tabular-nums">{Number(vedette.jour)} {vedette.mois}</p>
                </div>
                <div className="text-right">
                  <p className="text-muted">Expiration</p>
                  <p className="font-display text-xl tabular-nums">{vedette.exp}</p>
                </div>
              </div>
              <ul className="mt-4 grid gap-2 border-t border-line pt-4 text-sm sm:grid-cols-2">
                <li className="flex items-start gap-2"><span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-good/70" />Vous pouvez encore résilier ou renégocier.</li>
                <li className="flex items-start gap-2"><span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-late/70" />Le préavis a commencé : trop tard pour agir.</li>
              </ul>
            </div>
          </div>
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

        <section aria-labelledby="t-etapes" className="bg-ink text-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="t-etapes" className="font-display text-2xl sm:text-3xl">Comment ça marche</h2>
              <p className="text-sm text-white/65">Écrans d'exemple, données fictives</p>
            </div>
            <ol className="mt-8 grid gap-6 md:grid-cols-3 md:grid-rows-[auto_1fr] md:gap-y-0">
              <li className="flex min-w-0 flex-col md:row-span-2 md:grid md:grid-rows-subgrid">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-ink">1</span>
                  <div>
                    <h3 className="font-semibold">{ETAPES[0].t}</h3>
                    <p className="mt-1 text-sm text-white/75">{ETAPES[0].d}</p>
                  </div>
                </div>
                <div aria-hidden className="mt-5 rounded-2xl bg-surface p-4 text-ink shadow-sm">
                  <div className="flex items-center gap-3 rounded-xl border-2 border-dashed border-line bg-paper/60 p-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><Icon name="upload" size={20} /></span>
                    <span className="min-w-0 text-sm">
                      <span className="block font-medium">Déposez un PDF pour remplir automatiquement</span>
                      <span className="block text-muted">Contrat, assurance, facture…</span>
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-3 rounded-xl bg-good-soft px-4 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-good text-white"><Icon name="check" size={16} /></span>
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-medium">contrat-maintenance.pdf</span>
                      <span className="block text-good">Document lu</span>
                    </span>
                  </div>
                </div>
              </li>
              <li className="flex min-w-0 flex-col md:row-span-2 md:grid md:grid-rows-subgrid">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-ink">2</span>
                  <div>
                    <h3 className="font-semibold">{ETAPES[1].t}</h3>
                    <p className="mt-1 text-sm text-white/75">{ETAPES[1].d}</p>
                  </div>
                </div>
                <div aria-hidden className="mt-5 flex-1 space-y-2.5 rounded-2xl bg-surface p-4 text-ink shadow-sm">
                  {[
                    { l: "Nom", v: vedette.nom, b: "détecté" },
                    { l: "Expiration", v: vedette.exp, b: "détecté" },
                    { l: "Préavis", v: vedette.preavis, b: "détecté" },
                    { l: "Montant annuel", v: eur(vedette.cout), b: "à vérifier" },
                  ].map((c) => (
                    <div key={c.l}>
                      <p className="mb-1 flex items-center gap-2 text-xs font-medium">
                        {c.l}
                        <span className={`rounded-full px-2 py-0.5 text-[11px] ${c.b === "à vérifier" ? "bg-near-soft text-near" : "bg-accent-soft text-accent"}`}>{c.b}</span>
                      </p>
                      <p className={`rounded-lg border px-3 py-2 text-sm ${c.b === "à vérifier" ? "border-near/50 bg-near-soft/50" : "border-accent/40 bg-accent-soft/40"}`}>{c.v}</p>
                    </div>
                  ))}
                </div>
              </li>
              <li className="flex min-w-0 flex-col md:row-span-2 md:grid md:grid-rows-subgrid">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-ink">3</span>
                  <div>
                    <h3 className="font-semibold">{ETAPES[2].t}</h3>
                    <p className="mt-1 text-sm text-white/75">{ETAPES[2].d}</p>
                  </div>
                </div>
                <div aria-hidden className="mt-5 rounded-2xl bg-surface p-4 text-ink shadow-sm">
                  <div className="relative flex items-center gap-4 rounded-xl bg-paper py-4 pl-5 pr-4">
                    <span className={`absolute inset-y-3 left-0 w-1 rounded-r ${TONS[vedette.tone].rail}`} />
                    <div className="w-16 shrink-0 text-center">
                      <span className="block text-[11px] leading-tight text-muted">Date limite</span>
                      <span className="block text-xs text-muted">{vedette.mois}</span>
                      <span className="block font-display text-3xl leading-none tabular-nums">{vedette.jour}</span>
                    </div>
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">{vedette.nom}</p>
                      <p className="text-muted">Expiration le {vedette.exp}</p>
                    </div>
                  </div>
                  <p className="mt-3 flex items-center justify-between gap-2 text-sm">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TONS[vedette.tone].pastille}`}>{vedette.label}</span>
                    <span className="tabular-nums text-muted">{eur(vedette.cout)} par an</span>
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section aria-labelledby="t-atouts" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <h2 id="t-atouts" className="font-display text-3xl sm:text-4xl">Ce que vous y gagnez</h2>
          <p className="mt-3 max-w-2xl text-lg text-muted">Quatre choses que vous n'avez plus à garder en tête.</p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 sm:gap-5">
            {ATOUTS.map((a) => (
              <li key={a.t} className="flex gap-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line sm:p-6">
                <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-white">
                  <Icon name={a.icone} size={22} />
                </span>
                <div>
                  <h3 className="text-lg font-semibold leading-snug">{a.t}</h3>
                  <p className="mt-1.5 text-muted">{a.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="faq" aria-labelledby="t-faq" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
            <h2 id="t-faq" className="font-display text-2xl sm:text-3xl">Questions fréquentes</h2>
            <div className="mt-6 divide-y divide-line border-y border-line">
              {FAQ.map((f) => (
                <details key={f.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                    <span>{f.q}</span>
                    <span aria-hidden className="mt-0.5 shrink-0 text-xl leading-none text-muted transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-muted">
                    {f.r}
                    {f.lien && (
                      <>
                        {" "}
                        <Link href={f.lien.href} className="font-medium text-ink underline underline-offset-4 hover:text-accent">{f.lien.texte}</Link>.
                      </>
                    )}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="t-invitation" className="mx-auto max-w-6xl px-4 pb-10 pt-14 text-center sm:px-6">
          <h2 id="t-invitation" className="mx-auto max-w-2xl font-display text-2xl sm:text-3xl">On regarde votre prochain préavis ensemble ?</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted">En 20 minutes, je vous montre comment retrouver la date limite d'un contrat et mettre en place son suivi.</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            {CONTACT_EMAIL ? (
              <a href={MAIL_DEMO} className="rounded-xl bg-ink px-6 py-3 font-semibold text-white hover:bg-ink/90">Demander une démo</a>
            ) : (
              <Link href="/login?mode=inscription" className="rounded-xl bg-ink px-6 py-3 font-semibold text-white hover:bg-ink/90">Essayer Préavéo</Link>
            )}
            <a href="/demo" className="rounded-xl bg-surface px-6 py-3 font-semibold text-ink ring-1 ring-line hover:bg-paper">Voir la démonstration</a>
          </div>
        </section>

        <section aria-labelledby="t-confiance" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="rounded-3xl bg-ink px-6 py-10 text-white sm:px-10">
            <h2 id="t-confiance" className="font-display text-2xl sm:text-3xl">Vos documents restent privés</h2>
            <p className="mt-3 max-w-2xl text-white/75">
              Chaque document est stocké chez Supabase, à Francfort (Union européenne), dans un espace privé accessible uniquement avec votre compte. La lecture automatique est facultative : si vous l'utilisez, le PDF est transmis à Anthropic, dont le traitement peut avoir lieu hors de l'Union européenne. Sinon, saisissez les dates à la main. Le détail est dans la page de confidentialité.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/login?mode=inscription" className="rounded-xl bg-white px-6 py-3 font-semibold text-ink hover:bg-white/90">Essayer Préavéo</Link>
              <Link href="/confidentialite" className="font-medium text-white underline underline-offset-4 hover:text-white/80">Lire la page de confidentialité</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 text-sm text-muted sm:grid-cols-[1.2fr_1fr_1fr] sm:px-6">
          <div>
            <Logo className="!text-lg text-ink" />
            <p className="mt-2 max-w-xs">Suivi des échéances de contrats, assurances, licences et abonnements pour TPE et PME. Préavéo est en phase de test.</p>
            <p className="mt-2">Fait en France.</p>
          </div>
          <nav aria-label="Préavéo" className="flex flex-col gap-2">
            <span className="font-semibold text-ink">Préavéo</span>
            <Link href="/demo" className="hover:text-ink">Démonstration</Link>
            <a href="#faq" className="hover:text-ink">Questions fréquentes</a>
            <Link href="/login" className="hover:text-ink">Se connecter</Link>
          </nav>
          <nav aria-label="Informations" className="flex flex-col gap-2">
            <span className="font-semibold text-ink">Informations</span>
            <Link href="/confidentialite" className="hover:text-ink">Confidentialité</Link>
            <Link href="/mentions-legales" className="hover:text-ink">Mentions légales</Link>
            {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-ink">Contact</a>}
            {CONTACT_EMAIL && <a href={MAIL_DEMO} className="hover:text-ink">Demander une démo</a>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
