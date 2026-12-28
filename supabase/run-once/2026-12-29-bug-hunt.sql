-- Obsidian Cup, 29 Dec 2026. One file to run once (safe to run again). It holds 045: what the bug hunt found.
-- It changes no player's own data.

-- =====================================================================
-- Obsidian Cup — 045: what the bug hunt of 29 Dec 2026 found
-- Safe to re-run. Run after 044.
--
-- 1. A team that has paid, or sent a payment, never drops below its minimum: a player cannot be
--    taken out or leave if that leaves too few. Its list locks 5 days before, like a confirmed one.
-- 2. Lists lock at midnight in Dhaka (it was 6 in the morning).
-- 3. Lists lock: the captain can be the one without an ID. Then the vice captain leads the team,
--    or else the player who has been in it longest. A parent's "no" also takes a player off.
-- 4. A payment that still waits for our check is decided before a team can lose its place over IDs.
-- 5. A team that lost its place by mistake can get it back (organiser page).
-- 6. A player whose ID an organiser saw in person never counts as "ID not sent".
-- 7. Under 18 without a parent's yes: that is named first, because it is the next step.
-- 8. Teams still on the waitlist when no place can open any more are told so.
-- 9. Three days before the deadline: a letter to the captain, and to each player with something left to do.
-- 10. An account in a team that has paid cannot be deleted until the captain has replaced the player.
-- 11. Somebody who only asked to join sees nothing of the team's payment or players. Player codes and
--     "needs a parent's yes" are for the captain, the organisers and the player.
-- 12. The bKash number is for the captain of a team that is ready to pay, not for everybody.
-- 13. IDs to check: players whose team has the nearest deadline come first.
-- =====================================================================

alter table public.teams drop constraint if exists teams_release_why_check;
alter table public.teams add constraint teams_release_why_check check (release_why in ('ids', 'full'));

create or replace function public.player_id_sent(p_player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_player and (verified_at is not null or id_seen_at is not null))
      or exists (select 1 from public.id_submissions where player_id = p_player);
$$;
revoke all on function public.player_id_sent(uuid) from public, anon, authenticated;

create or replace function public.team_waits_for_us(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) >= min(c.min_players) and bool_and(p.verified_at is not null or i.player_id is not null) and bool_or(p.verified_at is null)
    from public.teams t join public.event_categories c on c.id = t.category_id
    join public.team_members m on m.team_id = t.id and m.status = 'approved' join public.profiles p on p.id = m.player_id left join public.id_submissions i on i.player_id = p.id
   where t.id = p_team;
$$;
revoke all on function public.team_waits_for_us(uuid) from public, anon, authenticated;

create or replace function public.team_deadline(p_team uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when d.due is not null then least(greatest(d.due, (
           select case when count(*) >= min(c.min_players) and bool_and(p.verified_at is not null or i.player_id is not null) and max(coalesce(p.id_sent_at, p.id_seen_at, p.verified_at)) <= d.due
                       then case when bool_or(p.verified_at is null) then now() else max(p.verified_at) end + interval '24 hours' end
             from public.team_members m join public.profiles p on p.id = m.player_id left join public.id_submissions i on i.player_id = p.id join public.event_categories c on c.id = t.category_id
            where m.team_id = t.id and m.status = 'approved')), public.event_last_pay(e.starts_on)) end
    from public.teams t join public.events e on e.id = t.event_id
   cross join lateral (select coalesce(t.slot_held_until, e.pay_by) as due) d where t.id = p_team;
$$;
revoke all on function public.team_deadline(uuid) from public, anon, authenticated;

create or replace function public.final_list_problem(p_player uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; why text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return 'not_found'; end if;
  if pr.guardian_consent_at is null and public.age_on(pr.date_of_birth, (
       select coalesce(c.age_on, e.starts_on, current_date) from public.event_categories c
         join public.events e on e.id = c.event_id where c.id = p_category)) < 18 then return 'guardian_required'; end if;
  if pr.verified_at is null then return 'id_not_checked'; end if;
  if not pr.photo_ok then return 'photo_not_approved'; end if;
  why := public.eligibility(p_player, p_category);
  return why;
end;
$$;
revoke all on function public.final_list_problem(uuid, uuid) from public, anon, authenticated;

create or replace function public.team_squad_open(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams t join public.events e on e.id = t.event_id where t.id = p_team
     and ((t.status in ('forming', 'waitlist') and t.paid_at is null)
          or (t.status <> 'withdrawn' and e.status in ('open', 'closed') and (e.starts_on is null or (now() at time zone 'Asia/Dhaka')::date < e.starts_on - 5))));
$$;
revoke all on function public.team_squad_open(uuid) from public, anon, authenticated;

create or replace function public.captain_remove(p_team uuid, p_player uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if p_player = tm.captain_id then raise exception 'cannot_remove_captain'; end if;
  if not public.team_squad_open(p_team) and not public.is_admin() then raise exception 'team_locked'; end if;
  if (tm.status in ('submitted', 'confirmed') or tm.paid_at is not null)
     and exists (select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'approved')
     and (select count(*) from public.team_members where team_id = p_team and status = 'approved')
         <= (select c.min_players from public.event_categories c where c.id = tm.category_id) then
    raise exception 'squad_at_minimum';
  end if;
  update public.team_members set status = 'removed', decided_at = now(), jersey_number = null, special = false
   where team_id = p_team and player_id = p_player and status in ('requested', 'approved');
end;
$$;
revoke all on function public.captain_remove(uuid, uuid) from public, anon;
grant execute on function public.captain_remove(uuid, uuid) to authenticated;

create or replace function public.leave_team(p_team uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.captain_id = auth.uid() then raise exception 'captain_cannot_leave'; end if;
  if tm.status not in ('forming', 'submitted', 'waitlist') then raise exception 'team_locked'; end if;
  -- a team that has paid keeps its minimum: the captain finds somebody else first
  if (tm.status = 'submitted' or tm.paid_at is not null)
     and exists (select 1 from public.team_members where team_id = p_team and player_id = auth.uid() and status = 'approved') then
    if not public.team_squad_open(p_team) then raise exception 'team_locked'; end if;
    if (select count(*) from public.team_members where team_id = p_team and status = 'approved')
       <= (select c.min_players from public.event_categories c where c.id = tm.category_id) then raise exception 'team_needs_you'; end if;
  end if;
  update public.team_members set status = 'left', decided_at = now(), jersey_number = null, special = false
   where team_id = p_team and player_id = auth.uid() and status in ('requested', 'approved');
end;
$$;
revoke all on function public.leave_team(uuid) from public, anon;
grant execute on function public.leave_team(uuid) to authenticated;

create or replace function public.request_account_deletion(p_confirm text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  me public.profiles;
  age numeric;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'confirm_word'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if me.id is null then raise exception 'not_logged_in'; end if;
  if me.deletion_requested_at is not null then
    return me.deletion_requested_at + interval '14 days';
  end if;

  age := public.login_age_minutes();
  if age is null or age > 15 then raise exception 'login_again'; end if;

  if exists (select 1 from public.teams t join public.events e on e.id = t.event_id
             where t.captain_id = me.id and t.status <> 'withdrawn' and e.status <> 'done') then
    raise exception 'captain_of_active_team';
  end if;
  if exists (select 1 from public.team_members m
             join public.teams t on t.id = m.team_id
             join public.events e on e.id = m.event_id
             where m.player_id = me.id and m.status = 'approved'
               and t.status <> 'withdrawn' and e.status <> 'done'
               and (e.status = 'closed' or t.status in ('submitted', 'confirmed') or t.paid_at is not null)) then
    raise exception 'on_team_after_deadline';
  end if;

  -- Before the deadline a player may leave a team, so leave it now.
  update public.team_members m set status = 'left', decided_at = now()
  from public.events e
  where e.id = m.event_id and m.player_id = me.id
    and m.status in ('requested', 'approved') and e.status in ('draft', 'open');

  update public.profiles set deletion_requested_at = now() where id = me.id;
  if me.email is not null then
    insert into public.email_queue (to_email, template, lang, data)
    values (me.email, 'deletion_requested', me.language,
            jsonb_build_object('name', coalesce(me.display_name, me.legal_name),
                               'delete_on', to_char((now() + interval '14 days') at time zone 'Asia/Dhaka', 'FMDD Month YYYY')));
  end if;
  return now() + interval '14 days';
end;
$$;
revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;

create or replace function public.teams_status_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'withdrawn' then
    if new.released_at is not null then perform public.queue_team_email(new.id, case new.release_why when 'ids' then 'team_lost_ids' when 'full' then 'team_no_place' else 'team_released' end); end if;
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

-- the place of a team that lost it over IDs goes back to it: only an organiser, after a mistake
create or replace function public.admin_restore_team(p_team uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.status <> 'withdrawn' or tm.release_why is distinct from 'ids' or tm.released_at is null or tm.paid_at is null then raise exception 'not_released'; end if;
  if exists (select 1 from public.team_members where category_id = tm.category_id and player_id = tm.captain_id and status in ('requested', 'approved')) then
    raise exception 'captain_in_other_team';
  end if;
  if exists (select 1 from public.teams where category_id = tm.category_id and id <> tm.id and status <> 'withdrawn' and lower(trim(name)) = lower(trim(tm.name))) then
    raise exception 'team_name_taken';
  end if;
  update public.teams set status = 'submitted', released_at = null, release_why = null where id = p_team;
  -- everybody who was still in it
  update public.team_members m set status = 'approved'
   where m.team_id = p_team and m.status = 'left' and m.decided_at = tm.released_at
     and not exists (select 1 from public.team_members o where o.category_id = m.category_id and o.player_id = m.player_id
                      and o.team_id <> m.team_id and o.status in ('requested', 'approved'));
  update public.profiles set id_redo_at = now() where id in (select player_id from public.team_members where team_id = p_team and status = 'approved')
     and verified_at is null;   -- 24 hours to send the ID
  perform public.confirm_ready_teams();
  return (select status from public.teams where id = p_team);
end;
$$;
revoke all on function public.admin_restore_team(uuid) from public, anon;
grant execute on function public.admin_restore_team(uuid) to authenticated;

-- cannot play when the lists lock: no ID with us (24 hours after we asked for it again), or no parent's yes
create or replace function public.player_off_list(p_player uuid, p_category uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (not public.player_id_sent(p.id) and coalesce(p.id_redo_at <= now() - interval '24 hours', true))
      or public.final_list_problem(p.id, p_category) is not distinct from 'guardian_required'
    from public.profiles p where p.id = p_player;
$$;
revoke all on function public.player_off_list(uuid, uuid) from public, anon, authenticated;

create or replace function public.release_unpaid_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0; gone int; lead uuid; cat record;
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
  for r in select t.id, t.category_id, t.captain_id, t.vice_id from public.teams t join public.events e on e.id = t.event_id
            where (t.paid_at is not null or t.status = 'confirmed') and t.status <> 'withdrawn' and e.status in ('open', 'closed')
              and now() > public.event_last_pay(e.starts_on) and now() < (e.starts_on::timestamp at time zone 'Asia/Dhaka')
              and exists (select 1 from public.team_members m where m.team_id = t.id and m.status = 'approved' and public.player_off_list(m.player_id, t.category_id)) loop
    if (select count(*) from public.team_members m where m.team_id = r.id and m.status = 'approved' and not public.player_off_list(m.player_id, r.category_id))
       < (select min_players from public.event_categories where id = r.category_id) then
      -- somebody still has time to send an ID again: decide after that
      continue when exists (select 1 from public.team_members m join public.profiles p on p.id = m.player_id
                             where m.team_id = r.id and m.status = 'approved' and not public.player_id_sent(p.id) and p.id_redo_at > now() - interval '24 hours');
      update public.teams set status = 'withdrawn', released_at = now(), release_why = 'ids' where id = r.id;
      n := n + 1;
      continue;
    end if;
    select count(*) into gone from public.team_members m where m.team_id = r.id and m.status = 'approved' and public.player_off_list(m.player_id, r.category_id);
    perform public.queue_team_note(r.id, 'team_ids_off', gone);
    update public.team_members m set status = 'removed', decided_at = now(), jersey_number = null, special = false
     where m.team_id = r.id and m.status = 'approved' and public.player_off_list(m.player_id, r.category_id);
    if not exists (select 1 from public.team_members m where m.team_id = r.id and m.player_id = r.captain_id and m.status = 'approved') then
      select m.player_id into lead from public.team_members m where m.team_id = r.id and m.status = 'approved'
       order by (m.player_id = r.vice_id) desc nulls last, m.requested_at, m.player_id limit 1;
      update public.teams set captain_id = lead, vice_id = nullif(r.vice_id, lead) where id = r.id;
      perform public.queue_team_note(r.id, 'team_new_captain');
    end if;
  end loop;
  -- the last offers have run out: teams still waiting are told that no place opened
  for r in select t.id from public.teams t join public.events e on e.id = t.event_id
            where t.status = 'waitlist' and now() > public.event_last_pay(e.starts_on) + interval '2 days' loop
    update public.teams set status = 'withdrawn', released_at = now(), release_why = 'full' where id = r.id;
    n := n + 1;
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

create or replace function public.queue_team_note(p_team uuid, p_template text, p_n int default null)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.email_queue (to_email, template, lang, data)
  select p.email, p_template, coalesce(p.language, 'en'),
         jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', t.name, 'category', c.name, 'event', e.id, 'event_name', e.name,
                            'n', p_n, 'min', c.min_players, 'until', public.team_deadline(t.id), 'captain', (select coalesce(x.display_name, x.legal_name) from public.profiles x where x.id = t.captain_id), 'lock', to_char(e.starts_on - 5, 'YYYY-MM-DD'))
    from public.teams t
    join public.event_categories c on c.id = t.category_id
    join public.events e on e.id = t.event_id
    join public.profiles p on p.id = t.captain_id
      or (p.id = t.vice_id and exists (select 1 from public.team_members m where m.team_id = t.id and m.player_id = p.id and m.status = 'approved'))
   where t.id = p_team and p.email is not null;
$$;
revoke all on function public.queue_team_note(uuid, text, int) from public, anon, authenticated;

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

  -- three days before the deadline: what is still missing, to the captain and to each player it is about
  for r in select t.id, t.name, t.category_id, e.id as ev, e.name as ev_name, public.team_deadline(t.id) as due from public.teams t join public.events e on e.id = t.event_id
            where t.status = 'forming' and t.paid_at is null and e.status = 'open' and public.team_pay_problem(t.id) is not null and public.team_waits_for_us(t.id) is not true
              and public.team_deadline(t.id) between now() + interval '1 day' and now() + interval '3 days' loop
    if public.notice_once('team_finish', concat_ws(':', r.id, (r.due at time zone 'Asia/Dhaka')::date)) then
      insert into public.email_queue (to_email, template, lang, data)
      select p.email, 'player_finish', coalesce(p.language, 'en'), jsonb_build_object('name', coalesce(p.display_name, p.legal_name), 'team', r.name, 'event', r.ev, 'event_name', r.ev_name, 'until', r.due,
               'why', case when public.final_list_problem(p.id, r.category_id) = 'id_not_checked' and p.avatar_version = 0 then 'photo_not_approved' else public.final_list_problem(p.id, r.category_id) end)
        from public.team_members m join public.profiles p on p.id = m.player_id
       where m.team_id = r.id and m.status = 'approved' and p.email is not null and p.deletion_requested_at is null
         and (public.final_list_problem(p.id, r.category_id) in ('guardian_required', 'level_missing') or (public.final_list_problem(p.id, r.category_id) = 'id_not_checked' and not public.player_id_sent(p.id))
              or (public.final_list_problem(p.id, r.category_id) = 'photo_not_approved' and p.avatar_version = 0));
      perform public.queue_team_note(r.id, 'team_finish', (select count(*)::int from public.team_members m where m.team_id = r.id and m.status = 'approved' and public.final_list_problem(m.player_id, r.category_id) is not null));
      n := n + 1;
    end if;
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

create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_waitlisted', 'team_lost_ids', 'team_ids_off', 'team_no_place', 'team_new_captain', 'team_finish', 'player_finish', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice', 'id_seen',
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

-- in the team: said yes to by the captain (asking to join is not enough)
create or replace function public.in_team(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members m where m.team_id = p_team and m.player_id = auth.uid() and m.status = 'approved')
      or exists (select 1 from public.teams t where t.id = p_team and t.captain_id = auth.uid());
$$;
revoke all on function public.in_team(uuid) from public, anon;
grant execute on function public.in_team(uuid) to authenticated;

drop policy if exists "team payments: team or admin" on public.team_payments;
create policy "team payments: team or admin" on public.team_payments for select to authenticated
  using ((select public.is_admin()) or public.in_team(team_id));

create or replace function public.team_roster(p_team uuid)
returns table (player_id uuid, name text, player_code text, positions jsonb, status text,
               jersey_number smallint, special boolean, eligible boolean, problem text,
               guardian_needed boolean)
language sql stable security definer set search_path = '' as $$
  select m.player_id, coalesce(p.display_name, p.legal_name),
         case when t.captain_id = auth.uid() or public.is_admin() or m.player_id = auth.uid() then p.player_code end, p.positions, m.status,
         m.jersey_number, m.special,
         public.eligibility(m.player_id, t.category_id) is null,
         case when t.captain_id = auth.uid() or public.is_admin() or m.player_id = auth.uid()
              -- a reason the player can never fix comes before "ID not checked"
              then coalesce(public.eligibility(m.player_id, t.category_id), public.final_list_problem(m.player_id, t.category_id)) end,
         case when t.captain_id = auth.uid() or public.is_admin() or m.player_id = auth.uid() then (public.age_on(p.date_of_birth, coalesce(c.age_on, e.starts_on, current_date)) < 18 and p.guardian_consent_at is null) end
    from public.teams t
    join public.event_categories c on c.id = t.category_id
    join public.events e on e.id = t.event_id
    join public.team_members m on m.team_id = t.id
    join public.profiles p on p.id = m.player_id
   where t.id = p_team
     and m.status in ('requested', 'approved')
     and (t.captain_id = auth.uid() or public.is_admin()
          or (m.status = 'approved' and public.in_team(t.id)))
   order by m.status desc, coalesce(p.display_name, p.legal_name);
$$;

create or replace function public.team_ids_missing(p_team uuid)
returns table (player_id uuid) language sql stable security definer set search_path = '' as $$
  select m.player_id from public.team_members m join public.teams t on t.id = m.team_id
   where m.team_id = p_team and m.status = 'approved' and not public.player_id_sent(m.player_id)
     and (t.captain_id = auth.uid() or public.is_admin() or public.in_team(t.id));
$$;

create or replace function public.my_teams()
returns table (team_id uuid, team_name text, join_code text, status text, is_captain boolean, my_status text,
               event_name text, category text, starts_on date, price int, payment_number text, slot_held_until timestamptz,
               paid_at timestamptz, payment_status text, ready_problem text, players int, min_players int, max_players int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, case when t.captain_id = auth.uid() then t.join_code end, t.status, t.captain_id = auth.uid(), m.status,
         e.name, c.name, e.starts_on, public.team_price(t.id),
         case when t.captain_id = auth.uid() and t.paid_at is null and t.status <> 'withdrawn' and public.team_pay_problem(t.id) is null then e.payment_number end,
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

create or replace function public.open_categories()
returns table (category_id uuid, event_id uuid, event_name text, sport text, starts_on date, ends_on date, venue text,
               category text, gender text, min_age int, max_age int, levels text[], min_players int, max_players int,
               price int, payment_number text, team_slots int, places_left int, registration_closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, e.id, e.name, e.sport, e.starts_on, e.ends_on, e.venue, c.name, c.gender, c.min_age, c.max_age,
         public.category_levels(c), c.min_players, c.max_players,
         coalesce(c.fee_bdt, public.event_price(e.id, now())) + public.late_charge(least(e.pay_by, public.event_last_pay(e.starts_on)), e.late_fee_per_day, 10000, now()), null::text,
         c.team_slots, case when c.team_slots is null then null else greatest(c.team_slots - public.category_teams_holding(c.id), 0) end,
         e.registration_closes_at
    from public.events e join public.event_categories c on c.event_id = e.id
   where public.team_start_open(e.id)
   order by e.starts_on, c.name;
$$;

create or replace function public.admin_id_queue()
returns table (player_id uuid, player_code text, legal_name text, date_of_birth date, gender text,
               id_type text, id_number text, photo_count int, avatar_version int, submitted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select s.player_id, p.player_code, p.legal_name, p.date_of_birth, p.gender,
           s.id_type, s.id_number, s.photo_count, p.avatar_version, s.submitted_at
      from public.id_submissions s join public.profiles p on p.id = s.player_id
     order by (select min(public.team_deadline(t.id)) from public.team_members m join public.teams t on t.id = m.team_id
                where m.player_id = s.player_id and m.status = 'approved' and t.status in ('forming', 'submitted', 'waitlist') and public.team_deadline(t.id) > now()) nulls last, s.submitted_at;
end;
$$;

revoke select on public.events from anon;
grant select (id, slug, name, sport, starts_on, ends_on, venue, registration_opens_at, registration_closes_at, status) on public.events to anon;

notify pgrst, 'reload schema';

select case when to_regprocedure('public.admin_restore_team(uuid)') is not null and to_regprocedure('public.in_team(uuid)') is not null
             and not has_column_privilege('anon', 'public.events', 'payment_number', 'select')
       then 'done: the bug hunt fixes are in' else 'something is missing' end as result;
