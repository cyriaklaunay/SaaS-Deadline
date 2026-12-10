import "./globals.css";
import type { Metadata, Viewport } from "next";

const SITE = process.env.NEXT_PUBLIC_APP_URL ?? "https://saas-deadline.vercel.app";
const TITRE = "Deadline — Suivi des échéances de contrats, assurances et abonnements";
const DESCRIPTION =
  "Déposez un PDF : Deadline lit la date d'expiration, le préavis et le montant, calcule la date limite pour résilier et vous prévient par e-mail.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITRE,
  description: DESCRIPTION,
  openGraph: { title: TITRE, description: DESCRIPTION, type: "website", locale: "fr_FR", siteName: "Deadline" },
  twitter: { card: "summary_large_image", title: TITRE, description: DESCRIPTION },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f6f7fa" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
