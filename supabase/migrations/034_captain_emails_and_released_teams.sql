-- =====================================================================
-- Obsidian Cup — 034: the payment rules for Season 5, and emails to captains
-- Safe to re-run. Run after 033_erase_old_id_numbers.sql.
--
-- Owner, 28 Dec 2026: first to pay, no limit on teams, one deadline for everyone,
-- another deadline for a team that asks, and 100 taka for each day a team pays late.
-- * A tournament has one payment deadline (events.pay_by). The 48 hours from 026
--   are no longer used. An organiser can give one team its own deadline, also
--   after its place was released: the team and its players then come back.
-- * After the deadline a team can still pay for events.late_days days, with
--   events.late_fee_per_day added for each day that has started. Then the place
--   is released. 0 days = the place goes at the deadline.
-- * A captain can choose a vice captain from the squad.
-- * Captain and vice captain get an email: one day before the deadline, when a
--   payment is not found, when the place is released, when a waitlist team is
--   offered a place, and when the team is confirmed.
-- * When a place was released, its players stayed tied to the old team and the team
--   name stayed taken. Both are free again now. The captain sees the released team
--   in the Team tab for 14 days.
-- * A payment is decided once: a second press on an old page changes nothing.
-- =====================================================================

-- ---------- deadline and late charge ----------
alter table public.events add column if not exists pay_by timestamptz;
alter table public.events add column if not exists late_fee_per_day int not null default 0 check (late_fee_per_day between 0 and 100000);
alter table public.events add column if not exists late_days int not null default 0 check (late_days between 0 and 60);
-- teams.slot_held_until (026) is now the team's own deadline; empty = the tournament's deadline
alter table public.teams add column if not exists vice_id uuid references public.profiles(id) on delete set null;
alter table public.teams add column if not exists reminded_for timestamptz;   -- the deadline the reminder was sent for

create or replace function public.team_deadline(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select coalesce(t.slot_held_until, e.pay_by) from public.teams t join public.events e on e.id = t.event_id where t.id = p_team;
$$;
revoke all on function public.team_deadline(uuid) from public, anon, authenticated;

-- the last moment a team can pay, with the late days
create or replace function public.team_pay_until(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select coalesce(t.slot_held_until, e.pay_by) + make_interval(days => e.late_days)
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team;
$$;
revoke all on function public.team_pay_until(uuid) from public, anon, authenticated;

-- a day counts as soon as it has started; never more days than the team can be late
create or replace function public.late_charge(p_deadline timestamptz, p_fee int, p_days int, p_at timestamptz)
returns int language sql immutable set search_path = '' as $$
  select case when p_deadline is null or p_at <= p_deadline then 0
         else p_fee * least(p_days, ceil(extract(epoch from p_at - p_deadline) / 86400)::int) end;
$$;
revoke all on function public.late_charge(timestamptz, int, int, timestamptz) from public, anon, authenticated;

create or replace function public.team_late_charge(p_team uuid)
returns int language sql stable security definer set search_path = '' as $$
  select public.late_charge(coalesce(t.slot_held_until, e.pay_by), e.late_fee_per_day, e.late_days, now())
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team and t.paid_at is null;
$$;
revoke all on function public.team_late_charge(uuid) from public, anon, authenticated;

-- new teams can start while a team can still pay
create or replace function public.team_start_open(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.registration_open(p_event) and exists (
    select 1 from public.events e where e.id = p_event
       and (e.pay_by is null or e.pay_by + make_interval(days => e.late_days) > now()));
$$;
revoke all on function public.team_start_open(uuid) from public, anon, authenticated;

-- ---------- emails to the captain and the vice captain ----------
drop function if exists public.queue_captain_email(uuid, text);   -- an earlier draft of this file
create or replace function public.queue_team_email(p_team uuid, p_template text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, p_template, coalesce(p.language, 'en'),
         jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', t.name, 'category', c.name,
                            'event', e.id, 'event_name', e.name, 'until', public.team_deadline(t.id), 'last', public.team_pay_until(t.id),
                            'late_fee', e.late_fee_per_day, 'late_days', e.late_days)
    from public.teams t
    join public.event_categories c on c.id = t.category_id
    join public.events e on e.id = t.event_id
    join public.profiles p on p.id = t.captain_id
      or (p.id = t.vice_id and exists (select 1 from public.team_members m where m.team_id = t.id and m.player_id = p.id and m.status = 'approved'))
   where t.id = p_team and p.email is not null;
$$;
revoke all on function public.queue_team_email(uuid, text) from public, anon, authenticated;

create or replace function public.teams_status_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'withdrawn' then
    if new.released_at is not null then perform public.queue_team_email(new.id, 'team_released'); end if;
    -- the players are free for another team in this category
    update public.team_members set status = case when status = 'approved' then 'left' else 'declined' end,
           decided_at = now(), jersey_number = null, special = false
     where team_id = new.id and status in ('requested', 'approved');
  elsif new.status = 'forming' and old.status = 'waitlist' then
    perform public.queue_team_email(new.id, 'team_place_offered');
  elsif new.status = 'confirmed' then
    perform public.queue_team_email(new.id, 'team_confirmed');
  end if;
  return null;
end;
$$;
revoke all on function public.teams_status_changed() from public, anon, authenticated;
drop trigger if exists teams_status_changed on public.teams;
create trigger teams_status_changed after update of status on public.teams
  for each row when (old.status is distinct from new.status)
  execute function public.teams_status_changed();

-- places released before this file: free those players too (no email)
update public.team_members m set status = 'left', decided_at = now(), jersey_number = null, special = false
  from public.teams t where t.id = m.team_id and t.status = 'withdrawn' and m.status in ('requested', 'approved');

-- a released team does not keep its name
drop index if exists public.teams_name_per_category;
create unique index teams_name_per_category on public.teams (category_id, lower(trim(name))) where status <> 'withdrawn';

-- ---------- starting a team: no 48 hours any more ----------
create or replace function public.start_team(p_category uuid, p_team_name text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare cat public.event_categories; t uuid; why text; jc text; is_full boolean;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into cat from public.event_categories where id = p_category;
  if cat.id is null then raise exception 'not_found'; end if;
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
  raise exception 'team_name_taken';
end;
$$;
revoke all on function public.start_team(uuid, text) from public, anon;
grant execute on function public.start_team(uuid, text) to authenticated;

-- ---------- paying: the late charge is part of the amount ----------
create or replace function public.submit_payment(p_team uuid, p_txid text, p_from_last4 text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; id_out uuid; amt int; tx text := upper(regexp_replace(coalesce(p_txid, ''), '\s', '', 'g'));
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.captain_id is distinct from auth.uid() then raise exception 'not_captain'; end if;
  if tm.status not in ('forming', 'submitted') then raise exception 'team_not_payable'; end if;
  if tm.paid_at is not null then raise exception 'already_paid'; end if;
  if tx !~ '^[A-Z0-9]{8,12}$' then raise exception 'txid_invalid' using hint = 'A bKash transaction ID has 8 to 12 letters and numbers.'; end if;
  if nullif(p_from_last4, '') is not null and p_from_last4 !~ '^[0-9]{4}$' then raise exception 'last4_invalid'; end if;
  if exists (select 1 from public.team_payments where team_id = p_team and status = 'waiting') then
    raise exception 'payment_waiting' using hint = 'A payment is already waiting for the organisers.';
  end if;
  if public.team_pay_until(p_team) < now() then raise exception 'pay_time_over'; end if;
  amt := public.event_price(tm.event_id, now()) + public.team_late_charge(p_team);
  if amt is null then raise exception 'no_price'; end if;
  insert into public.team_payments (team_id, txid, amount, from_last4, submitted_by)
  values (p_team, tx, amt, nullif(p_from_last4, ''), auth.uid()) returning id into id_out;
  update public.teams set status = 'submitted' where id = p_team and status = 'forming';
  return id_out;
exception when unique_violation then
  raise exception 'txid_used' using hint = 'This transaction ID has already been used.';
end;
$$;
revoke all on function public.submit_payment(uuid, text, text) from public, anon;
grant execute on function public.submit_payment(uuid, text, text) to authenticated;

-- ---------- the organiser's answer on a payment ----------
create or replace function public.admin_decide_payment(p_payment uuid, p_received boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare pay public.team_payments;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into pay from public.team_payments where id = p_payment for update;
  if pay.id is null then raise exception 'not_found'; end if;
  if pay.status <> 'waiting' then return (select status from public.teams where id = pay.team_id); end if;
  update public.team_payments set status = case when p_received then 'received' else 'rejected' end,
         note = left(p_note, 300), decided_by = auth.uid(), decided_at = now()
   where id = p_payment;
  if p_received then
    update public.teams set paid_at = now(), slot_held_until = null where id = pay.team_id;
    perform public.confirm_ready_teams();
  else
    update public.teams set status = 'forming' where id = pay.team_id and status = 'submitted';
    perform public.queue_team_email(pay.team_id, 'team_payment_not_found');
  end if;
  return (select status from public.teams where id = pay.team_id);
end;
$$;
revoke all on function public.admin_decide_payment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_payment(uuid, boolean, text) to authenticated;

-- ---------- every 15 minutes: remind, release, offer to the waitlist ----------
create or replace function public.release_unpaid_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0; nxt public.teams; cat public.event_categories;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'not_admin'; end if;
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
            where t.status in ('forming', 'submitted') and t.paid_at is null
              and public.team_pay_until(t.id) < now()
              and not exists (select 1 from public.team_payments p where p.team_id = t.id and p.status = 'waiting') loop
    update public.teams set status = 'withdrawn', released_at = now() where id = r.id;
    n := n + 1;
  end loop;
  -- only when a category has a limit: free places go to the waitlist, oldest first, with at least 24 hours to pay
  for cat in select c.* from public.event_categories c
              where exists (select 1 from public.teams w where w.category_id = c.id and w.status = 'waitlist') loop
    while cat.team_slots is null or public.category_teams_holding(cat.id) < cat.team_slots loop
      select * into nxt from public.teams where category_id = cat.id and status = 'waitlist' order by created_at limit 1;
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

-- ---------- one team's own deadline (organisers) ----------
-- A time = this team pays by then. Empty = back to the tournament's deadline.
-- A released team gets its place back, with the players who are still free.
create or replace function public.admin_set_team_deadline(p_team uuid, p_at timestamptz)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.paid_at is not null then raise exception 'already_paid'; end if;
  if p_at is not null and p_at <= now() then raise exception 'deadline_past'; end if;
  if tm.status in ('forming', 'submitted') then
    update public.teams set slot_held_until = p_at where id = p_team;
    return;
  end if;
  if tm.status <> 'withdrawn' or tm.released_at is null or p_at is null then raise exception 'team_not_payable'; end if;
  if exists (select 1 from public.team_members where category_id = tm.category_id and player_id = tm.captain_id and status in ('requested', 'approved')) then
    raise exception 'captain_in_other_team';
  end if;
  if exists (select 1 from public.teams where category_id = tm.category_id and id <> tm.id and status <> 'withdrawn' and lower(trim(name)) = lower(trim(tm.name))) then
    raise exception 'team_name_taken';
  end if;
  update public.teams set status = 'forming', slot_held_until = p_at, reminded_for = null, released_at = null where id = p_team;
  update public.team_members m set status = 'approved'
   where m.team_id = p_team and m.status = 'left' and m.decided_at = tm.released_at
     and not exists (select 1 from public.team_members o where o.category_id = m.category_id and o.player_id = m.player_id
                      and o.team_id <> m.team_id and o.status in ('requested', 'approved'));
end;
$$;
revoke all on function public.admin_set_team_deadline(uuid, timestamptz) from public, anon;
grant execute on function public.admin_set_team_deadline(uuid, timestamptz) to authenticated;

-- ---------- vice captain ----------
create or replace function public.captain_set_vice(p_team uuid, p_player uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if tm.status = 'withdrawn' then raise exception 'team_locked'; end if;
  if p_player is not null and (p_player = tm.captain_id or not exists (
       select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'approved')) then
    raise exception 'not_in_team';
  end if;
  update public.teams set vice_id = p_player where id = p_team;
end;
$$;
revoke all on function public.captain_set_vice(uuid, uuid) from public, anon;
grant execute on function public.captain_set_vice(uuid, uuid) to authenticated;

-- ---------- what players and organisers see ----------
create or replace function public.open_categories()
returns table (category_id uuid, event_id uuid, event_name text, sport text, starts_on date, ends_on date, venue text,
               category text, gender text, min_age int, max_age int, levels text[], min_players int, max_players int,
               price int, payment_number text, team_slots int, places_left int, registration_closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, e.id, e.name, e.sport, e.starts_on, e.ends_on, e.venue, c.name, c.gender, c.min_age, c.max_age,
         public.category_levels(c), c.min_players, c.max_players,
         public.event_price(e.id, now()) + public.late_charge(e.pay_by, e.late_fee_per_day, e.late_days, now()), e.payment_number,
         c.team_slots, case when c.team_slots is null then null else greatest(c.team_slots - public.category_teams_holding(c.id), 0) end,
         e.registration_closes_at
    from public.events e join public.event_categories c on c.event_id = e.id
   where public.team_start_open(e.id)
   order by e.starts_on, c.name;
$$;
revoke all on function public.open_categories() from public, anon;
grant execute on function public.open_categories() to authenticated;

-- slot_held_until = the deadline that counts for this team; price = with the late charge
create or replace function public.my_teams()
returns table (team_id uuid, team_name text, join_code text, status text, is_captain boolean, my_status text,
               event_name text, category text, starts_on date, price int, payment_number text, slot_held_until timestamptz,
               paid_at timestamptz, payment_status text, ready_problem text, players int, min_players int, max_players int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, case when t.captain_id = auth.uid() then t.join_code end, t.status, t.captain_id = auth.uid(), m.status,
         e.name, c.name, e.starts_on, public.event_price(e.id, now()) + coalesce(public.team_late_charge(t.id), 0), e.payment_number,
         case when t.paid_at is null then public.team_deadline(t.id) end, t.paid_at,
         (select p.status from public.team_payments p where p.team_id = t.id order by p.submitted_at desc limit 1),
         public.team_ready_problem(t.id),
         (select count(*)::int from public.team_members x where x.team_id = t.id and x.status = 'approved'),
         c.min_players, c.max_players
    from public.team_members m
    join public.teams t on t.id = m.team_id
    join public.events e on e.id = t.event_id
    join public.event_categories c on c.id = t.category_id
   where m.player_id = auth.uid()
     and ((m.status in ('requested', 'approved') and t.status <> 'withdrawn')
          or (t.captain_id = auth.uid() and t.status = 'withdrawn' and t.released_at > now() - interval '14 days'
              -- gone from view once the captain is in another team of the category
              and not exists (select 1 from public.team_members o where o.category_id = t.category_id
                               and o.player_id = auth.uid() and o.status in ('requested', 'approved'))))
   order by e.starts_on, t.name;
$$;
revoke all on function public.my_teams() from public, anon;
grant execute on function public.my_teams() to authenticated;

-- with my_teams: the vice captain, the last moment to pay, and the late charge
create or replace function public.my_team_terms()
returns table (team_id uuid, vice_id uuid, pay_until timestamptz, late_fee_per_day int, late_charge int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.vice_id, case when t.paid_at is null then public.team_pay_until(t.id) end, e.late_fee_per_day, coalesce(public.team_late_charge(t.id), 0)
    from public.team_members m join public.teams t on t.id = m.team_id join public.events e on e.id = t.event_id
   where m.player_id = auth.uid() and m.status in ('requested', 'approved') and t.status <> 'withdrawn';
$$;
revoke all on function public.my_team_terms() from public, anon;
grant execute on function public.my_team_terms() to authenticated;

create or replace function public.admin_event_teams(p_event uuid)
returns table (team_id uuid, team_name text, category text, status text, captain_code text, players int,
               paid_at timestamptz, slot_held_until timestamptz, ready_problem text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select t.id, t.name, c.name, t.status, pr.player_code,
           (select count(*)::int from public.team_members x where x.team_id = t.id and x.status = 'approved'),
           t.paid_at, public.team_deadline(t.id), public.team_ready_problem(t.id), t.created_at
      from public.teams t join public.event_categories c on c.id = t.category_id
      left join public.profiles pr on pr.id = t.captain_id
     where t.event_id = p_event
     order by c.name, t.status, t.created_at;
end;
$$;
revoke all on function public.admin_event_teams(uuid) from public, anon;
grant execute on function public.admin_event_teams(uuid) to authenticated;

-- with admin_event_teams: which teams have their own deadline, and what is owed for paying late
create or replace function public.admin_team_terms(p_event uuid)
returns table (team_id uuid, own_deadline boolean, pay_until timestamptz, late_charge int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select t.id, t.slot_held_until is not null, public.team_pay_until(t.id), coalesce(public.team_late_charge(t.id), 0)
      from public.teams t where t.event_id = p_event;
end;
$$;
revoke all on function public.admin_team_terms(uuid) from public, anon;
grant execute on function public.admin_team_terms(uuid) to authenticated;

-- ---------- the email job may send the new emails (rest as in 032) ----------
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed'];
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
