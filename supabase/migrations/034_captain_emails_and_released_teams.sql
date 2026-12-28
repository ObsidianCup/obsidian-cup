-- =====================================================================
-- Obsidian Cup — 034: emails to captains, and a released place really frees the team
-- Safe to re-run. Run after 033_erase_old_id_numbers.sql.
--
-- * The captain gets an email when: a waitlist team is offered a place (24 hours
--   to pay), a payment is not found, the place is released, the team is confirmed.
-- * When a place was released, its players stayed tied to the old team: nobody could
--   start or join another team in that category, and the team name stayed taken.
--   Both are free again now.
-- * The captain sees the released team in the Team tab for 14 days.
-- * A payment not found: the captain has at least 24 hours to send the right
--   transaction ID, even if the 48 hours are nearly over.
-- * A payment is decided once: a second press on an old page changes nothing.
-- =====================================================================

-- ---------- emails to the captain ----------
create or replace function public.queue_captain_email(p_team uuid, p_template text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, p_template, coalesce(p.language, 'en'),
         jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', t.name, 'category', c.name,
                            'event', e.id, 'event_name', e.name, 'until', t.slot_held_until)
    from public.teams t
    join public.profiles p on p.id = t.captain_id
    join public.event_categories c on c.id = t.category_id
    join public.events e on e.id = t.event_id
   where t.id = p_team and p.email is not null;
$$;
revoke all on function public.queue_captain_email(uuid, text) from public, anon, authenticated;

create or replace function public.teams_status_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'withdrawn' then
    -- the players are free for another team in this category
    update public.team_members set status = 'left', decided_at = now(), jersey_number = null, special = false
     where team_id = new.id and status in ('requested', 'approved');
    if new.released_at is not null then perform public.queue_captain_email(new.id, 'team_released'); end if;
  elsif new.status = 'forming' and old.status = 'waitlist' then
    perform public.queue_captain_email(new.id, 'team_place_offered');
  elsif new.status = 'confirmed' then
    perform public.queue_captain_email(new.id, 'team_confirmed');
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
    -- not found: at least 24 hours to send the right transaction ID
    update public.teams set status = 'forming', slot_held_until = greatest(slot_held_until, now() + interval '24 hours')
     where id = pay.team_id and status = 'submitted';
    perform public.queue_captain_email(pay.team_id, 'team_payment_not_found');
  end if;
  return (select status from public.teams where id = pay.team_id);
end;
$$;
revoke all on function public.admin_decide_payment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_payment(uuid, boolean, text) to authenticated;

-- ---------- my teams: a released team stays in view for the captain ----------
create or replace function public.my_teams()
returns table (team_id uuid, team_name text, join_code text, status text, is_captain boolean, my_status text,
               event_name text, category text, starts_on date, price int, payment_number text, slot_held_until timestamptz,
               paid_at timestamptz, payment_status text, ready_problem text, players int, min_players int, max_players int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, case when t.captain_id = auth.uid() then t.join_code end, t.status, t.captain_id = auth.uid(), m.status,
         e.name, c.name, e.starts_on, public.event_price(e.id, now()), e.payment_number, t.slot_held_until, t.paid_at,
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

-- ---------- the email job may send the new emails (rest as in 032) ----------
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed'];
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
