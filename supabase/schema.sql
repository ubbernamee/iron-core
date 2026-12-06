-- IRON CORE v14.1 // Hardened Supabase PostgreSQL Schema (Strict Auth + RLS + Anti-IDOR)
-- Выполни этот SQL в Supabase -> SQL Editor

create table if not exists public.ironcore_backups (
  sync_code text primary key check (char_length(sync_code) between 8 and 64 and sync_code ~ '^[a-z0-9_-]+$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  payload jsonb not null check (pg_column_size(payload) <= 1572864),
  updated_at timestamptz not null default now()
);

alter table public.ironcore_backups
  alter column user_id set default auth.uid();

alter table public.ironcore_backups enable row level security;

drop policy if exists "Allow read/write by sync_code" on public.ironcore_backups;
drop policy if exists "Allow owner or sync_code access" on public.ironcore_backups;
drop policy if exists "Users manage own backups" on public.ironcore_backups;

create policy "Users manage own backups"
  on public.ironcore_backups
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.workout_sessions (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_date date not null,
  program_id text not null,
  program_title text not null,
  week integer not null default 1 check (week between 1 and 52),
  day_title text not null,
  tonnage_kg integer not null default 0 check (tonnage_kg >= 0 and tonnage_kg <= 250000),
  completed_sets integer not null default 0 check (completed_sets >= 0 and completed_sets <= 500),
  total_sets integer not null default 0 check (total_sets >= 0 and total_sets <= 500),
  exercises jsonb not null default '[]'::jsonb check (pg_column_size(exercises) <= 262144),
  muscle_load jsonb not null default '{}'::jsonb check (pg_column_size(muscle_load) <= 16384),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workout_sessions_user_date
  on public.workout_sessions (user_id, session_date desc);

alter table public.workout_sessions enable row level security;

drop policy if exists "Users manage own workout_sessions" on public.workout_sessions;
create policy "Users manage own workout_sessions"
  on public.workout_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.nutrition_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_date date not null,
  bodyweight numeric(5,2) not null default 78.0 check (bodyweight between 30 and 300),
  day_type text not null default 'workout' check (day_type in ('workout', 'rest')),
  kcal integer not null default 0 check (kcal between 0 and 15000),
  protein integer not null default 0 check (protein between 0 and 1000),
  fat integer not null default 0 check (fat between 0 and 1000),
  carbs integer not null default 0 check (carbs between 0 and 1500),
  water_ml integer not null default 0 check (water_ml between 0 and 15000),
  entries jsonb not null default '[]'::jsonb check (pg_column_size(entries) <= 262144),
  updated_at timestamptz not null default now(),
  primary key (user_id, day_date)
);

alter table public.nutrition_days enable row level security;

drop policy if exists "Users manage own nutrition_days" on public.nutrition_days;
create policy "Users manage own nutrition_days"
  on public.nutrition_days
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
