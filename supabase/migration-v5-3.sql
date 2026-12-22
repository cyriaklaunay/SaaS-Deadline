-- À exécuter une fois dans Supabase > SQL Editor (après migration-v5-2.sql),
-- AVANT de mettre en ligne le code correspondant. Sans effet sur l'ancien code ni sur les lignes existantes.

-- 1) Prix TTC à côté du prix HT (« montant » reste le prix HT). Vide = non renseigné.
-- 2) « Pas de préavis » et « non » (reconduction) ne se confondent plus avec « le document n'en parle pas ».
-- 3) Engagement déjà terminé : plus de date de fin à surveiller.
alter table public.elements
  add column if not exists montant_ttc numeric(12,2) check (montant_ttc is null or montant_ttc >= 0),
  add column if not exists preavis_connu boolean not null default true,
  add column if not exists tacite_connue boolean not null default true,
  add column if not exists engagement_termine boolean not null default false;

-- Au renouvellement : si le prix HT change, l'ancien TTC n'est plus valable, on le vide plutôt que de le deviner.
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
     set date_echeance = p_nouvelle_echeance, montant = m, statut = 'actif', engagement_termine = false,
         montant_ttc = case when m is distinct from e.montant then null else e.montant_ttc end
   where id = p_id;
end;
$$;

revoke all on function public.renouveler_element(uuid, date, numeric) from public, anon;
grant execute on function public.renouveler_element(uuid, date, numeric) to authenticated;

-- Prévient l'API Supabase que la table a changé.
notify pgrst, 'reload schema';

-- Vérification : le résultat doit afficher 4 lignes.
select column_name as colonne_ajoutee
  from information_schema.columns
 where table_schema = 'public' and table_name = 'elements'
   and column_name in ('montant_ttc', 'preavis_connu', 'tacite_connue', 'engagement_termine')
 order by 1;
