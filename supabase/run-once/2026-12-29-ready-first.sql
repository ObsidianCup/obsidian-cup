-- Obsidian Cup, 29 Dec 2026. One file to run once (safe to run again). It holds:
--   043  the last day to pay is 5 days before the tournament
--   044  every player ready first (ID and photo checked), then the captain can pay
--   the two new texts: Payment Policy 1.5 and Privacy Notice 1.6 (cookie choice)
-- It changes no player's own data.

-- =====================================================================
-- Obsidian Cup — 043: the last day to pay is 5 days before the tournament
-- Safe to re-run. Run after 042.
--
-- Owner, 29 Dec 2026 ("mek it 5"): the same day the team lists lock, so everything closes
-- together. It was 3 days (037). The end of that day in Dhaka; the rest follows from this.
-- =====================================================================

create or replace function public.event_last_pay(p_starts date)
returns timestamptz language sql immutable set search_path = '' as $$
  select ((p_starts - 5) + time '23:59:59') at time zone 'Asia/Dhaka';
$$;
revoke all on function public.event_last_pay(date) from public, anon, authenticated;

-- a team's own deadline is never later than that
update public.teams t set slot_held_until = public.event_last_pay(e.starts_on)
  from public.events e where e.id = t.event_id and t.paid_at is null and t.status in ('forming', 'submitted')
   and e.starts_on is not null and t.slot_held_until > public.event_last_pay(e.starts_on);
update public.events set pay_by = public.event_last_pay(starts_on)
 where starts_on is not null and pay_by > public.event_last_pay(starts_on) and status in ('draft', 'open', 'closed');

-- =====================================================================
-- Obsidian Cup — 044: everybody ready first, then the payment
-- Safe to re-run. Run after 043.
--
-- Owner, 29 Dec 2026: "they cant pay before all IDs are in check, the one who pays and
-- everythings finished like ids properly gets the place".
-- * The captain can pay only when the team has its minimum number of players and every
--   accepted player is ready: ID checked, photo approved, consent and level in order.
--   So a team is confirmed the moment its payment is found.
-- * A team that has paid, or sent a payment, only takes in a player who is ready.
-- * A place that opens is offered to the first team on the waitlist that is ready.
-- * All IDs sent before the deadline, but checked later: no late charge ("kay good"). The
--   deadline of that team moves to 24 hours after the last check, never past the last day to pay.
-- * An ID that has to be sent again after the payment and is still missing when the lists
--   lock: that player comes off the list, the others play. Fewer players than the minimum:
--   the place goes to the next team, for one more day.
-- =====================================================================

alter table public.teams add column if not exists release_why text;
alter table public.teams drop constraint if exists teams_release_why_check;
alter table public.teams add constraint teams_release_why_check check (release_why in ('ids'));

create or replace function public.player_id_sent(p_player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_player and verified_at is not null)
      or exists (select 1 from public.id_submissions where player_id = p_player);
$$;
revoke all on function public.player_id_sent(uuid) from public, anon, authenticated;

-- null = ready to pay; 'too_few' = not enough accepted players; 'not_ready' = somebody still has something to do
create or replace function public.team_pay_problem(p_team uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when (select count(*) from public.team_members m where m.team_id = t.id and m.status = 'approved') < c.min_players then 'too_few'
              when exists (select 1 from public.team_members m where m.team_id = t.id and m.status = 'approved' and public.final_list_problem(m.player_id, t.category_id) is not null) then 'not_ready' end
    from public.teams t join public.event_categories c on c.id = t.category_id where t.id = p_team;
$$;
revoke all on function public.team_pay_problem(uuid) from public, anon, authenticated;

-- when the ID that counts was sent: a team never pays for the days it waited for us
alter table public.profiles add column if not exists id_sent_at timestamptz;
create or replace function public.id_sent_mark()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set id_sent_at = now() where id = new.player_id;
  return null;
end;
$$;
revoke all on function public.id_sent_mark() from public, anon, authenticated;
drop trigger if exists id_sent_mark on public.id_submissions;
create trigger id_sent_mark after insert on public.id_submissions for each row execute function public.id_sent_mark();
update public.profiles p set id_sent_at = i.submitted_at from public.id_submissions i where i.player_id = p.id and p.id_sent_at is null;

-- true while every ID is sent and at least one waits for our check
create or replace function public.team_waits_for_us(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) >= min(c.min_players) and bool_and(public.player_id_sent(m.player_id)) and bool_or(p.verified_at is null)
    from public.teams t join public.event_categories c on c.id = t.category_id
    join public.team_members m on m.team_id = t.id and m.status = 'approved' join public.profiles p on p.id = m.player_id
   where t.id = p_team;
$$;
revoke all on function public.team_waits_for_us(uuid) from public, anon, authenticated;

create or replace function public.team_deadline(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when d.due is not null then least(greatest(d.due, (
           select case when count(*) >= min(c.min_players) and bool_and(public.player_id_sent(m.player_id)) and max(coalesce(p.id_sent_at, p.verified_at)) <= d.due
                       then case when bool_or(p.verified_at is null) then now() else max(p.verified_at) end + interval '24 hours' end
             from public.team_members m join public.profiles p on p.id = m.player_id join public.event_categories c on c.id = t.category_id
            where m.team_id = t.id and m.status = 'approved')), public.event_last_pay(e.starts_on)) end
    from public.teams t join public.events e on e.id = t.event_id
   cross join lateral (select coalesce(t.slot_held_until, e.pay_by) as due) d where t.id = p_team;
$$;
revoke all on function public.team_deadline(uuid) from public, anon, authenticated;

-- for the team's own page: who has not sent an ID yet (yes or no, never the ID)
create or replace function public.team_ids_missing(p_team uuid)
returns table (player_id uuid) language sql stable security definer set search_path = '' as $$
  select m.player_id from public.team_members m join public.teams t on t.id = m.team_id
   where m.team_id = p_team and m.status = 'approved' and not public.player_id_sent(m.player_id)
     and (t.captain_id = auth.uid() or public.is_admin() or public.is_team_member(t.id));
$$;
revoke all on function public.team_ids_missing(uuid) from public, anon;
grant execute on function public.team_ids_missing(uuid) to authenticated;

-- a place offered from the waitlist can be paid for as long as it is held, at the price without a late charge
create or replace function public.team_pay_until(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when public.team_deadline(t.id) is null or e.starts_on is null then null
         else greatest(case when e.late_fee_per_day > 0 then public.event_last_pay(e.starts_on) else public.team_deadline(t.id) end, t.recheck_until, t.place_held_until) end
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team;
$$;
revoke all on function public.team_pay_until(uuid) from public, anon, authenticated;

create or replace function public.team_late_charge(p_team uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when t.place_held_until > now() then 0 else public.late_charge(public.team_deadline(t.id), e.late_fee_per_day, 10000,
                            case when t.recheck_until > now() then t.recheck_from else now() end) end
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team and t.paid_at is null;
$$;
revoke all on function public.team_late_charge(uuid) from public, anon, authenticated;

create or replace function public.teams_status_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'withdrawn' then
    if new.released_at is not null then perform public.queue_team_email(new.id, case when new.release_why = 'ids' then 'team_lost_ids' else 'team_released' end); end if;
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

create or replace function public.captain_decide(p_team uuid, p_player uuid, p_approve boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; cat public.event_categories; n int;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if not public.team_squad_open(p_team) and not public.is_admin() then raise exception 'team_locked'; end if;
  select * into cat from public.event_categories where id = tm.category_id;
  if p_approve then
    select count(*) into n from public.team_members where team_id = p_team and status = 'approved';
    if n >= cat.max_players then raise exception 'squad_full'; end if;
    if public.eligibility(p_player, cat.id) is not null then raise exception 'not_eligible_%', public.eligibility(p_player, cat.id); end if;
    -- a team that has paid or sent a payment stays ready (044)
    if (tm.status in ('submitted', 'confirmed') or tm.paid_at is not null) and public.final_list_problem(p_player, cat.id) is not null then raise exception 'player_not_ready'; end if;
  end if;
  update public.team_members set status = case when p_approve then 'approved' else 'declined' end, decided_at = now()
   where team_id = p_team and player_id = p_player and status = 'requested';
  if not found then raise exception 'no_request'; end if;
end;
$$;
revoke all on function public.captain_decide(uuid, uuid, boolean) from public, anon;
grant execute on function public.captain_decide(uuid, uuid, boolean) to authenticated;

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
  if tm.status = 'forming' and coalesce(tm.recheck_until <= now(), true) then   -- a second try of a payment already sent goes through
    if public.team_pay_problem(p_team) = 'too_few' then raise exception 'pay_too_few'; end if;
    if public.team_pay_problem(p_team) = 'not_ready' then raise exception 'pay_not_ready'; end if;
  end if;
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
  -- a place that opens when the lists lock is still offered, for one day (044)
  if ev.starts_on is null or now() < public.event_last_pay(ev.starts_on) + interval '1 day' then
    while cat.team_slots is null or public.category_teams_holding(cat.id) < cat.team_slots loop
      select id into nxt from public.teams where category_id = cat.id and status = 'waitlist' and public.team_pay_problem(id) is null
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

create or replace function public.release_unpaid_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0; gone int; cat record;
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
              and public.team_waits_for_us(t.id) is not true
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
      update public.teams set status = 'withdrawn', released_at = now(), release_why = null where id = r.id;
      n := n + 1;
    end if;
  end loop;
  -- the lists lock: a player whose ID had to be sent again and is missing comes off, the others play. An ID turned
  -- down after that can be sent again for 24 hours. Fewer players than the minimum: the place is gone.
  for r in select t.id, t.category_id from public.teams t join public.events e on e.id = t.event_id
            where (t.paid_at is not null or t.status in ('submitted', 'confirmed')) and t.status <> 'withdrawn' and e.status in ('open', 'closed')
              and now() > public.event_last_pay(e.starts_on) and now() < (e.starts_on::timestamp at time zone 'Asia/Dhaka')
              and exists (select 1 from public.team_members m where m.team_id = t.id and m.status = 'approved' and not public.player_id_sent(m.player_id)) loop
    update public.team_members m set status = 'removed', decided_at = now(), jersey_number = null, special = false
     where m.team_id = r.id and m.status = 'approved' and not public.player_id_sent(m.player_id)
       and not exists (select 1 from public.profiles p where p.id = m.player_id and p.id_redo_at > now() - interval '24 hours');
    get diagnostics gone = row_count;
    if (select count(*) from public.team_members m where m.team_id = r.id and m.status = 'approved')
       < (select min_players from public.event_categories where id = r.category_id) then
      update public.teams set status = 'withdrawn', released_at = now(), release_why = 'ids' where id = r.id;
      n := n + 1;
    elsif gone > 0 then
      perform public.queue_team_note(r.id, 'team_ids_off', gone);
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

create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_waitlisted', 'team_lost_ids', 'team_ids_off', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice', 'id_seen',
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

insert into public.legal_documents (key, version, lang, title, sha256, url) values
  ('payment', '1.5', 'en', 'Obsidian Cup Payment, Refund and Event Change Policy', '16cb6aba7264956118a7782f6825b6aa26d8378a4513fdb399779e1da550ae2f', '/legal/en/payment-1.5.md'),
  ('privacy', '1.6', 'en', 'Obsidian Cup Privacy Notice', 'daef0bcc3a31d1d65a38dc4e610bb93f004e03729f8ec94b117a1afd917f461d', '/legal/en/privacy-1.6.md')
on conflict (key, version, lang) do update set title = excluded.title, sha256 = excluded.sha256, url = excluded.url;

select case when (select count(*) from public.legal_documents where (key, version) in (('payment', '1.5'), ('privacy', '1.6'))) = 2
             and to_regprocedure('public.team_pay_problem(uuid)') is not null
       then 'done: everybody ready first, then the payment' else 'something is missing' end as result;
