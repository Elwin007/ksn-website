-- KSN Events: owner login requests (email Allow / Deny). Run once in Supabase → SQL Editor.
-- Only the owner-login Edge Function (service role) reads or writes this table.
create table if not exists public.owner_logins (
  id          uuid primary key default gen_random_uuid(),
  status      text not null check (status in ('pending', 'allowed', 'denied', 'expired', 'used', 'wrong')),
  token_hash  text,             -- SHA-256 of the secret in the Allow / Deny links
  poll_hash   text,             -- SHA-256 of the secret the waiting sign-in page uses
  device      text,
  ip          text,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz,
  decided_at  timestamptz
);
create index if not exists owner_logins_created_idx on public.owner_logins (created_at desc);

-- no policies = nobody can read or change it from the website; the function uses the service role
alter table public.owner_logins enable row level security;
revoke all on public.owner_logins from anon, authenticated;
-- newer Supabase projects don't grant table rights automatically: let the function (service role) use it
grant select, insert, update, delete on public.owner_logins to service_role;
