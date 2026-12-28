-- =====================================================================
-- Obsidian Cup — 042: a category with a limit gives its places to the teams that pay
-- Safe to re-run. Run after 041.
--
-- Owner, 29 Dec 2026: a category has a limit on teams (Season 5 plan: 6). Owner, 28 Dec:
-- "pay to get a place; registering early does not hold one". Until now, in a category with
-- a limit, a team that had only registered held a place until the last day to pay, so a few
-- teams that never pay could shut out teams that would. Now:
-- * Any team can register. A place is taken when the captain sends the payment.
-- * When all places are taken, the teams that have not paid go on the waitlist, are told so
--   by email, and cannot pay: nobody sends money for a place that is gone.
-- * A place that opens is held for the oldest team on the waitlist for 24 hours. If that team
--   does not pay, it goes to the end of the waitlist and the next team is asked.
-- * A payment that is not found keeps its place for the 24 hours of the second try (035).
-- Without a limit nothing changes.
-- =====================================================================

alter table public.teams add column if not exists place_held_until timestamptz;   -- offered from the waitlist: held until then
alter table public.teams add column if not exists waitlisted_at timestamptz;      -- the place in the queue; empty = when the team was made

create or replace function public.team_holds_place(t public.teams)
returns boolean language sql stable set search_path = '' as $$
  select t.status in ('submitted', 'confirmed')
      or (t.status = 'forming' and (t.paid_at is not null or coalesce(t.place_held_until > now(), false) or coalesce(t.recheck_until > now(), false)));
$$;
revoke all on function public.team_holds_place(public.teams) from public, anon, authenticated;

create or replace function public.category_teams_holding(p_category uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.teams t where t.category_id = p_category and public.team_holds_place(t);
$$;
revoke all on function public.category_teams_holding(uuid) from public, anon, authenticated;

-- Free places go to the waitlist; with no place left, everybody who has not paid waits.
create or replace function public.settle_places(p_category uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare cat public.event_categories; ev public.events; nxt uuid;
begin
  select * into cat from public.event_categories where id = p_category;
  if cat.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(cat.id::text, 36));
  select * into ev from public.events where id = cat.event_id;
  -- an offer that ran out: to the end of the queue, if somebody else is waiting
  update public.teams t set status = 'waitlist', waitlisted_at = now(), place_held_until = null
   where t.category_id = cat.id and t.status = 'forming' and t.paid_at is null and t.place_held_until <= now()
     and not public.team_holds_place(t)
     and exists (select 1 from public.teams w where w.category_id = cat.id and w.status = 'waitlist');
  -- offers stop when there is less than a day left to pay
  if ev.starts_on is null or public.event_last_pay(ev.starts_on) >= now() + interval '24 hours' then
    while cat.team_slots is null or public.category_teams_holding(cat.id) < cat.team_slots loop
      select id into nxt from public.teams where category_id = cat.id and status = 'waitlist'
       order by coalesce(waitlisted_at, created_at), created_at limit 1 for update;
      exit when nxt is null;
      update public.teams set status = 'forming', place_held_until = now() + interval '24 hours',
             slot_held_until = case when ev.pay_by > now() + interval '24 hours' then null else now() + interval '24 hours' end
       where id = nxt;
      nxt := null;
    end loop;
  end if;
  if cat.team_slots is not null and public.category_teams_holding(cat.id) >= cat.team_slots then
    update public.teams t set status = 'waitlist', place_held_until = null,
           waitlisted_at = case when t.recheck_until is not null then now() else t.waitlisted_at end
     where t.category_id = cat.id and t.status = 'forming' and not public.team_holds_place(t);
  end if;
end;
$$;
revoke all on function public.settle_places(uuid) from public, anon, authenticated;

-- The offer email says until when the place is held.
create or replace function public.queue_team_email(p_team uuid, p_template text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, p_template, coalesce(p.language, 'en'),
         jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', t.name, 'category', c.name,
                            'event', e.id, 'event_name', e.name, 'until', case when p_template = 'team_place_offered' then coalesce(t.place_held_until, public.team_deadline(t.id)) else public.team_deadline(t.id) end, 'last', public.team_pay_until(t.id),
                            'late_fee', e.late_fee_per_day, 'late_days', e.late_days)
         || case when p_template = 'team_invoice' then (
              select jsonb_build_object('invoice', upper(left(y.id::text, 8)), 'amount', y.amount, 'txid', y.txid, 'paid_on', y.submitted_at)
                from public.team_payments y where y.team_id = t.id and y.status = 'received' order by y.decided_at desc limit 1) else '{}' end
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
  elsif new.status = 'waitlist' and old.status = 'forming' then
    perform public.queue_team_email(new.id, 'team_waitlisted');
  elsif new.status = 'confirmed' then
    perform public.queue_team_email(new.id, 'team_confirmed');
  end if;
  return null;
end;
$$;
revoke all on function public.teams_status_changed() from public, anon, authenticated;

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
  is_full := cat.team_slots is not null and (public.category_teams_holding(cat.id) >= cat.team_slots
    or exists (select 1 from public.teams where category_id = cat.id and status = 'waitlist'));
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

create or replace function public.submit_payment(p_team uuid, p_txid text, p_from_last4 text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; cat uuid; slots int; id_out uuid; amt int; tx text := upper(regexp_replace(coalesce(p_txid, ''), '\s', '', 'g'));
begin
  select c.id, c.team_slots into cat, slots from public.teams t join public.event_categories c on c.id = t.category_id where t.id = p_team;
  if slots is not null then perform pg_advisory_xact_lock(hashtextextended(cat::text, 36)); end if;   -- two payments for the last place: one at a time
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
  if slots is not null and tm.status = 'forming' and not public.team_holds_place(tm) and public.category_teams_holding(cat) >= slots then
    raise exception 'category_full' using hint = 'The other places went to teams that paid first.';
  end if;
  amt := public.team_price(p_team);
  if amt is null then raise exception 'no_price'; end if;
  insert into public.team_payments (team_id, txid, amount, from_last4, submitted_by)
  values (p_team, tx, amt, nullif(p_from_last4, ''), auth.uid()) returning id into id_out;
  update public.teams set status = 'submitted' where id = p_team and status = 'forming';
  if slots is not null then perform public.settle_places(cat); end if;
  return id_out;
exception when unique_violation then
  raise exception 'txid_used' using hint = 'This transaction ID has already been used.';
end;
$$;
revoke all on function public.submit_payment(uuid, text, text) from public, anon;
grant execute on function public.submit_payment(uuid, text, text) to authenticated;

-- every 15 minutes, and the organiser's button
create or replace function public.release_unpaid_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0; cat record;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'not_admin'; end if;
  -- the button and the timer never run at the same time (no double reminders)
  if not pg_try_advisory_xact_lock(3600036) then return 0; end if;
  -- the same lock as a payment, taken first and always in the same order, so the two never wait for each other
  for cat in select c.id from public.event_categories c join public.events e on e.id = c.event_id
              where c.team_slots is not null and e.status in ('open', 'closed') order by c.id loop
    perform pg_advisory_xact_lock(hashtextextended(cat.id::text, 36));
  end loop;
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
  for cat in select c.id from public.event_categories c join public.events e on e.id = c.event_id
              where e.status in ('open', 'closed') order by c.id loop
    perform public.settle_places(cat.id);
  end loop;
  return n;
end;
$$;
revoke all on function public.release_unpaid_teams() from public, anon;
grant execute on function public.release_unpaid_teams() to authenticated;

-- the email job knows the new letter
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_waitlisted', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice', 'id_seen',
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

notify pgrst, 'reload schema';
