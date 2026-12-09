import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Retour des liens envoyés par e-mail (confirmation du compte, mot de passe oublié). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const suite = url.searchParams.get("next") ?? "/";
  // Redirection interne uniquement (évite qu'un lien piégé renvoie vers un autre site).
  const destination = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destination, url.origin));
  }
  return NextResponse.redirect(new URL("/login?lien=invalide", url.origin));
}
