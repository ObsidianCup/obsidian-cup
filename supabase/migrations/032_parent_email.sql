-- =====================================================================
-- Obsidian Cup — 032: under 18, a tick and an email to the parent (24 Dec 2026)
-- Safe to re-run. Run after 031_team_list_shows_real_state.sql.
--
-- Until now nothing could set profiles.guardian_consent_at, so a player under
-- 18 could never send an ID and a team with one of them was never confirmed.
-- Kept simple on purpose (owner, 24 Dec 2026):
-- * With the ID, a player of 13 to 17 ticks "my parent or guardian agrees"
--   and gives the parent's email.
-- * The parent gets one short email: your child is taking part, write to us if
--   you do not agree. The time of the tick and of the email are kept.
-- * If a parent says no, an organiser presses one button and the player is out
--   until the organiser changes it back.
-- * Under 13 stays closed, as before.
-- =====================================================================

create table if not exists public.parent_notices (
  id bigint generated always as identity primary key,
  player_id uuid references public.profiles (id) on delete set null,   -- the record outlives the account (6 years, Privacy Notice)
  player_name text not null,
  parent_email text not null,
  ticked_at timestamptz not null default now(),
  emailed_at timestamptz,                   -- when the email really went out
  refused_at timestamptz,                   -- the parent said no
  refused_by uuid references auth.users (id) on delete set null
);
create index if not exists parent_notices_player on public.parent_notices (player_id);
alter table public.parent_notices enable row level security;
revoke all on public.parent_notices from public, anon, authenticated;
grant select on public.parent_notices to authenticated;
drop policy if exists "parent_notices: own or admin" on public.parent_notices;
create policy "parent_notices: own or admin" on public.parent_notices for select to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()));

-- The player ticks the box and gives the parent's email. The same email again changes
-- nothing; a corrected one sends a new notice, three at most, so this cannot be used to spam.
create or replace function public.parent_agrees(p_email text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  pr public.profiles; em text := lower(trim(coalesce(p_email, ''))); nid bigint; shown text;
begin
  select * into pr from public.profiles where id = auth.uid() for update;
  if pr.id is null then raise exception 'not_logged_in'; end if;
  if pr.date_of_birth is null or public.age_on(pr.date_of_birth) not between 13 and 17 then
    raise exception 'parent_not_needed';
  end if;
  if exists (select 1 from public.parent_notices n where n.player_id = pr.id and n.refused_at is not null) then
    raise exception 'parent_refused';
  end if;
  if length(em) > 254 or em !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then raise exception 'parent_email_invalid'; end if;
  if em = lower(coalesce(pr.email, '')) then raise exception 'parent_email_own'; end if;
  if not exists (select 1 from public.parent_notices n where n.player_id = pr.id and n.parent_email = em) then
    if (select count(*) from public.parent_notices n where n.player_id = pr.id) >= 3 then raise exception 'parent_email_limit'; end if;
    insert into public.parent_notices (player_id, player_name, parent_email)
    values (pr.id, coalesce(pr.legal_name, ''), em) returning id into nid;
    -- The name goes to someone else's inbox: no digits, links or symbols in it.
    shown := left(trim(regexp_replace(coalesce(pr.legal_name, ''), '[0-9:/\\@<>&"_%#?=]|\.(?=\S)', '', 'g')), 60);
    insert into public.email_queue (to_email, template, lang, data)
    values (em, 'parent_notice', coalesce(pr.language, 'en'), jsonb_build_object('name', shown, 'notice', nid));
  end if;
  update public.profiles set guardian_consent_at = now() where id = pr.id and guardian_consent_at is null;
end;
$$;
revoke all on function public.parent_agrees(text) from public, anon;
grant execute on function public.parent_agrees(text) to authenticated;

-- A parent wrote back. No: the player is not cleared to play, and an ID waiting for a check goes.
-- Yes: cleared again.
create or replace function public.admin_parent_answer(p_player uuid, p_agrees boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if not exists (select 1 from public.parent_notices where player_id = p_player) then raise exception 'not_found'; end if;
  if p_agrees then
    update public.parent_notices set refused_at = null, refused_by = null where player_id = p_player;
    update public.profiles set guardian_consent_at = now() where id = p_player and guardian_consent_at is null;
  else
    update public.parent_notices set refused_at = now(), refused_by = auth.uid() where player_id = p_player;
    delete from public.id_submissions where player_id = p_player;
    update public.profiles set guardian_consent_at = null where id = p_player;
  end if;
end;
$$;
revoke all on function public.admin_parent_answer(uuid, boolean) from public, anon;
grant execute on function public.admin_parent_answer(uuid, boolean) to authenticated;

-- The tick is for 13 to 17. A date of birth changed to under 13 takes it away again.
-- (Named to run before profiles_guard, which refuses extra details under 13.)
create or replace function public.profiles_age_consent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.date_of_birth is distinct from old.date_of_birth and public.age_on(new.date_of_birth) < 13 then
    new.guardian_consent_at := null;
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_age_consent() from public, anon, authenticated;
drop trigger if exists profiles_age_consent on public.profiles;
create trigger profiles_age_consent before update on public.profiles
  for each row execute function public.profiles_age_consent();

-- The email job reports a sent email in email_queue; keep that time with the notice.
create or replace function public.parent_notice_sent()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.parent_notices set emailed_at = new.sent_at where id = (new.data ->> 'notice')::bigint;
  return null;
end;
$$;
revoke all on function public.parent_notice_sent() from public, anon, authenticated;
drop trigger if exists parent_notice_sent on public.email_queue;
create trigger parent_notice_sent after update of sent_at on public.email_queue
  for each row when (new.template = 'parent_notice' and new.sent_at is not null)
  execute function public.parent_notice_sent();

-- Same as 016, plus the parent email: the only one that goes to an address without an account,
-- and only when it matches a notice the player really made.
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice'];
begin
  select count(*) into sent_today from public.email_queue
   where sent_at > now() - interval '24 hours';
  room := greatest(0, least(p_limit, p_daily_cap - sent_today));

  update public.email_queue e
     set attempts = 5, last_error = case
           when not (e.template = any (known)) then 'skipped: unknown template'
           when e.created_at < now() - interval '7 days' then 'skipped: older than 7 days'
           else 'skipped: not a confirmed player account' end
   where e.sent_at is null and e.attempts < 5
     and (not (e.template = any (known))
          or e.created_at < now() - interval '7 days'
          or (e.template = 'parent_notice' and not exists (
                select 1 from public.parent_notices n
                 where n.id = (e.data ->> 'notice')::bigint and n.parent_email = e.to_email))
          or (e.template not in ('account_deleted', 'parent_notice') and not exists (
                select 1 from auth.users u
                 where lower(u.email) = lower(e.to_email) and u.email_confirmed_at is not null)));

  return query
  update public.email_queue q
     set claimed_at = now(), attempts = q.attempts + 1
   where q.id in (
     select e.id from public.email_queue e
      where e.sent_at is null and e.attempts < 5
        and (e.claimed_at is null or e.claimed_at < now() - interval '10 minutes')
      order by e.created_at
      limit room
      for update skip locked)
  returning q.*;
end;
$$;
revoke all on function public.email_claim(int, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.email_claim(int, int) to service_role';
  end if;
end $$;

-- Same as 019, plus: a checked player under 18 without a parent's yes is not ready.
create or replace function public.final_list_problem(p_player uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; why text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return 'not_found'; end if;
  if pr.verified_at is null then return 'id_not_checked'; end if;
  if pr.guardian_consent_at is null and public.age_on(pr.date_of_birth, (
       select coalesce(c.age_on, e.starts_on, current_date) from public.event_categories c
         join public.events e on e.id = c.event_id where c.id = p_category)) < 18 then return 'guardian_required'; end if;
  if not pr.photo_ok then return 'photo_not_approved'; end if;
  why := public.eligibility(p_player, p_category);
  return why;
end;
$$;
revoke all on function public.final_list_problem(uuid, uuid) from public, anon, authenticated;

-- An ID that shows an age under 18, on an account that said 18 or more: the player corrects the
-- date of birth and sends the ID again, with the parent's tick and email.
create or replace function public.profiles_check_needs_parent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.verified_at is not null and old.verified_at is null
     and public.age_on(new.date_of_birth) < 18 and new.guardian_consent_at is null then
    raise exception 'parent_first' using hint = 'This player is under 18 and has no parent''s yes yet.';
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_check_needs_parent() from public, anon, authenticated;
drop trigger if exists profiles_check_needs_parent on public.profiles;
create trigger profiles_check_needs_parent before update of verified_at on public.profiles
  for each row execute function public.profiles_check_needs_parent();
