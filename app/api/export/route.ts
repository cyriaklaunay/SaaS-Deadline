import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { EXEMPLE_CSV, MODELE_CSV, construireCsv } from "@/lib/csv";
import type { Element } from "@/lib/types";

/** Export CSV de toutes les échéances de l'utilisateur connecté (?modele=1 : titres seuls, ?exemple=1 : titres + 2 lignes d'exemple). */
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const exemple = params.get("exemple") === "1";
  const modele = params.get("modele") === "1" || exemple;
  let corps = exemple ? EXEMPLE_CSV : MODELE_CSV;
  if (!modele) {
    // Le client Supabase applique la sécurité par ligne : seules les données de l'utilisateur sortent.
    const { data } = await supabase.from("elements").select("*").order("date_echeance", { nullsFirst: false });
    corps = construireCsv((data ?? []) as Element[]);
  }
  const nom = exemple ? "deadline-exemple.csv" : modele ? "deadline-modele.csv" : `deadline-export-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(corps, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nom}"`,
      "Cache-Control": "no-store",
    },
  });
}
