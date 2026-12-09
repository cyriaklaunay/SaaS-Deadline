import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TYPES = ["recovery", "email", "signup"] as const;
type TypeLien = (typeof TYPES)[number];

/**
 * Valide le lien reçu par e-mail (mot de passe oublié, confirmation d'inscription).
 * Contrairement à l'ancien lien, il ne dépend pas du navigateur qui a fait la demande :
 * on peut demander le lien sur un PC et l'ouvrir sur un téléphone.
 * La validation se fait au clic sur un bouton (POST), pas à l'ouverture du lien, pour que les
 * antivirus et messageries qui « pré-visitent » les liens ne le consomment pas à notre place.
 */
export async function POST(req: Request) {
  const origine = new URL(req.url).origin;
  const fd = await req.formData();
  const tokenHash = String(fd.get("token_hash") ?? "");
  const type = String(fd.get("type") ?? "") as TypeLien;
  const suite = String(fd.get("next") ?? "/");
  const destination = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";
  const invalide = NextResponse.redirect(new URL("/login?lien=invalide", origine), 303);

  if (!tokenHash || !(TYPES as readonly string[]).includes(type)) return invalide;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return invalide;
  return NextResponse.redirect(new URL(destination, origine), 303);
}
