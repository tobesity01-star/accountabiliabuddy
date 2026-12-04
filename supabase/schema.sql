-- Accountabiliabuddy database
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
--
-- Safe to run again whenever this file changes: it creates what's missing,
-- upgrades what's already there, and never deletes your data.

-- ---------------------------------------------------------------------------
-- Profiles: one row per person, created automatically when someone signs up.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Signed-in people can see everyone" on public.profiles;
create policy "Signed-in people can see everyone"
  on public.profiles for select to authenticated
  using (true);

drop policy if exists "You can rename yourself" on public.profiles;
create policy "You can rename yourself"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
        split_part(new.email, '@', 1)
      ),
      30
    )
  );
  return new;
end;
$$;

-- It only runs as the sign-up trigger below; nobody should call it through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Activities: everything anyone logs.
--   type 'pullups'   amount = reps in the set
--   type 'dead_hang' amount = seconds held (to a tenth)
-- Later types like 'run_km' or 'gym_session' fit without changes.
-- `local_date` is the logger's own calendar day, so midnight is your midnight.
-- `pb_attempt` marks a pull-up set done as an all-out max attempt.
-- ---------------------------------------------------------------------------
create table if not exists public.activities (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type       text not null default 'pullups' check (type ~ '^[a-z_]{1,30}$'),
  amount     numeric not null check (amount > 0 and amount <= 1000),
  local_date date not null,
  pb_attempt boolean not null default false,
  created_at timestamptz not null default now()
);

-- Upgrades databases created before PB attempts existed.
alter table public.activities add column if not exists pb_attempt boolean not null default false;

create index if not exists activities_local_date_idx on public.activities (local_date);
create index if not exists activities_user_date_idx on public.activities (user_id, local_date);

alter table public.activities enable row level security;

drop policy if exists "Signed-in people can see every set" on public.activities;
create policy "Signed-in people can see every set"
  on public.activities for select to authenticated
  using (true);

drop policy if exists "You can log your own sets" on public.activities;
create policy "You can log your own sets"
  on public.activities for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "You can delete your own sets" on public.activities;
create policy "You can delete your own sets"
  on public.activities for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Let signed-in people reach these tables through the API. Supabase usually
-- grants this already; saying it explicitly covers projects where it doesn't.
-- The policies above still decide which rows each person can touch.
grant select, update on public.profiles to authenticated;
grant select, insert, delete on public.activities to authenticated;

-- Live updates: lets the app see your buddy's sets the moment they log them.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activities'
  ) then
    alter publication supabase_realtime add table public.activities;
  end if;
end;
$$;
