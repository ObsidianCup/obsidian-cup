-- =====================================================================
-- Obsidian Cup — 039: the steps that still needed a person to remember them
-- Safe to re-run. Run after 038_id_already_seen.sql.
--
-- Owner, 28 Dec 2026: "think through every step and see if we can add automation".
-- Every hour between 9 in the morning and 9 in the evening (Dhaka), each email once:
-- * Captain and vice captain: players have been waiting a day to be accepted (at most
--   every 3 days); a paid team is not complete 12 and 7 days before the tournament (the
--   lists lock 5 days before); the dates or the venue changed; match day is near; thank
--   you after the tournament.
-- * Organisers: one email in the morning when something waits for them (never names, only
--   how many), and one in the evening when a payment waits.
-- And straight away:
-- * A player whose ID was turned down, or who is asked for a new photo, gets an email.
-- Nothing here accepts a player, marks a payment or gives up a place.
-- =====================================================================

-- what was already sent, so that nothing goes out twice
create table if not exists public.auto_notices (
  kind text not null,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (kind, key)
);
alter table public.auto_notices enable row level security;   -- no policy: only the functions below
revoke all on public.auto_notices from public, anon, authenticated;

create or replace function public.notice_once(p_kind text, p_key text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.auto_notices (kind, key) values (p_kind, p_key) on conflict do nothing;
  return found;
end;
$$;
revoke all on function public.notice_once(text, text) from public, anon, authenticated;

-- to the captain and the vice captain, with a number (how many players)
create or replace function public.queue_team_note(p_team uuid, p_template text, p_n int default null)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, p_template, coalesce(p.language, 'en'),
         jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', t.name, 'category', c.name, 'event', e.id, 'event_name', e.name,
                            'n', p_n, 'min', c.min_players, 'lock', to_char(e.starts_on - 5, 'YYYY-MM-DD'))
    from public.teams t
    join public.event_categories c on c.id = t.category_id
    join public.events e on e.id = t.event_id
    join public.profiles p on p.id = t.captain_id
      or (p.id = t.vice_id and exists (select 1 from public.team_members m where m.team_id = t.id and m.player_id = p.id and m.status = 'approved'))
   where t.id = p_team and p.email is not null;
$$;
revoke all on function public.queue_team_note(uuid, text, int) from public, anon, authenticated;

-- ---------- the dates or the venue changed ----------
-- An hour without another change, so that correcting a typing mistake sends nothing twice.
alter table public.events add column if not exists details_changed_at timestamptz;
alter table public.events add column if not exists details_told text;
create or replace function public.event_details(p public.events)
returns text language sql immutable set search_path = '' as $$
  select concat_ws('|', coalesce(p.starts_on::text, ''), coalesce(p.ends_on::text, ''), coalesce(trim(p.venue), ''));
$$;
revoke all on function public.event_details(public.events) from public, anon, authenticated;
create or replace function public.events_details_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.event_details(new) is distinct from public.event_details(old) then
    if old.details_changed_at is null then new.details_told := public.event_details(old); end if;   -- what the teams know
    new.details_changed_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.events_details_changed() from public, anon, authenticated;
drop trigger if exists events_details_changed on public.events;
create trigger events_details_changed before update of starts_on, ends_on, venue on public.events
  for each row execute function public.events_details_changed();

-- ---------- every hour ----------
create or replace function public.team_reminders(p_hour int default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  r record; n int := 0; today date := (now() at time zone 'Asia/Dhaka')::date;
  h int := coalesce(p_hour, extract(hour from now() at time zone 'Asia/Dhaka')::int);
  w jsonb;
begin
  if h not between 9 and 20 then return 0; end if;
  if not pg_try_advisory_xact_lock(3900039) then return 0; end if;

  -- players waiting for the captain
  for r in select t.id, count(*)::int as waiting
             from public.teams t join public.events e on e.id = t.event_id
             join public.team_members m on m.team_id = t.id and m.status = 'requested'
            where public.team_squad_open(t.id) and e.status in ('open', 'closed') and (e.starts_on is null or e.starts_on > today)
              and not exists (select 1 from public.auto_notices a where a.kind = 'team_requests' and a.key like t.id::text || ':%' and a.sent_at > now() - interval '3 days')
            group by t.id having min(m.requested_at) < now() - interval '24 hours' loop
    if public.notice_once('team_requests', r.id::text || ':' || today) then perform public.queue_team_note(r.id, 'team_requests', r.waiting); n := n + 1; end if;
  end loop;

  -- paid, but not complete, while the squad can still change
  for r in select t.id, e.starts_on, case when e.starts_on - today > 7 then 'first' else 'last' end as part,
                  (select count(*)::int from public.team_members m where m.team_id = t.id and m.status = 'approved' and public.final_list_problem(m.player_id, t.category_id) is not null) as missing
             from public.teams t join public.events e on e.id = t.event_id
            where t.status in ('forming', 'submitted') and t.paid_at is not null and t.paid_at < now() - interval '1 day'
              and e.status in ('open', 'closed') and e.starts_on - today between 6 and 12 and public.team_ready_problem(t.id) is not null loop
    if public.notice_once('team_not_ready', concat_ws(':', r.id, r.starts_on, r.part)) then perform public.queue_team_note(r.id, 'team_not_ready', r.missing); n := n + 1; end if;
  end loop;

  -- new dates or a new venue
  for r in select e.id, public.event_details(e) as now_is, e.details_told from public.events e
            where e.details_changed_at < now() - interval '1 hour' and e.status in ('open', 'closed') for update loop
    if r.now_is is distinct from r.details_told then
      perform public.queue_team_note(t.id, 'team_details') from public.teams t
        where t.event_id = r.id and t.status in ('forming', 'submitted', 'confirmed', 'waitlist') and t.created_at < (select details_changed_at from public.events where id = r.id);
      n := n + 1;
    end if;
    update public.events set details_told = r.now_is, details_changed_at = null where id = r.id;
  end loop;

  -- match day is tomorrow or the day after; the venue must be known
  for r in select t.id, e.starts_on from public.teams t join public.events e on e.id = t.event_id
            where t.status = 'confirmed' and e.status in ('open', 'closed') and e.starts_on - today between 1 and 2 and nullif(trim(e.venue), '') is not null loop
    if public.notice_once('team_match_day', r.id::text || ':' || r.starts_on) then perform public.queue_team_note(r.id, 'team_match_day'); n := n + 1; end if;
  end loop;

  -- the day after it ended
  for r in select t.id from public.teams t join public.events e on e.id = t.event_id
            where t.status = 'confirmed' and e.status <> 'draft' and today - coalesce(e.ends_on, e.starts_on) between 1 and 3 loop
    if public.notice_once('team_thanks', r.id::text) then perform public.queue_team_note(r.id, 'team_thanks'); n := n + 1; end if;
  end loop;

  -- what waits for the organisers: only numbers
  select jsonb_build_object(
    'payments', (select count(*) from public.team_payments where status = 'waiting'),
    'ids', (select count(*) from public.id_submissions),
    'photos', (select count(*) from public.profiles p where not p.photo_ok and p.avatar_version > 0 and not exists (select 1 from public.id_submissions s where s.player_id = p.id)),
    'claims', (select count(*) from public.player_history where status = 'waiting') + (select count(*) from public.player_awards where status = 'waiting'),
    'finish', (select count(*) from public.events where status in ('open', 'closed') and coalesce(ends_on, starts_on) < today - 2)) into w;
  if exists (select 1 from jsonb_each_text(w) x where x.value::int > 0) and (h < 18 or (w ->> 'payments')::int > 0)
     and public.notice_once('organiser_waiting', today || case when h < 18 then ':am' else ':pm' end) then
    insert into public.email_queue (to_email, template, lang, data) select a.email, 'organiser_waiting', 'en', w from public.admins a;
    n := n + 1;
  end if;

  delete from public.auto_notices where sent_at < now() - interval '1 year';
  return n;
end;
$$;
revoke all on function public.team_reminders(int) from public, anon, authenticated;

-- ---------- a player has to send something again ----------
create or replace function public.admin_reject_id(p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from public.id_submissions where player_id = p_player;
  if found then
    insert into public.email_queue (to_email, template, lang, data)
    select p.email, 'id_again', coalesce(p.language, 'en'), jsonb_build_object('name', coalesce(p.display_name, p.legal_name))
      from public.profiles p where p.id = p_player and p.email is not null;
  end if;
end;
$$;
revoke all on function public.admin_reject_id(uuid) from public, anon;
grant execute on function public.admin_reject_id(uuid) to authenticated;

create or replace function public.admin_ask_new_photo(p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  -- pressed twice: one email
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, 'photo_again', coalesce(p.language, 'en'), jsonb_build_object('name', coalesce(p.display_name, p.legal_name))
    from public.profiles p where p.id = p_player and p.email is not null and p.avatar_version > 0;
  update public.profiles set avatar_version = 0, photo_ok = false, photo_redo_at = now() where id = p_player;
end;
$$;
revoke all on function public.admin_ask_new_photo(uuid) from public, anon;
grant execute on function public.admin_ask_new_photo(uuid) to authenticated;

-- ---------- the email job may send the new emails (rest as in 038) ----------
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice', 'id_seen',
                                  'id_again', 'photo_again', 'team_requests', 'team_not_ready', 'team_details', 'team_match_day', 'team_thanks', 'organiser_waiting'];
begin
  select (select count(*) from public.email_queue where sent_at > now() - interval '24 hours')
       + (select count(*) from auth.users where created_at > now() - interval '24 hours') into sent_today;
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
        and (e.template <> 'welcome' or sent_today < least(300, p_daily_cap))
      order by (e.template = 'welcome'), e.created_at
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

-- ---------- the timer (pg_cron, like 015) ----------
do $$
begin
  execute $cron$select cron.schedule('oc-team-reminders', '22 * * * *', 'select public.team_reminders()')$cron$;
  raise notice 'Hourly reminders scheduled.';
exception when others then
  raise notice 'Hourly reminders not scheduled: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
