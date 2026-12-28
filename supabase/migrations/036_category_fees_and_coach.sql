-- =====================================================================
-- Obsidian Cup — 036: a fee for each category, and a coach for a team
-- Safe to re-run. Run after 035_registration_last_gaps.sql.
--
-- Owner, 28 Dec 2026: the entry fee differs by category. A category can have its
-- own fee; without one, the tournament's fee (and its early price) counts. The
-- late charge for each day comes on top, as before.
-- A team can also name a coach: optional, only a name (no account, no ID), not a
-- player, not counted in the squad. Seen by the team and the organisers; erased when
-- the tournament is marked as finished.
-- =====================================================================

alter table public.event_categories add column if not exists fee_bdt int check (fee_bdt between 1 and 1000000);

create or replace function public.team_price(p_team uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(c.fee_bdt, public.event_price(t.event_id, case when t.recheck_until > now() then t.recheck_from else now() end))
         + coalesce(public.team_late_charge(t.id), 0)
    from public.teams t join public.event_categories c on c.id = t.category_id where t.id = p_team;
$$;
revoke all on function public.team_price(uuid) from public, anon, authenticated;

create or replace function public.open_categories()
returns table (category_id uuid, event_id uuid, event_name text, sport text, starts_on date, ends_on date, venue text,
               category text, gender text, min_age int, max_age int, levels text[], min_players int, max_players int,
               price int, payment_number text, team_slots int, places_left int, registration_closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, e.id, e.name, e.sport, e.starts_on, e.ends_on, e.venue, c.name, c.gender, c.min_age, c.max_age,
         public.category_levels(c), c.min_players, c.max_players,
         coalesce(c.fee_bdt, public.event_price(e.id, now())) + public.late_charge(e.pay_by, e.late_fee_per_day, e.late_days, now()), e.payment_number,
         c.team_slots, case when c.team_slots is null then null else greatest(c.team_slots - public.category_teams_holding(c.id), 0) end,
         e.registration_closes_at
    from public.events e join public.event_categories c on c.event_id = e.id
   where public.team_start_open(e.id)
   order by e.starts_on, c.name;
$$;
revoke all on function public.open_categories() from public, anon;
grant execute on function public.open_categories() to authenticated;

-- ---------- coach ----------
alter table public.teams add column if not exists coach_name text check (char_length(coach_name) between 2 and 60);

create or replace function public.captain_set_coach(p_team uuid, p_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; nm text := nullif(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if not public.team_squad_open(p_team) and not public.is_admin() then raise exception 'team_locked'; end if;
  if char_length(nm) not between 2 and 60 then raise exception 'coach_name'; end if;
  update public.teams set coach_name = nm where id = p_team;
end;
$$;
revoke all on function public.captain_set_coach(uuid, text) from public, anon;
grant execute on function public.captain_set_coach(uuid, text) to authenticated;

create or replace function public.events_done_erase_coaches()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.teams set coach_name = null where event_id = new.id and coach_name is not null;
  return null;
end;
$$;
revoke all on function public.events_done_erase_coaches() from public, anon, authenticated;
drop trigger if exists events_done_erase_coaches on public.events;
create trigger events_done_erase_coaches after update of status on public.events
  for each row when (new.status = 'done') execute function public.events_done_erase_coaches();

-- ---------- found by trying many teams at the same moment (28 Dec 2026) ----------
-- Joining while the captain withdraws, or the place is released: the player was left
-- tied to a team that no longer exists. The team is now held still while someone joins.
create or replace function public.request_join(p_join_code text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; why text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into tm from public.teams where join_code = upper(trim(coalesce(p_join_code, ''))) for share;
  if tm.id is null or tm.status = 'withdrawn' then raise exception 'join_code_invalid'; end if;
  if tm.status = 'confirmed' then
    if not public.team_squad_open(tm.id) then raise exception 'team_locked'; end if;
  elsif not public.registration_open(tm.event_id) then raise exception 'registration_closed'; end if;
  why := public.eligibility(auth.uid(), tm.category_id);
  if why is not null then raise exception 'not_eligible_%', why; end if;
  insert into public.team_members (team_id, player_id, event_id) values (tm.id, auth.uid(), tm.event_id)
  on conflict (team_id, player_id) do update set status = 'requested', requested_at = now(), decided_at = null
    where team_members.status in ('declined', 'left', 'removed');
  return tm.id;
exception when unique_violation then
  raise exception 'already_in_team';
end;
$$;
revoke all on function public.request_join(text) from public, anon;
grant execute on function public.request_join(text) to authenticated;

-- Two teams for the last place of a category with a limit: one gets it, the other waits.
-- The same captain pressing twice is told "already in a team", not "name taken".
create or replace function public.start_team(p_category uuid, p_team_name text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare cat public.event_categories; t uuid; why text; jc text; is_full boolean; broken text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into cat from public.event_categories where id = p_category;
  if cat.id is null then raise exception 'not_found'; end if;
  if cat.team_slots is not null then
    perform pg_advisory_xact_lock(hashtextextended(cat.id::text, 36));
  end if;
  if not public.team_start_open(cat.event_id) then raise exception 'registration_closed'; end if;
  if char_length(trim(coalesce(p_team_name, ''))) not between 2 and 40 then raise exception 'team_name_required'; end if;
  why := public.eligibility(auth.uid(), cat.id);
  if why is not null then raise exception 'not_eligible_%', why; end if;
  if exists (select 1 from public.team_members where category_id = cat.id and player_id = auth.uid() and status in ('requested', 'approved')) then
    raise exception 'already_in_team';
  end if;
  is_full := cat.team_slots is not null and public.category_teams_holding(cat.id) >= cat.team_slots;
  loop
    jc := 'T-' || public.random_code(6);
    exit when not exists (select 1 from public.teams where join_code = jc);
  end loop;
  insert into public.teams (category_id, event_id, name, captain_id, join_code, status)
  values (cat.id, cat.event_id, trim(p_team_name), auth.uid(), jc, case when is_full then 'waitlist' else 'forming' end)
  returning id into t;
  insert into public.team_members (team_id, player_id, event_id, status, decided_at)
  values (t, auth.uid(), cat.event_id, 'approved', now());
  return t;
exception when unique_violation then
  get stacked diagnostics broken = constraint_name;
  if broken = 'one_team_per_category' or exists (
       select 1 from public.team_members where category_id = p_category and player_id = auth.uid() and status in ('requested', 'approved')) then
    raise exception 'already_in_team';
  end if;
  raise exception 'team_name_taken';
end;
$$;
revoke all on function public.start_team(uuid, text) from public, anon;
grant execute on function public.start_team(uuid, text) to authenticated;

-- A payment sent in the same second as the release: the payment wins.
create or replace function public.release_unpaid_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0; nxt public.teams; cat public.event_categories;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'not_admin'; end if;
  -- the button and the timer never run at the same time (no double reminders)
  if not pg_try_advisory_xact_lock(3600036) then return 0; end if;
  -- one reminder for each deadline, in the last 24 hours before it
  for r in select t.id, public.team_deadline(t.id) as due from public.teams t
            where t.status = 'forming' and t.paid_at is null
              and public.team_deadline(t.id) between now() and now() + interval '24 hours'
              and t.reminded_for is distinct from public.team_deadline(t.id)
              and not exists (select 1 from public.team_payments p where p.team_id = t.id and p.status = 'waiting') loop
    update public.teams set reminded_for = r.due where id = r.id;
    perform public.queue_team_email(r.id, 'team_pay_reminder');
  end loop;
  for r in select t.id from public.teams t
            where t.status in ('forming', 'submitted') and t.paid_at is null and public.team_pay_until(t.id) < now() loop
    -- hold the team, then look again: a payment may just have come in
    perform 1 from public.teams where id = r.id for update;
    if exists (select 1 from public.teams t where t.id = r.id and t.status in ('forming', 'submitted') and t.paid_at is null
                and public.team_pay_until(t.id) < now()
                and not exists (select 1 from public.team_payments p where p.team_id = t.id and p.status = 'waiting')) then
      update public.teams set status = 'withdrawn', released_at = now() where id = r.id;
      n := n + 1;
    end if;
  end loop;
  -- only when a category has a limit: free places go to the waitlist, oldest first, with at least 24 hours to pay
  for cat in select c.* from public.event_categories c
              where exists (select 1 from public.teams w where w.category_id = c.id and w.status = 'waitlist') loop
    perform pg_advisory_xact_lock(hashtextextended(cat.id::text, 36));
    while cat.team_slots is null or public.category_teams_holding(cat.id) < cat.team_slots loop
      select * into nxt from public.teams where category_id = cat.id and status = 'waitlist' order by created_at limit 1 for update;
      exit when nxt.id is null;
      update public.teams t set status = 'forming',
             slot_held_until = case when e.pay_by > now() + interval '24 hours' then null else now() + interval '24 hours' end
        from public.events e where e.id = t.event_id and t.id = nxt.id;
      nxt := null;
    end loop;
  end loop;
  return n;
end;
$$;
revoke all on function public.release_unpaid_teams() from public, anon;
grant execute on function public.release_unpaid_teams() to authenticated;

-- A team withdrawn in the same moment is not confirmed.
create or replace function public.confirm_ready_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'not_admin'; end if;
  for r in select id from public.teams where status in ('forming', 'submitted') and paid_at is not null loop
    if public.team_ready_problem(r.id) is null then
      update public.teams set status = 'confirmed' where id = r.id and status in ('forming', 'submitted');
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.confirm_ready_teams() from public, anon;
grant execute on function public.confirm_ready_teams() to authenticated;

-- ---------- opening day: Gmail sends about 500 emails a day ----------
-- Sign-up confirmations go through the same Gmail and were not counted. Now they
-- are, emails about teams, payments and parents go first, and welcome emails wait
-- for the next day once 300 have gone out, so nobody is stuck without a sign-up email.
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice'];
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
