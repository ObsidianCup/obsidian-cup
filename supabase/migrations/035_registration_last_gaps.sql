-- =====================================================================
-- Obsidian Cup — 035: the last gaps in registration
-- Safe to re-run. Run after 034_captain_emails_and_released_teams.sql.
--
-- Found while proofreading the site (28 Dec 2026):
-- * Removing a category also removed its teams and payments. Not possible any
--   more once a team is in it or a payment was made.
-- * A captain can withdraw a team that has not paid (started by mistake). Paid
--   teams: only an organiser, because of the refund.
-- * A payment that is not found: the first time, the team has at least 24 hours to
--   correct the transaction ID, and pays the price of the day it was first sent.
-- * A confirmed team can still change players until the lists lock, 5 days before
--   the tournament (Rules and FAQ). A new player must be ready first, and the
--   team never drops below the minimum.
-- * An invoice by email when a payment is received (Rules: within 3 days).
-- =====================================================================

-- ---------- categories with teams stay ----------
create or replace function public.event_categories_keep_teams()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.teams t where t.category_id = old.id
              and (t.status <> 'withdrawn' or exists (select 1 from public.team_payments p where p.team_id = t.id))) then
    raise exception 'category_has_teams';
  end if;
  return old;
end;
$$;
revoke all on function public.event_categories_keep_teams() from public, anon, authenticated;
drop trigger if exists event_categories_keep_teams on public.event_categories;
create trigger event_categories_keep_teams before delete on public.event_categories
  for each row execute function public.event_categories_keep_teams();

-- ---------- withdraw a team ----------
create or replace function public.withdraw_team(p_team uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if tm.status = 'withdrawn' then return; end if;
  if tm.paid_at is not null and not public.is_admin() then raise exception 'withdraw_paid'; end if;
  if exists (select 1 from public.team_payments where team_id = p_team and status = 'waiting') then raise exception 'payment_waiting'; end if;
  -- the trigger from 034 frees the players; no released_at, so no email
  update public.teams set status = 'withdrawn', released_at = null where id = p_team;
end;
$$;
revoke all on function public.withdraw_team(uuid) from public, anon;
grant execute on function public.withdraw_team(uuid) to authenticated;

-- ---------- a payment that is not found: a second try ----------
alter table public.teams add column if not exists recheck_from timestamptz;    -- when the payment was first sent
alter table public.teams add column if not exists recheck_until timestamptz;   -- the second try is open until then

create or replace function public.team_pay_until(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when coalesce(t.slot_held_until, e.pay_by) is null then null
         else greatest(coalesce(t.slot_held_until, e.pay_by) + make_interval(days => e.late_days), t.recheck_until) end
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team;
$$;
revoke all on function public.team_pay_until(uuid) from public, anon, authenticated;

create or replace function public.team_late_charge(p_team uuid)
returns int language sql stable security definer set search_path = '' as $$
  select public.late_charge(coalesce(t.slot_held_until, e.pay_by), e.late_fee_per_day, e.late_days,
                            case when t.recheck_until > now() then t.recheck_from else now() end)
    from public.teams t join public.events e on e.id = t.event_id where t.id = p_team and t.paid_at is null;
$$;
revoke all on function public.team_late_charge(uuid) from public, anon, authenticated;

create or replace function public.team_price(p_team uuid)
returns int language sql stable security definer set search_path = '' as $$
  select public.event_price(t.event_id, case when t.recheck_until > now() then t.recheck_from else now() end) + coalesce(public.team_late_charge(t.id), 0)
    from public.teams t where t.id = p_team;
$$;
revoke all on function public.team_price(uuid) from public, anon, authenticated;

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
  amt := public.team_price(p_team);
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

create or replace function public.queue_team_email(p_team uuid, p_template text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, p_template, coalesce(p.language, 'en'),
         jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', t.name, 'category', c.name,
                            'event', e.id, 'event_name', e.name, 'until', public.team_deadline(t.id), 'last', public.team_pay_until(t.id),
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
    update public.teams set recheck_from = pay.submitted_at, recheck_until = now() + interval '24 hours'
     where id = pay.team_id and status = 'forming' and recheck_until is null;
    perform public.queue_team_email(pay.team_id, 'team_payment_not_found');
  end if;
  return (select status from public.teams where id = pay.team_id);
end;
$$;
revoke all on function public.admin_decide_payment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_payment(uuid, boolean, text) to authenticated;

create or replace function public.my_teams()
returns table (team_id uuid, team_name text, join_code text, status text, is_captain boolean, my_status text,
               event_name text, category text, starts_on date, price int, payment_number text, slot_held_until timestamptz,
               paid_at timestamptz, payment_status text, ready_problem text, players int, min_players int, max_players int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, case when t.captain_id = auth.uid() then t.join_code end, t.status, t.captain_id = auth.uid(), m.status,
         e.name, c.name, e.starts_on, public.team_price(t.id), e.payment_number,
         case when t.paid_at is null then case when t.recheck_until > now() then greatest(t.recheck_until, public.team_deadline(t.id)) else public.team_deadline(t.id) end end, t.paid_at,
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

create or replace function public.admin_team_terms(p_event uuid)
returns table (team_id uuid, own_deadline boolean, pay_until timestamptz, late_charge int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select t.id, t.slot_held_until is not null, case when t.status <> 'withdrawn' or t.released_at is not null then public.team_pay_until(t.id) end, coalesce(public.team_late_charge(t.id), 0)
      from public.teams t where t.event_id = p_event;
end;
$$;
revoke all on function public.admin_team_terms(uuid) from public, anon;
grant execute on function public.admin_team_terms(uuid) to authenticated;

-- ---------- squads can change until the lists lock ----------
create or replace function public.team_squad_open(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams t join public.events e on e.id = t.event_id where t.id = p_team
     and (t.status in ('forming', 'submitted', 'waitlist')
          or (t.status = 'confirmed' and e.status in ('open', 'closed') and (e.starts_on is null or current_date < e.starts_on - 5))));
$$;
revoke all on function public.team_squad_open(uuid) from public, anon, authenticated;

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
    -- a confirmed team stays ready
    if tm.status = 'confirmed' and public.final_list_problem(p_player, cat.id) is not null then raise exception 'player_not_ready'; end if;
  end if;
  update public.team_members set status = case when p_approve then 'approved' else 'declined' end, decided_at = now()
   where team_id = p_team and player_id = p_player and status = 'requested';
  if not found then raise exception 'no_request'; end if;
end;
$$;

create or replace function public.captain_remove(p_team uuid, p_player uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if p_player = tm.captain_id then raise exception 'cannot_remove_captain'; end if;
  if not public.team_squad_open(p_team) and not public.is_admin() then raise exception 'team_locked'; end if;
  if tm.status = 'confirmed'
     and exists (select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'approved')
     and (select count(*) from public.team_members where team_id = p_team and status = 'approved')
         <= (select c.min_players from public.event_categories c where c.id = tm.category_id) then
    raise exception 'squad_at_minimum';
  end if;
  update public.team_members set status = 'removed', decided_at = now(), jersey_number = null, special = false
   where team_id = p_team and player_id = p_player and status in ('requested', 'approved');
end;
$$;

-- joining a confirmed team is possible until the lists lock, also after registration closes
create or replace function public.request_join(p_join_code text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; why text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into tm from public.teams where join_code = upper(trim(coalesce(p_join_code, '')));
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

-- ---------- the email job may send the invoice (rest as in 034) ----------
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
