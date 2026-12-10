/**
 * Supabase ne renvoie jamais plus de 1000 lignes par requête, sans erreur ni avertissement.
 * Cette fonction lit page par page jusqu'à la fin, et échoue franchement si une page est en erreur
 * (une lecture partielle ne doit jamais être prise pour la liste complète).
 * La requête doit avoir un tri stable (par identifiant, par exemple).
 */
export async function toutLire<T>(
  page: (de: number, a: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  taille = 1000
): Promise<T[]> {
  const tout: T[] = [];
  for (let de = 0; ; de += taille) {
    const { data, error } = await page(de, de + taille - 1);
    if (error) throw new Error(error.message);
    const lot = data ?? [];
    tout.push(...lot);
    if (lot.length < taille) return tout;
  }
}
