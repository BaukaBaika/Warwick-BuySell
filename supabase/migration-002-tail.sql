
-- ── Which university does an email belong to? (exact domain or any subdomain) ──
create or replace function public.university_for_email(addr text)
returns text language sql stable security definer set search_path = public as $$
  select u.id
  from public.universities u, unnest(u.domains) d
  where lower(split_part(addr, '@', 2)) = d
     or lower(split_part(addr, '@', 2)) like '%.' || d
  order by length(d) desc
  limit 1;
$$;
grant execute on function public.university_for_email(text) to anon, authenticated;

-- ── Sign-up: any listed UK university email (replaces the Warwick-only rule) ──
create or replace function public.enforce_warwick_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or public.university_for_email(new.email) is null then
    raise exception 'UNI_ONLY: only UK university email addresses can sign up';
  end if;
  return new;
end $$;

-- ── Profiles get a university ──
alter table public.profiles add column if not exists university_id text references public.universities(id);
update public.profiles set university_id = public.university_for_email(email) where university_id is null;
grant select (university_id) on public.profiles to authenticated;

create or replace function public.profiles_set_university()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.university_id := public.university_for_email(new.email);
  if new.university_id is null then raise exception 'UNI_ONLY'; end if;
  return new;
end $$;
drop trigger if exists profiles_set_university on public.profiles;
create trigger profiles_set_university before insert on public.profiles
  for each row execute function public.profiles_set_university();

-- ── Listings get the seller's university; contact email must be a university address ──
alter table public.listings add column if not exists university_id text references public.universities(id);
alter table public.listings drop constraint if exists listings_contact_email_check;
update public.listings l set university_id = p.university_id
  from public.profiles p where p.id = l.seller_id and l.university_id is null;
create index if not exists listings_university on public.listings (university_id) where status = 'active';

create or replace function public.listings_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare becoming_active boolean;
begin
  if tg_op = 'INSERT' then
    becoming_active := new.status = 'active';
    new.created_at := now();
    select university_id into new.university_id from public.profiles where id = new.seller_id;
  else
    becoming_active := new.status = 'active' and old.status <> 'active';
    new.created_at    := old.created_at;
    new.seller_id     := old.seller_id;
    new.university_id := old.university_id;
  end if;

  if public.university_for_email(new.contact_email) is null then
    raise exception 'CONTACT_EMAIL: contact email must be a UK university address';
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

-- ── me(): include university ──
create or replace function public.me()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'first_name', p.first_name, 'last_name', p.last_name,
    'university_id', p.university_id, 'university_name', u.name,
    'banned', p.banned, 'is_admin', exists (select 1 from public.admins a where a.user_id = p.id))
  from public.profiles p left join public.universities u on u.id = p.university_id
  where p.id = auth.uid();
$$;

select (select count(*) from public.universities) as universities,
       (select count(*) from public.profiles where university_id is null) as profiles_without_uni;
