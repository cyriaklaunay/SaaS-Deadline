-- À exécuter une fois dans Supabase > SQL Editor (après migration-v4.sql).

-- 1) Durée d'engagement : différente de la fréquence de paiement.
--    Exemple : on paie chaque mois (fréquence) un contrat d'un an (engagement 12 mois).
--    Vide = inconnue : au renouvellement, on retombe sur la fréquence de paiement comme avant.
alter table public.elements
  add column if not exists duree_engagement_mois int
  check (duree_engagement_mois is null or duree_engagement_mois between 1 and 120);

-- 2) Renouvellement atomique : l'historique ET la nouvelle date sont enregistrés
--    ensemble, ou pas du tout. La ligne est verrouillée pendant l'opération,
--    ce qui évite deux renouvellements simultanés. Les règles RLS s'appliquent
--    (security invoker) : on ne peut renouveler que ses propres échéances.
create or replace function public.renouveler_element(
  p_id uuid,
  p_nouvelle_echeance date,
  p_nouveau_montant numeric default null
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  e public.elements%rowtype;
  m numeric(12,2);
begin
  select * into e from public.elements where id = p_id for update;
  if not found then
    raise exception 'Échéance introuvable' using errcode = 'P0002';
  end if;

  m := coalesce(p_nouveau_montant, e.montant);

  insert into public.renouvellements (element_id, ancienne_echeance, nouvelle_echeance, ancien_montant, nouveau_montant)
  values (p_id, e.date_echeance, p_nouvelle_echeance, e.montant, m);

  update public.elements
     set date_echeance = p_nouvelle_echeance, montant = m, statut = 'actif'
   where id = p_id;
end;
$$;

revoke all on function public.renouveler_element(uuid, date, numeric) from public, anon;
grant execute on function public.renouveler_element(uuid, date, numeric) to authenticated;
