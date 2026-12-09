import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MODELE_CSV, construireCsv } from "@/lib/csv";
import type { Element } from "@/lib/types";

/** Export CSV de toutes les échéances de l'utilisateur connecté (?modele=1 : fichier vide avec les titres de colonnes). */
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const modele = new URL(req.url).searchParams.get("modele") === "1";
  let corps = MODELE_CSV;
  if (!modele) {
    // Le client Supabase applique la sécurité par ligne : seules les données de l'utilisateur sortent.
    const { data } = await supabase.from("elements").select("*").order("date_echeance", { nullsFirst: false });
    corps = construireCsv((data ?? []) as Element[]);
  }
  const nom = modele ? "deadline-modele.csv" : `deadline-export-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(corps, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nom}"`,
      "Cache-Control": "no-store",
    },
  });
}
