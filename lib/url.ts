/** Adresse publique du site (sans « / » final). Définir NEXT_PUBLIC_APP_URL dans Vercel quand le nom de domaine est en place. */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://saas-deadline.vercel.app").replace(/\/+$/, "");
