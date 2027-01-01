-- =====================================================================
-- Obsidian Cup — 047: a locked copy of the database every night
-- Safe to re-run (the password stays the same). Run after 046.
--
-- Nur, 1 Jan 2027: yes to a nightly backup. The free Supabase plan keeps none.
-- * The copy is locked (OpenPGP, AES-256) here in the database, before it leaves it. The nightly
--   job on GitHub (scripts/email/backup.mjs) only ever holds the locked file, and sends it to the
--   organisers' own Gmail. The repository and its logs are public: nothing is stored there.
-- * The password is made here and kept in Supabase Vault. The last line of this file shows it ONCE
--   MORE each time it is run: write it down outside Supabase. Without it no copy can be opened.
-- * In the copy: every table in "public", new ones too, and who has an account (no passwords).
--   Not in it: photos, and the short-lived tables in the skip list.
-- Getting everything back: supabase/restore/README.md
-- =====================================================================

do $$ begin
  create extension if not exists pgcrypto with schema extensions;
exception when others then raise notice 'pgcrypto not switched on: %', sqlerrm;
end $$;

create table if not exists public.backup_state (
  id int primary key default 1 check (id = 1),
  last_at timestamptz not null default now(),   -- the day this file was run counts as the first
  bytes int
);
alter table public.backup_state enable row level security;   -- no policy: only the functions below
revoke all on public.backup_state from public, anon, authenticated;
insert into public.backup_state (id) values (1) on conflict do nothing;

-- the password: 24 characters, made once
do $$ declare n int; begin
  if to_regclass('vault.decrypted_secrets') is null then raise notice 'No Vault here: no password made.'; return; end if;
  execute 'select count(*) from vault.decrypted_secrets where name = ''backup_password''' into n;
  if n = 0 then
    execute 'select vault.create_secret($1, ''backup_password'')' using (
      select string_agg(substr('abcdefghijkmnpqrstuvwxyz23456789', get_byte(b, i) % 32 + 1, 1) || case when i in (5, 11, 17) then '-' else '' end, '' order by i)
        from (select extensions.gen_random_bytes(24) as b) r, generate_series(0, 23) i);
  end if;
end $$;

create or replace function public.backup_locked()
returns text language plpgsql volatile security definer set search_path = '' set statement_timeout = '120s' as $$
declare
  skip constant text[] := array['email_queue', 'email_kicks', 'login_code_attempts', 'match_phones', 'match_codes', 'backup_state'];
  pw text; r record; one jsonb; tables jsonb := '{}'; users jsonb; ids jsonb := '[]';
begin
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''backup_password'' limit 1' into pw;
  if coalesce(length(pw), 0) < 20 then raise exception 'no_backup_password'; end if;
  for r in select c.relname as t from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
             and not c.relname = any (skip) order by 1 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', r.t) into one;
    tables := tables || jsonb_build_object(r.t, one);
  end loop;
  -- who has an account; passwords and two-step codes are left out on purpose
  select coalesce(jsonb_agg(to_jsonb(u) - array['encrypted_password', 'confirmation_token', 'recovery_token', 'email_change_token_new',
           'email_change_token_current', 'phone_change_token', 'reauthentication_token']), '[]') into users from auth.users u;
  if to_regclass('auth.identities') is not null then
    execute 'select coalesce(jsonb_agg(to_jsonb(i)), ''[]'') from auth.identities i' into ids;
  end if;
  return extensions.armor(extensions.pgp_sym_encrypt(
    jsonb_build_object('made_at', now(), 'tables', tables, 'users', users, 'identities', ids)::text, pw, 'cipher-algo=aes256, compress-algo=1'));
end;
$$;

-- the job says that the copy has arrived in the mailbox
create or replace function public.backup_done(p_bytes int)
returns void language sql volatile security definer set search_path = '' as $$
  update public.backup_state set last_at = now(), bytes = p_bytes where id = 1;
$$;
-- for the daily site check: how many hours old is the newest copy?
create or replace function public.backup_age()
returns int language sql stable security definer set search_path = '' as $$
  select floor(extract(epoch from now() - last_at) / 3600)::int from public.backup_state where id = 1;
$$;
revoke all on function public.backup_locked() from public, anon, authenticated;
revoke all on function public.backup_done(int) from public, anon, authenticated;
revoke all on function public.backup_age() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.backup_locked() to service_role;
    grant execute on function public.backup_done(int) to service_role;
    grant execute on function public.backup_age() to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';

-- Shows the password. Write it down; do not send a picture of it to anyone.
create or replace function pg_temp.oc_backup_password() returns text language plpgsql as $$
declare x text; begin
  if to_regclass('vault.decrypted_secrets') is null then return 'no Vault here'; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''backup_password'' limit 1' into x;
  return x;
end $$;
select pg_temp.oc_backup_password() as "Backup password: write it down, never share it";
