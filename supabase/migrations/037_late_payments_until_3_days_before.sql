-- =====================================================================
-- Obsidian Cup — 037: late payments until 3 days before the tournament
-- Safe to re-run. Run after 036_category_fees_and_coach.sql.
--
-- Owner, 28 Dec 2026: after the deadline a team can pay on any day, with the late
-- charge for each day, until 3 days before the tournament. Then no payment is taken.
-- * The last day to pay follows from the tournament's first day: the end of the day
--   3 days before it. events.late_days (034) is no longer used.
-- * No late charge set (0) = no late payments: the place goes at the deadline.
-- * No deadline, of the tournament or of one team, is later than the last day to pay.
-- * A payment sent in time but not found: the captain still gets 24 hours to correct the
--   transaction ID (035), also after the last day, but never past the first day.
-- * No first day set: nobody loses a place until there is one.
-- * A payment marked as received by mistake can be taken back: it waits in the list again.
-- Also: Payment Policy 1.3, five indexes, trigger functions closed to visitors, and
-- copies of emails deleted after 6 months.
-- =====================================================================

create or replace function public.event_last_pay(p_starts date)
returns timestamptz language sql immutable set search_path = '' as $$
  select ((p_starts - 3) + time '23:59:59') at time zone 'Asia/Dhaka';
$$;
revoke all on function public.event_last_pay(date) from public, anon, authenticated;

create or replace function public.team_deadline(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when coalesce(t.slot_held_until, e.pay_by) is not null
              then least(coalesce(t.slot_held_until, e.pay_by), public.event_last_pay(e.starts_on)) end
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team;
$$;
revoke all on function public.team_deadline(uuid) from public, anon, authenticated;

create or replace function public.team_pay_until(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when public.team_deadline(t.id) is null or e.starts_on is null then null
         else greatest(case when e.late_fee_per_day > 0 then public.event_last_pay(e.starts_on) else public.team_deadline(t.id) end, t.recheck_until) end
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team;
$$;
revoke all on function public.team_pay_until(uuid) from public, anon, authenticated;

-- 10000: the number of late days has no limit of its own any more
create or replace function public.team_late_charge(p_team uuid)
returns int language sql stable security definer set search_path = '' as $$
  select public.late_charge(public.team_deadline(t.id), e.late_fee_per_day, 10000,
                            case when t.recheck_until > now() then t.recheck_from else now() end)
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team and t.paid_at is null;
$$;
revoke all on function public.team_late_charge(uuid) from public, anon, authenticated;

-- new teams can start while a team can still pay
create or replace function public.team_start_open(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.registration_open(p_event) and exists (
    select 1 from public.events e where e.id = p_event
       and (e.pay_by is null or e.starts_on is null
            or (public.event_last_pay(e.starts_on) > now() and (e.late_fee_per_day > 0 or e.pay_by > now()))));
$$;
revoke all on function public.team_start_open(uuid) from public, anon, authenticated;

create or replace function public.open_categories()
returns table (category_id uuid, event_id uuid, event_name text, sport text, starts_on date, ends_on date, venue text,
               category text, gender text, min_age int, max_age int, levels text[], min_players int, max_players int,
               price int, payment_number text, team_slots int, places_left int, registration_closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, e.id, e.name, e.sport, e.starts_on, e.ends_on, e.venue, c.name, c.gender, c.min_age, c.max_age,
         public.category_levels(c), c.min_players, c.max_players,
         coalesce(c.fee_bdt, public.event_price(e.id, now())) + public.late_charge(least(e.pay_by, public.event_last_pay(e.starts_on)), e.late_fee_per_day, 10000, now()), e.payment_number,
         c.team_slots, case when c.team_slots is null then null else greatest(c.team_slots - public.category_teams_holding(c.id), 0) end,
         e.registration_closes_at
    from public.events e join public.event_categories c on c.event_id = e.id
   where public.team_start_open(e.id)
   order by e.starts_on, c.name;
$$;
revoke all on function public.open_categories() from public, anon;
grant execute on function public.open_categories() to authenticated;

create or replace function public.admin_set_team_deadline(p_team uuid, p_at timestamptz)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.paid_at is not null then raise exception 'already_paid'; end if;
  if p_at is not null and p_at <= now() then raise exception 'deadline_past'; end if;
  if p_at > (select public.event_last_pay(e.starts_on) from public.events e where e.id = tm.event_id) then raise exception 'deadline_after_last_day'; end if;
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
    perform public.queue_team_email(pay.team_id, 'team_invoice');
    perform public.confirm_ready_teams();
  else
    update public.teams set status = 'forming' where id = pay.team_id and status = 'submitted';
    -- the first time: 24 hours to correct the transaction ID, at the price of the day it was first sent
    update public.teams set recheck_from = pay.submitted_at, recheck_until = least(now() + interval '24 hours',
             (select e.starts_on::timestamp at time zone 'Asia/Dhaka' from public.teams x join public.events e on e.id = x.event_id where x.id = pay.team_id))
     where id = pay.team_id and status = 'forming' and recheck_until is null;
    perform public.queue_team_email(pay.team_id, 'team_payment_not_found');
  end if;
  return (select status from public.teams where id = pay.team_id);
end;
$$;
revoke all on function public.admin_decide_payment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_payment(uuid, boolean, text) to authenticated;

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
              where exists (select 1 from public.teams w where w.category_id = c.id and w.status = 'waitlist')
                and not exists (select 1 from public.events e where e.id = c.event_id and public.event_last_pay(e.starts_on) < now() + interval '24 hours') loop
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

-- ---------- a payment marked as received by mistake ----------
-- The payment goes back to the organisers' list and the team keeps its place while it waits.
create or replace function public.admin_undo_payment(p_team uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; pay uuid;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  select id into pay from public.team_payments where team_id = p_team and status = 'received' order by decided_at desc limit 1 for update;
  if tm.paid_at is null or tm.status = 'withdrawn' or pay is null then raise exception 'not_paid'; end if;
  update public.team_payments set status = 'waiting', decided_by = null, decided_at = null, note = null where id = pay;
  update public.teams set paid_at = null, status = 'submitted' where id = p_team;
  -- emails that have not gone out yet are not sent
  delete from public.email_queue
   where sent_at is null and claimed_at is null and template in ('team_invoice', 'team_confirmed')
     and data ->> 'event' = tm.event_id::text and data ->> 'team' = tm.name;
end;
$$;
revoke all on function public.admin_undo_payment(uuid) from public, anon;
grant execute on function public.admin_undo_payment(uuid) to authenticated;

-- ---------- Payment Policy 1.3 ----------
insert into public.legal_documents (key, version, lang, title, sha256, url) values
  ('payment', '1.3', 'en', 'Obsidian Cup Payment, Refund and Event Change Policy', 'af2f6bb16df848abfdc9ebdfcb4271e03abe1215b41c3f9c139b3e04a88eb321', '/legal/en/payment-1.3.md'),
  ('privacy', '1.5', 'en', 'Obsidian Cup Privacy Notice', '4d1ec1773bfbbe35ce48d294d65200aa8c162b93a7d8ac5eb02c96756fa4cc77', '/legal/en/privacy-1.5.md')
on conflict (key, version, lang) do update set title = excluded.title, sha256 = excluded.sha256, url = excluded.url;

-- ---------- Supabase Advisor, 28 Dec ----------
create index if not exists team_members_player_idx on public.team_members (player_id);
create index if not exists teams_event_idx on public.teams (event_id);
create index if not exists teams_captain_idx on public.teams (captain_id);
create index if not exists team_payments_team_idx on public.team_payments (team_id);
create index if not exists consent_records_user_idx on public.consent_records (user_id);
-- triggers keep working: they do not need this right
revoke all on function public.auth_confirmed_kick() from public, anon, authenticated;
revoke all on function public.email_queue_kick() from public, anon, authenticated;
revoke all on function public.team_members_category() from public, anon, authenticated;
revoke all on function public.teams_confirm_guard() from public, anon, authenticated;
revoke all on function public.teams_waitlist_guard() from public, anon, authenticated;

-- ---------- copies of emails are kept for 6 months ----------
-- Nothing looks at older rows: the daily count and the goodbye email only use recent ones.
-- Every night at 03:27 Dhaka time. Uses pg_cron, like 015.
do $$
begin
  execute $cron$select cron.schedule('oc-delete-old-emails', '27 21 * * *', $job$delete from public.email_queue where created_at < now() - interval '6 months'$job$)$cron$;
  raise notice 'Nightly clean-up of old emails scheduled.';
exception when others then
  raise notice 'Nightly clean-up of old emails not scheduled: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
