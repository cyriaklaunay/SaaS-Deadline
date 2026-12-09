-- Deadline v4 — à exécuter UNE SEULE FOIS dans Supabase > SQL Editor
-- Ne supprime aucune donnée existante.

-- 1. Échéance facultative
alter table public.elements alter column date_echeance drop not null;

-- 2. Statut d'une échéance
do $$ begin
  create type statut_element as enum ('actif','negociation','resilie','archive');
exception when duplicate_object then null; end $$;
alter table public.elements add column if not exists statut statut_element not null default 'actif';

-- 3. Préavis en jours, semaines ou mois
do $$ begin
  create type unite_preavis as enum ('jours','semaines','mois');
exception when duplicate_object then null; end $$;
alter table public.elements add column if not exists preavis_valeur int not null default 0;
alter table public.elements add column if not exists preavis_unite unite_preavis not null default 'jours';
update public.elements set preavis_valeur = preavis_jours where preavis_valeur = 0 and preavis_jours > 0;

-- 4. Réglages des rappels (un par utilisateur)
create table if not exists public.reglages (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  rappels_actifs boolean not null default true,
  paliers int[] not null default '{90,30,7,0}'
);
alter table public.reglages enable row level security;
drop policy if exists "reglages: propriétaire" on public.reglages;
create policy "reglages: propriétaire" on public.reglages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
