-- ════════════════════════════════════════════════════════════════
--  Migration 002 — CampusSwap: all UK universities
--  Run AFTER schema.sql. Safe to re-run.
--  (supabase/migration-002.sql is generated: head + universities + tail)
-- ════════════════════════════════════════════════════════════════

create table if not exists public.universities (
  id      text primary key,
  name    text not null,
  domains text[] not null
);
alter table public.universities enable row level security;
grant select on public.universities to anon, authenticated;
drop policy if exists "universities: read" on public.universities;
create policy "universities: read" on public.universities for select using (true);
