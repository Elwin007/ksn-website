-- =====================================================================
--  KSN Events — database structure for Supabase (PostgreSQL)
--  Run this whole file once in: Supabase dashboard → SQL Editor → New query → Run
--  It is safe to run again: it only creates what is missing.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PROFILES — one row per organizer / owner account (linked to Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '',
  brand       text not null default '',          -- organizer / brand name shown on events
  handle      text unique,                        -- @username
  email       text,
  phone       text,
  bio         text not null default '',
  avatar_url  text,
  cover_url   text,
  role        text not null default 'organizer' check (role in ('organizer', 'owner')),
  created_at  timestamptz not null default now()
);

-- Is the signed-in user the site owner? (used by the security rules below)
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
$$;

-- Create the profile automatically when someone signs up on the site.
-- The sign-up form sends: name, username, phone (email comes from Supabase Auth).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text := left(lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'brand', split_part(new.email, '@', 1)), '[^a-zA-Z0-9._]+', '', 'g')), 30);
  h text := case when length(base) >= 3 then base else null end;
begin
  if h is null or exists (select 1 from public.profiles where handle = h) then
    h := left(coalesce(h, 'organizer'), 25) || substr(replace(new.id::text, '-', ''), 1, 5);
  end if;
  insert into public.profiles (id, name, brand, handle, email, phone)
  values (new.id,
          trim(coalesce(new.raw_user_meta_data->>'name', '')),
          h,                                    -- the username is the name shown on events
          h, lower(trim(new.email)),
          nullif(trim(coalesce(new.raw_user_meta_data->>'phone', '')), ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 2. EVENTS
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id              text primary key,               -- url name, e.g. kigali-jazz-night
  organizer_id    uuid references public.profiles (id) on delete cascade,
  organizer_name  text not null default 'KSN Events',
  title           text not null,
  category        text not null,
  color           text not null default '#1A1A1A',
  date            date not null,
  start_time      text not null,                  -- "19:00"
  end_date        date,
  end_time        text not null,
  venue           text not null,
  address         text,
  description     text not null default '',
  age             text,
  poster_url      text,
  tiers           jsonb not null default '[]',    -- [{id, name, price, qty, type, desc, ends, note}]
  hidden          boolean not null default false, -- hidden from the public site by the owner
  created_at      timestamptz not null default now()
);
create index if not exists events_date_idx on public.events (date);
create index if not exists events_organizer_idx on public.events (organizer_id);

-- Only the owner may hide / show events
create or replace function public.guard_event_hidden()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.hidden is distinct from old.hidden and not public.is_owner() then
    raise exception 'Only the site owner can hide or show events';
  end if;
  return new;
end $$;
drop trigger if exists events_hidden_guard on public.events;
create trigger events_hidden_guard before update on public.events
  for each row execute function public.guard_event_hidden();

-- ---------------------------------------------------------------------
-- 2b. ORGANIZER DATA RULES — keep every organizer's info correct
-- ---------------------------------------------------------------------
-- tidy values before they are saved
create or replace function public.tidy_profile()
returns trigger language plpgsql as $$
begin
  new.name   := trim(new.name);
  new.handle := lower(trim(new.handle));
  new.brand  := new.handle;                       -- brand always equals the username
  new.email  := lower(trim(new.email));
  new.phone  := nullif(trim(new.phone), '');
  return new;
end $$;
drop trigger if exists profiles_tidy on public.profiles;
create trigger profiles_tidy before insert or update on public.profiles
  for each row execute function public.tidy_profile();

-- username format, Gmail-only email, and no two organizers sharing an email or phone
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_handle_format') then
    alter table public.profiles add constraint profiles_handle_format check (handle ~ '^[a-z0-9._]{3,30}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_email_gmail') then
    alter table public.profiles add constraint profiles_email_gmail check (email is null or email like '%@gmail.com') not valid;
  end if;
end $$;
create unique index if not exists profiles_email_unique on public.profiles (email) where email is not null;
create unique index if not exists profiles_phone_unique
  on public.profiles ((regexp_replace(regexp_replace(phone, '\D', '', 'g'), '^250', '0'))) where phone is not null;

-- when an organizer changes their username, their events show the new name
create or replace function public.sync_organizer_name()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.handle is distinct from old.handle then
    update public.events set organizer_name = new.handle where organizer_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists profiles_sync_name on public.profiles;
create trigger profiles_sync_name after update of handle on public.profiles
  for each row execute function public.sync_organizer_name();

-- a new or edited event always carries its owner's current username
create or replace function public.set_event_organizer_name()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.organizer_id is not null then
    select handle into new.organizer_name from public.profiles where id = new.organizer_id;
  end if;
  return new;
end $$;
drop trigger if exists events_organizer_name on public.events;
create trigger events_organizer_name before insert or update of organizer_id, organizer_name on public.events
  for each row execute function public.set_event_organizer_name();
-- ---------------------------------------------------------------------
-- 3. ORDERS — ticket purchases
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id           text primary key,                  -- e.g. KSN-M3X9A
  event_id     text references public.events (id) on delete cascade,   -- deleting an event deletes its sales
  event_title  text not null,
  buyer_name   text not null,
  buyer_phone  text,
  buyer_email  text,
  method       text not null check (method in ('mtn', 'airtel', 'card', 'free')),
  total        integer not null check (total >= 0),
  tickets      integer not null check (tickets > 0),
  items        jsonb not null default '[]',       -- [{tier, n, price}]
  created_at   timestamptz not null default now()
);
create index if not exists orders_event_idx on public.orders (event_id);
-- "delete everywhere": if this table was made by an older version of this file, switch the link to cascade too.
-- Deleting an account removes their profile → their events and payouts → those events' orders (all cascade).
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'orders_event_id_fkey' and confdeltype <> 'c') then
    alter table public.orders drop constraint orders_event_id_fkey;
    alter table public.orders add constraint orders_event_id_fkey
      foreign key (event_id) references public.events (id) on delete cascade;
  end if;
end $$;
create index if not exists orders_created_idx on public.orders (created_at desc);

-- ---------------------------------------------------------------------
-- 4. PAYOUTS — organizers' cash-out requests
-- ---------------------------------------------------------------------
create table if not exists public.payouts (
  id            bigint generated always as identity primary key,
  organizer_id  uuid not null references public.profiles (id) on delete cascade,
  kind          text not null default 'momo',
  amount        integer not null check (amount > 0),
  send_to       text not null,
  status        text not null default 'requested' check (status in ('requested', 'paid', 'rejected')),
  requested_at  timestamptz not null default now(),
  done_at       timestamptz
);

-- Organizer balance = sales on their events − cash-outs that are not rejected
create or replace function public.my_balance()
returns integer language sql stable security definer set search_path = public as $$
  select coalesce((select sum(o.total) from public.orders o join public.events e on e.id = o.event_id where e.organizer_id = auth.uid()), 0)
       - coalesce((select sum(p.amount) from public.payouts p where p.organizer_id = auth.uid() and p.status <> 'rejected'), 0);
$$;

-- Ask for a cash-out of the whole balance (the amount is checked on the server)
create or replace function public.request_payout(send_to text)
returns public.payouts language plpgsql security definer set search_path = public as $$
declare amt integer := public.my_balance(); row public.payouts;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if amt <= 0 then raise exception 'Nothing to cash out'; end if;
  insert into public.payouts (organizer_id, amount, send_to) values (auth.uid(), amt, send_to) returning * into row;
  return row;
end $$;

-- ---------------------------------------------------------------------
-- 5. SECURITY RULES (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.events   enable row level security;
alter table public.orders   enable row level security;
alter table public.payouts  enable row level security;

-- profiles: you see and edit your own; the owner sees all
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (id = auth.uid() or public.is_owner());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- nobody can make themselves owner from the website
revoke update on public.profiles from authenticated, anon;
grant update (name, brand, handle, email, phone, bio, avatar_url, cover_url) on public.profiles to authenticated;

-- events: everyone sees visible events; organizers manage their own; the owner manages all
drop policy if exists "events read" on public.events;
create policy "events read" on public.events for select
  using (hidden = false or organizer_id = auth.uid() or public.is_owner());
drop policy if exists "events insert own" on public.events;
create policy "events insert own" on public.events for insert to authenticated
  with check (organizer_id = auth.uid() or public.is_owner());
drop policy if exists "events update own or owner" on public.events;
create policy "events update own or owner" on public.events for update to authenticated
  using (organizer_id = auth.uid() or public.is_owner());
drop policy if exists "events delete own or owner" on public.events;
create policy "events delete own or owner" on public.events for delete to authenticated
  using (organizer_id = auth.uid() or public.is_owner());

-- orders: buyers create them at checkout; organizers see orders for their events; the owner sees all
-- NOTE: until a payment provider is connected, anyone can create an order. When MoMo / Airtel / card
-- payments are added, orders must be created by a server function after the payment is confirmed.
drop policy if exists "orders insert" on public.orders;
create policy "orders insert" on public.orders for insert to anon, authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and e.hidden = false));
drop policy if exists "orders read" on public.orders;
create policy "orders read" on public.orders for select to authenticated
  using (public.is_owner() or exists (select 1 from public.events e where e.id = event_id and e.organizer_id = auth.uid()));

-- payouts: organizers see their own (and create them only through request_payout); the owner sees and updates all
drop policy if exists "payouts read" on public.payouts;
create policy "payouts read" on public.payouts for select to authenticated using (organizer_id = auth.uid() or public.is_owner());
drop policy if exists "payouts owner update" on public.payouts;
create policy "payouts owner update" on public.payouts for update to authenticated using (public.is_owner());

-- ---------------------------------------------------------------------
-- 6. FILE STORAGE — event flyers, profile and cover photos (public to view)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('media', 'media', true)
  on conflict (id) do nothing;
drop policy if exists "media read" on storage.objects;
create policy "media read" on storage.objects for select using (bucket_id = 'media');
drop policy if exists "media upload own folder" on storage.objects;
create policy "media upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media update own folder" on storage.objects;
create policy "media update own folder" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media delete own folder" on storage.objects;
create policy "media delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
--  After you have signed up on the website with your own email, make
--  yourself the site owner by running (replace the email):
--
--    update public.profiles set role = 'owner' where email = 'YOUR-EMAIL-HERE';
-- =====================================================================
