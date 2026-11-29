-- 018: emails go out within a minute (owner, 29 Nov 2026)
--
-- GitHub only runs the scheduled email job every few hours. Now the database
-- asks GitHub to run it straight away:
--   * when an email is added to the queue,
--   * when a player confirms their email address (their welcome email can go),
--   * and every 10 minutes as a backup, if something is still waiting.
-- It needs a GitHub key (fine-grained, this repository only, "Actions: read and
-- write") saved in Supabase Vault under the name github_email_job_token, and
-- the pg_net extension. Without them it quietly does nothing, so emails still go
-- out with the slow schedule. It never blocks a sign-up or an email: any problem
-- is only a warning in the database log. Safe to run more than once.

do $$
begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise notice 'pg_net not switched on (%). Database -> Extensions -> pg_net -> enable, then run this file again.', sqlerrm;
end $$;

create table if not exists public.email_kicks (
  id int primary key default 1 check (id = 1),
  last_at timestamptz
);
alter table public.email_kicks enable row level security;
revoke all on public.email_kicks from public, anon, authenticated;

create or replace function public.kick_email_job(p_force boolean default false)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare tok text; last timestamptz;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regproc('net.http_post') is null then
    return false;
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
     into tok using 'github_email_job_token';
  if tok is null or tok = '' then return false; end if;
  select k.last_at into last from public.email_kicks k where k.id = 1;
  if not p_force and last is not null and last > now() - interval '60 seconds' then
    return false;                                  -- one start a minute is plenty
  end if;
  insert into public.email_kicks (id, last_at) values (1, now())
  on conflict (id) do update set last_at = excluded.last_at;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)' using
    'https://api.github.com/repos/ObsidianCup/obsidian-cup/actions/workflows/send-emails.yml/dispatches',
    jsonb_build_object('ref', 'main'),
    jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                       'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'obsidian-cup-email-kick',
                       'Content-Type', 'application/json');
  return true;
exception when others then
  raise warning 'email job not started: %', sqlerrm;
  return false;
end;
$$;
revoke all on function public.kick_email_job(boolean) from public, anon, authenticated;

-- every 10 minutes: start the job if an email is waiting that has not had a
-- start yet, or (for emails that wait on purpose, e.g. an unconfirmed account)
-- at most every 3 hours
create or replace function public.email_kick_check()
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare last timestamptz;
begin
  select k.last_at into last from public.email_kicks k where k.id = 1;
  if exists (select 1 from public.email_queue q
              where q.sent_at is null and q.attempts < 5 and q.created_at > now() - interval '7 days'
                and (last is null or q.created_at > last or last < now() - interval '3 hours')) then
    return public.kick_email_job(false);
  end if;
  return false;
end;
$$;
revoke all on function public.email_kick_check() from public, anon, authenticated;

create or replace function public.email_queue_kick()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.kick_email_job(false);
  return null;
end;
$$;
drop trigger if exists email_queue_kick on public.email_queue;
create trigger email_queue_kick after insert on public.email_queue
  for each statement execute function public.email_queue_kick();

create or replace function public.auth_confirmed_kick()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.kick_email_job(true);
  return null;
end;
$$;
drop trigger if exists auth_confirmed_kick on auth.users;
create trigger auth_confirmed_kick after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.auth_confirmed_kick();

-- the 10-minute backup (needs pg_cron, already on for the nightly clean-up)
do $$
begin
  execute $cron$select cron.schedule('oc-email-kick', '*/10 * * * *', 'select public.email_kick_check()')$cron$;
  raise notice 'Email backup check scheduled every 10 minutes.';
exception when others then
  raise notice 'Email backup check not scheduled: %', sqlerrm;
end $$;
