-- IRON CORE v15.0 // Hardened Supabase PostgreSQL Schema
-- Composite PKs (anti-IDOR / anti-collision) + Strict Authenticated RLS + Least Privilege
-- Выполни этот SQL в Supabase -> SQL Editor

create table if not exists public.ironcore_backups (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sync_code text not null check (char_length(sync_code) between 8 and 64 and sync_code ~ '^[a-z0-9_-]+$'),
  payload jsonb not null check (pg_column_size(payload) <= 1572864),
  updated_at timestamptz not null default now(),
  primary key (user_id, sync_code)
);

-- Safe idempotent migration if table previously had single-column PK (sync_code)
do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public'
      and table_name = 'ironcore_backups'
      and constraint_type = 'PRIMARY KEY'
  ) then
    if (
      select count(*) from information_schema.key_column_usage
      where table_schema = 'public'
        and table_name = 'ironcore_backups'
        and constraint_name = 'ironcore_backups_pkey'
    ) = 1 then
      alter table public.ironcore_backups drop constraint ironcore_backups_pkey;
      alter table public.ironcore_backups add primary key (user_id, sync_code);
    end if;
  end if;
end $$;

alter table public.ironcore_backups
  alter column user_id set default auth.uid();

alter table public.ironcore_backups enable row level security;
alter table public.ironcore_backups force row level security;

revoke all on table public.ironcore_backups from public, anon;
grant select, insert, update, delete on table public.ironcore_backups to authenticated;

drop policy if exists "Allow read/write by sync_code" on public.ironcore_backups;
drop policy if exists "Allow owner or sync_code access" on public.ironcore_backups;
drop policy if exists "Users manage own backups" on public.ironcore_backups;

create policy "Users manage own backups"
  on public.ironcore_backups
  as permissive
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.workout_sessions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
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
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Safe idempotent migration if workout_sessions previously had single-column PK (id)
do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public'
      and table_name = 'workout_sessions'
      and constraint_type = 'PRIMARY KEY'
  ) then
    if (
      select count(*) from information_schema.key_column_usage
      where table_schema = 'public'
        and table_name = 'workout_sessions'
        and constraint_name = 'workout_sessions_pkey'
    ) = 1 then
      alter table public.workout_sessions drop constraint workout_sessions_pkey;
      alter table public.workout_sessions add primary key (user_id, id);
    end if;
  end if;
end $$;

create index if not exists idx_workout_sessions_user_date
  on public.workout_sessions (user_id, session_date desc);

alter table public.workout_sessions enable row level security;
alter table public.workout_sessions force row level security;

revoke all on table public.workout_sessions from public, anon;
grant select, insert, update, delete on table public.workout_sessions to authenticated;

drop policy if exists "Users manage own workout_sessions" on public.workout_sessions;
create policy "Users manage own workout_sessions"
  on public.workout_sessions
  as permissive
  for all
  to authenticated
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
alter table public.nutrition_days force row level security;

revoke all on table public.nutrition_days from public, anon;
grant select, insert, update, delete on table public.nutrition_days to authenticated;

drop policy if exists "Users manage own nutrition_days" on public.nutrition_days;
create policy "Users manage own nutrition_days"
  on public.nutrition_days
  as permissive
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ============================================================================
-- IRON CORE 8.1 // Server-Side PRO Entitlements & AI Usage Quotas
-- Users can ONLY read their own rows. Writes are restricted to service_role (webhooks/API).
-- ============================================================================

create table if not exists public.user_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'pro_monthly', 'pro_annual', 'pro_lifetime')),
  status text not null default 'active' check (status in ('active', 'trialing', 'canceled', 'expired')),
  provider text not null default 'web' check (provider in ('web', 'stripe', 'yookassa', 'revenuecat', 'apple')),
  provider_customer_id text,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_subscriptions enable row level security;

drop policy if exists "Users read own subscription" on public.user_subscriptions;
create policy "Users read own subscription"
  on public.user_subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

create table if not exists public.ai_usage_quotas (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_ym text not null check (period_ym ~ '^\d{4}-\d{2}$'),
  used_count integer not null default 0 check (used_count >= 0 and used_count <= 10000),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_ym)
);

alter table public.ai_usage_quotas enable row level security;

drop policy if exists "Users read own ai quota" on public.ai_usage_quotas;
create policy "Users read own ai quota"
  on public.ai_usage_quotas
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Atomic server-side AI quota increment (eliminates TOCTOU race conditions)
create or replace function public.increment_ai_quota(
  p_user_id uuid,
  p_month text,
  p_limit integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.ai_usage_quotas (user_id, period_ym, used_count, updated_at)
  values (p_user_id, p_month, 1, now())
  on conflict (user_id, period_ym) do update
    set used_count = public.ai_usage_quotas.used_count + 1,
        updated_at = now()
    where public.ai_usage_quotas.used_count < p_limit
  returning used_count into v_count;

  return v_count;
end;
$$;

revoke all on function public.increment_ai_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.increment_ai_quota(uuid, text, integer) to service_role;
