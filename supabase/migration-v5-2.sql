-- À exécuter une fois dans Supabase > SQL Editor (après migration-v5.sql).

-- 1) Rappels : état de chaque rappel.
--    « en_cours » = réservé, envoi en route ; « envoye » = parti.
--    Une réservation restée « en_cours » plus de 15 minutes (arrêt brutal du serveur) est reprise par
--    l'exécution suivante : un rappel ne peut plus être perdu en silence.
--    Les rappels déjà enregistrés sont tous marqués « envoye ».
alter table public.rappels_envoyes
  add column if not exists statut text not null default 'envoye'
  check (statut in ('en_cours', 'envoye'));

-- 2) Quota d'analyses de PDF (chaque analyse coûte de l'argent côté Anthropic).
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
