-- IRON CORE // Open Beta Legal Consents & Self-Service Account Deletion
-- Выполни этот SQL в Supabase -> SQL Editor

-- 1. User profile metadata for legal consent audit trail (152-FZ)
create table if not exists public.user_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  terms_accepted_at timestamptz,
  pd_consent_accepted_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Safe idempotent columns in case table already existed
alter table public.user_profiles
  add column if not exists terms_accepted_at timestamptz;
alter table public.user_profiles
  add column if not exists pd_consent_accepted_at timestamptz;
alter table public.user_profiles
  add column if not exists updated_at timestamptz not null default now();

alter table public.user_profiles enable row level security;
alter table public.user_profiles force row level security;

revoke all on table public.user_profiles from public, anon;
grant select, insert, update, delete on table public.user_profiles to authenticated;

drop policy if exists "Users manage own user_profiles" on public.user_profiles;
create policy "Users manage own user_profiles"
  on public.user_profiles
  as permissive
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. Self-service full account deletion RPC (removes user data + auth.users row)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.workout_sessions where user_id = v_uid;
  delete from public.nutrition_days where user_id = v_uid;
  delete from public.ironcore_backups where user_id = v_uid;
  delete from public.user_subscriptions where user_id = v_uid;
  delete from public.ai_usage_quotas where user_id = v_uid;
  delete from public.user_profiles where user_id = v_uid;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
