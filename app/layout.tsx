import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Deadline — Ne plus oublier aucune échéance",
  description: "Contrats, assurances, licences, abonnements : toutes vos échéances au même endroit.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
