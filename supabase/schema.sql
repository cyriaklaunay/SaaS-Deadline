-- À exécuter dans Supabase > SQL Editor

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

-- Fonction renouveler_element : voir migration-v5-3.sql

-- Quota d'analyses de PDF et statut des rappels : voir migration-v5-2.sql
