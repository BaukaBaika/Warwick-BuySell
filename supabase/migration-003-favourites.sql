-- ════════════════════════════════════════════════════════════════
--  Migration 003 — Favourites ("saved items"). Run after 002. Safe to re-run.
-- ════════════════════════════════════════════════════════════════
create table if not exists public.favourites (
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index if not exists favourites_listing on public.favourites (listing_id);

alter table public.favourites enable row level security;
revoke all on public.favourites from anon;
grant select, insert, delete on public.favourites to authenticated;

drop policy if exists "favourites: own read"   on public.favourites;
drop policy if exists "favourites: own add"    on public.favourites;
drop policy if exists "favourites: own remove" on public.favourites;
create policy "favourites: own read"   on public.favourites for select to authenticated using (user_id = auth.uid());
create policy "favourites: own add"    on public.favourites for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
create policy "favourites: own remove" on public.favourites for delete to authenticated using (user_id = auth.uid());

select 'favourites ready' as result;
