-- INSTALLATION COMPLÈTE DE PRÉAVÉO : à exécuter une seule fois, dans un projet Supabase NEUF et VIDE.
-- Remplace schema.sql et toutes les migrations. En cas d'erreur, rien n'est créé.
-- Résultat attendu : une ligne « Installation réussie ».
begin;

do $$ begin
  if to_regclass('public.elements') is not null then
    raise exception 'Préavéo est déjà installé dans ce projet : rien n''a été modifié.';
  end if;
end $$;

create type element_type as enum
  ('contrat','assurance','garantie','licence','abonnement','vehicule','equipement','entretien','autre');
create type periodicite as enum ('mensuel','trimestriel','annuel','unique');
create type statut_element as enum ('actif','negociation','resilie','archive');
create type unite_preavis as enum ('jours','semaines','mois');

create table public.elements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type element_type not null default 'contrat',
  nom text not null,
  fournisseur text,
  date_debut date,
  date_echeance date,
  preavis_jours int not null default 0,
  preavis_valeur int not null default 0,
  preavis_unite unite_preavis not null default 'jours',
  preavis_connu boolean not null default true,
  statut statut_element not null default 'actif',
  tacite_reconduction boolean not null default false,
  tacite_connue boolean not null default true,
  engagement_termine boolean not null default false,
  montant numeric(12,2),
  montant_ttc numeric(12,2) check (montant_ttc is null or montant_ttc >= 0),
  periodicite periodicite not null default 'annuel',
  duree_engagement_mois int check (duree_engagement_mois is null or duree_engagement_mois between 1 and 120),
  document_path text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.renouvellements (
  id uuid primary key default gen_random_uuid(),
  element_id uuid not null references public.elements(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date_renouvellement date not null default current_date,
  ancienne_echeance date,
  nouvelle_echeance date not null,
  ancien_montant numeric(12,2),
  nouveau_montant numeric(12,2),
  created_at timestamptz not null default now()
);

-- Évite les doublons de rappels (un seul e-mail par élément et par palier)
create table public.rappels_envoyes (
  element_id uuid not null references public.elements(id) on delete cascade,
  echeance date not null,
  palier int not null,
  envoye_le timestamptz not null default now(),
  statut text not null default 'envoye' check (statut in ('en_cours','envoye')),
  primary key (element_id, echeance, palier)
);

create table public.reglages (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  rappels_actifs boolean not null default true,
  paliers int[] not null default '{90,30,7,0}'
);

alter table public.elements enable row level security;
alter table public.reglages enable row level security;
alter table public.renouvellements enable row level security;
alter table public.rappels_envoyes enable row level security;

create policy "elements: propriétaire" on public.elements
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "renouvellements: propriétaire" on public.renouvellements
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reglages: propriétaire" on public.reglages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- rappels_envoyes : aucune policy => accessible uniquement via la clé service (cron)

-- Stockage des PDF : un dossier par utilisateur
insert into storage.buckets (id, name, public) values ('documents','documents',false)
  on conflict do nothing;
create policy "documents: lecture propriétaire" on storage.objects
  for select using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents: dépôt propriétaire" on storage.objects
  for insert with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents: suppression propriétaire" on storage.objects
  for delete using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- Quota d'analyses de PDF
create table if not exists public.extractions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists extractions_user_date on public.extractions (user_id, created_at desc);
alter table public.extractions enable row level security;
drop policy if exists "extractions: lecture propriétaire" on public.extractions;
drop policy if exists "extractions: ajout propriétaire" on public.extractions;
create policy "extractions: lecture propriétaire" on public.extractions for select using (user_id = auth.uid());
create policy "extractions: ajout propriétaire" on public.extractions for insert with check (user_id = auth.uid());

-- Renouvellement en une seule opération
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

-- Droits d'accès, écrits noir sur blanc : selon ses réglages, un projet neuf ne les donne pas automatiquement.
-- Les visiteurs non connectés (anon) n'ont accès à rien ; un compte connecté ne voit que ses lignes (règles ci-dessus).
grant usage on schema public to authenticated, service_role;
revoke all on public.elements, public.renouvellements, public.reglages, public.rappels_envoyes, public.extractions from anon, authenticated;
grant select, insert, update, delete on public.elements, public.renouvellements, public.reglages to authenticated;
grant select, insert on public.extractions to authenticated;
grant select on public.rappels_envoyes to authenticated; -- aucune règle de lecture : renvoie toujours une liste vide
grant all on public.elements, public.renouvellements, public.reglages, public.rappels_envoyes, public.extractions to service_role;

commit;

notify pgrst, 'reload schema';
select 'Installation réussie' as resultat;
