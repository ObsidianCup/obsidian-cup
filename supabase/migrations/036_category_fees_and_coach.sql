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
