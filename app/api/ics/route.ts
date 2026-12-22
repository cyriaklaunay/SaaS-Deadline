import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { dateLimite, estActif, type Element } from "@/lib/types";

const echapper = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const jour = (iso: string) => iso.replace(/-/g, "");
function lendemain(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const { data } = await supabase.from("elements").select("*");
  const elements = (data ?? []) as Element[];
  const maintenant = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  const lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Preaveo//FR", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Préavéo"];

  const evenement = (uid: string, date: string, titre: string, description: string, rappel: boolean) => {
    lignes.push(
      "BEGIN:VEVENT",
      `UID:${uid}@deadline`,
      `DTSTAMP:${maintenant}`,
      `DTSTART;VALUE=DATE:${jour(date)}`,
      `DTEND;VALUE=DATE:${lendemain(date)}`,
      `SUMMARY:${echapper(titre)}`,
      `DESCRIPTION:${echapper(description)}`
    );
    if (rappel) lignes.push("BEGIN:VALARM", "TRIGGER:-P7D", "ACTION:DISPLAY", `DESCRIPTION:${echapper(titre)}`, "END:VALARM");
    lignes.push("END:VEVENT");
  };

  for (const e of elements) {
    // Pas d'échéance, ou échéance résiliée / archivée : rien à mettre dans l'agenda.
    const limite = dateLimite(e);
    if (!limite || !e.date_echeance || !estActif(e)) continue;
    const fournisseur = e.fournisseur ? ` (${e.fournisseur})` : "";
    evenement(
      `${e.id}-limite`,
      limite,
      `À traiter : ${e.nom}`,
      `Date limite pour résilier ou renégocier${fournisseur}.${e.tacite_reconduction ? " Reconduction tacite." : ""}${e.preavis_connu === false ? " Préavis non renseigné : la vraie date limite peut être plus tôt." : ""}`,
      true
    );
    if (limite !== e.date_echeance) evenement(`${e.id}-echeance`, e.date_echeance, `Échéance : ${e.nom}`, `Échéance du contrat${fournisseur}.`, false);
  }

  lignes.push("END:VCALENDAR");

  return new NextResponse(lignes.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="preaveo-echeances.ics"',
    },
  });
}
