-- ════════════════════════════════════════════════════════════════
--  Warwick BuySell — database schema
--  Run once in Supabase → SQL Editor → New query → paste → Run.
--  Safe to re-run (uses IF NOT EXISTS / OR REPLACE where possible).
-- ════════════════════════════════════════════════════════════════

-- ── 1. Only Warwick emails can create accounts ───────────────────
create or replace function public.enforce_warwick_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or lower(new.email) !~ '^[^@\s]+@(live\.)?warwick\.ac\.uk$' then
    raise exception 'WARWICK_ONLY: only University of Warwick email addresses can sign up';
  end if;
  return new;
end $$;

drop trigger if exists enforce_warwick_email on auth.users;
create trigger enforce_warwick_email
  before insert or update of email on auth.users
  for each row execute function public.enforce_warwick_email();

-- ── 2. Tables ────────────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  email       text not null,
  first_name  text not null check (char_length(btrim(first_name)) between 1 and 50),
  last_name   text not null check (char_length(btrim(last_name)) between 1 and 50),
  terms_accepted_at timestamptz not null default now(),
  banned      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

create table if not exists public.listings (
  id            uuid primary key default gen_random_uuid(),
  seller_id     uuid not null references public.profiles(id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 3 and 80),
  description   text not null check (char_length(btrim(description)) between 10 and 2000),
  category      text not null check (category in
                  ('clothing','shoes','electronics','furniture','kitchen','books','sports','bikes','other')),
  size          text check (size is null or char_length(size) <= 20),
  condition     text not null check (condition in ('new','like_new','good','fair')),
  price         numeric(8,2) not null check (price >= 0 and price <= 10000),
  contact_email text not null check (lower(contact_email) ~ '^[^@\s]+@(live\.)?warwick\.ac\.uk$'),
  photos        text[] not null check (cardinality(photos) between 1 and 6),
  status        text not null default 'active' check (status in ('active','sold','removed')),
  created_at    timestamptz not null default now(),
  sold_at       timestamptz
);

create index if not exists listings_status_created on public.listings (status, created_at desc);
create index if not exists listings_category on public.listings (category) where status = 'active';
create index if not exists listings_seller on public.listings (seller_id);

-- Rule: the same person can't have two ACTIVE listings with the same title
create unique index if not exists listings_duplicate_active
  on public.listings (seller_id, lower(btrim(title))) where status = 'active';

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason      text not null check (reason in ('prohibited','offensive','scam','duplicate','wrong_category','other')),
  details     text check (details is null or char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at  timestamptz not null default now(),
  constraint reports_duplicate_per_user unique (listing_id, reporter_id)
);
create index if not exists reports_open on public.reports (status, created_at desc);

-- ── 3. Helper functions ──────────────────────────────────────────
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not banned);
$$;

-- Current user's profile + flags (null if not registered yet)
create or replace function public.me()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'first_name', p.first_name, 'last_name', p.last_name,
    'banned', p.banned, 'is_admin', exists (select 1 from public.admins a where a.user_id = p.id))
  from public.profiles p where p.id = auth.uid();
$$;

-- Admin: suspend / unsuspend a user (suspending hides their active listings)
create or replace function public.admin_set_ban(target uuid, value boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  update public.profiles set banned = value where id = target;
  if value then
    update public.listings set status = 'removed' where seller_id = target and status = 'active';
  end if;
end $$;

-- Listing rules: max 20 active per user, sold_at bookkeeping
create or replace function public.listings_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare becoming_active boolean;
begin
  if tg_op = 'INSERT' then
    becoming_active := new.status = 'active';
    new.created_at := now();
  else
    becoming_active := new.status = 'active' and old.status <> 'active';
    new.created_at := old.created_at;      -- can't be bumped
    new.seller_id  := old.seller_id;       -- can't be transferred
  end if;

  if becoming_active and (select count(*) from public.listings
        where seller_id = new.seller_id and status = 'active' and id <> new.id) >= 20 then
    raise exception 'ACTIVE_LIMIT';
  end if;

  if new.status = 'sold' then
    if tg_op = 'INSERT' or old.status <> 'sold' then new.sold_at := now(); end if;
  else
    new.sold_at := null;
  end if;
  new.title := btrim(new.title);
  return new;
end $$;

drop trigger if exists listings_before_write on public.listings;
create trigger listings_before_write
  before insert or update on public.listings
  for each row execute function public.listings_before_write();

-- ── 4. Row Level Security ────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.admins   enable row level security;
alter table public.listings enable row level security;
alter table public.reports  enable row level security;

-- Column-level access: other users can see names, never emails/ban flags
revoke all on public.profiles from anon, authenticated;
grant select (id, first_name, last_name, created_at) on public.profiles to authenticated;
grant insert (id, email, first_name, last_name)       on public.profiles to authenticated;
grant update (first_name, last_name)                  on public.profiles to authenticated;

grant usage on schema public to anon, authenticated;
grant execute on function public.me(), public.is_admin(), public.is_active_user(),
                          public.admin_set_ban(uuid, boolean) to authenticated;

revoke all on public.admins   from anon, authenticated;
revoke all on public.listings from anon;
revoke all on public.reports  from anon;
grant select, insert, update, delete on public.listings to authenticated;
grant select, insert, update        on public.reports  to authenticated;

drop policy if exists "profiles: read"       on public.profiles;
drop policy if exists "profiles: create own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: read" on public.profiles for select to authenticated using (true);
create policy "profiles: create own" on public.profiles for insert to authenticated
  with check (id = auth.uid() and lower(email) = lower(auth.jwt() ->> 'email'));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "listings: read"         on public.listings;
drop policy if exists "listings: create own"   on public.listings;
drop policy if exists "listings: update own"   on public.listings;
drop policy if exists "listings: admin update" on public.listings;
drop policy if exists "listings: delete own"   on public.listings;
create policy "listings: read" on public.listings for select to authenticated
  using ((status = 'active' and public.is_active_user()) or seller_id = auth.uid() or public.is_admin());
create policy "listings: create own" on public.listings for insert to authenticated
  with check (seller_id = auth.uid() and status = 'active' and public.is_active_user());
create policy "listings: update own" on public.listings for update to authenticated
  using (seller_id = auth.uid() and status <> 'removed' and public.is_active_user())
  with check (seller_id = auth.uid() and status in ('active','sold'));
create policy "listings: admin update" on public.listings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "listings: delete own" on public.listings for delete to authenticated
  using (seller_id = auth.uid() or public.is_admin());

drop policy if exists "reports: create"     on public.reports;
drop policy if exists "reports: admin read" on public.reports;
drop policy if exists "reports: admin edit" on public.reports;
create policy "reports: create" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and public.is_active_user());
create policy "reports: admin read" on public.reports for select to authenticated using (public.is_admin());
create policy "reports: admin edit" on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── 5. Photo storage ─────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "photos: upload own folder" on storage.objects;
drop policy if exists "photos: delete own"        on storage.objects;
create policy "photos: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_active_user());
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ════════════════════════════════════════════════════════════════
--  AFTER you have signed in once on the site, make yourself admin:
--
--  insert into public.admins (user_id)
--  select id from auth.users where email = 'YOUR_EMAIL@live.warwick.ac.uk';
-- ════════════════════════════════════════════════════════════════

-- ── 6. Site owner becomes admin automatically on registration ────
create or replace function public.auto_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = 'baurzhan.talipov@warwick.ac.uk' then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists auto_admin on public.profiles;
create trigger auto_admin after insert on public.profiles
  for each row execute function public.auto_admin();
