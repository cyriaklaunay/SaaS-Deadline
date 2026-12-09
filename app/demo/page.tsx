import type { Metadata } from "next";
import Dashboard from "@/components/Dashboard";
import { demoElements, demoHistorique } from "@/lib/demo";
import { PALIERS_PAR_DEFAUT } from "@/lib/types";

export const metadata: Metadata = { title: "Démonstration · Deadline" };
// Calculée à chaque visite (les dates suivent le calendrier), SANS aucun accès à la base de données :
// cette page n'importe ni Supabase ni les cookies. Elle ne peut donc afficher aucune donnée réelle.
export const dynamic = "force-dynamic";

export default function Page() {
  const elements = demoElements();
  return (
    <Dashboard
      demo
      elements={elements}
      historique={demoHistorique(elements)}
      reglages={{ rappels_actifs: true, paliers: PALIERS_PAR_DEFAUT }}
      emailActif={false}
      email=""
    />
  );
}
