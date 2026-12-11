import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Retour des liens envoyés par e-mail (confirmation du compte, mot de passe oublié). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const suite = url.searchParams.get("next") ?? "/";
  // Redirection interne uniquement (évite qu'un lien piégé renvoie vers un autre site).
  const destination = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";

  if (code) {
    const reponse = NextResponse.redirect(new URL(destination, url.origin));
    const store = await cookies();
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => list.forEach(({ name, value, options }) => reponse.cookies.set(name, value, options)),
      },
    });
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return reponse;
  }
  return NextResponse.redirect(new URL("/login?lien=invalide", url.origin));
}
