import "./globals.css";
import type { Metadata, Viewport } from "next";

const SITE = process.env.NEXT_PUBLIC_APP_URL ?? "https://saas-deadline.vercel.app";
const TITRE = "Deadline — Ne plus oublier aucune échéance";
const DESCRIPTION =
  "Contrats, assurances, licences, abonnements : toutes vos dates au même endroit. Deadline calcule la date limite pour résilier ou renégocier.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITRE,
  description: DESCRIPTION,
  openGraph: { title: TITRE, description: DESCRIPTION, type: "website", locale: "fr_FR", siteName: "Deadline" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#edf0f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
