-- =====================================================================
-- Obsidian Cup — 025: a player may play two categories in one event
-- Safe to re-run. Run after 024_history_s4_sixth_girls_team.sql.
--
-- Owner, 30 Nov 2026 (Rules page): a player may play in two categories of the
-- same tournament if the matches do not clash, but for only one team in each
-- category (e.g. U19 boys and boys open age). Until now the database allowed
-- one team per event. Clashes are checked by the organisers when they make
-- the schedule.
-- Also: Silhoutte is spelled Silhouette, as in the owner's notebook.
-- =====================================================================

alter table public.team_members add column if not exists category_id uuid references public.event_categories(id) on delete cascade;
update public.team_members m set category_id = t.category_id
  from public.teams t where t.id = m.team_id and m.category_id is distinct from t.category_id;

-- the category always comes from the team, never from the player
create or replace function public.team_members_category()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select t.category_id into new.category_id from public.teams t where t.id = new.team_id;
  return new;
end;
$$;
drop trigger if exists team_members_category on public.team_members;
create trigger team_members_category before insert or update of team_id, category_id on public.team_members
  for each row execute function public.team_members_category();

drop index if exists public.one_team_per_event;
create unique index if not exists one_team_per_category on public.team_members (category_id, player_id)
  where status in ('requested', 'approved');

create or replace function public.create_team(p_captain_code text, p_team_name text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  cc public.captain_codes; cat public.event_categories; t uuid; why text; jc text;
  v_code text := upper(regexp_replace(coalesce(p_captain_code, ''), '\s', '', 'g'));
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into cc from public.captain_codes c where c.code = v_code for update;
  if cc.code is null or cc.used_at is not null or cc.expires_at < now() then raise exception 'captain_code_invalid'; end if;
  select * into cat from public.event_categories where id = cc.category_id;
  if not public.registration_open(cat.event_id) then raise exception 'registration_closed'; end if;
  if cat.team_slots is not null and (select count(*) from public.teams where category_id = cat.id and status <> 'withdrawn') >= cat.team_slots then
    raise exception 'category_full';
  end if;
  why := public.eligibility(auth.uid(), cat.id);
  if why is not null then raise exception 'not_eligible_%', why; end if;
  -- one team per category; a second category in the same event is fine (025)
  if exists (select 1 from public.team_members where category_id = cat.id and player_id = auth.uid() and status in ('requested', 'approved')) then
    raise exception 'already_in_team';
  end if;
  loop
    jc := 'T-' || public.random_code(6);
    exit when not exists (select 1 from public.teams where join_code = jc);
  end loop;
  insert into public.teams (category_id, event_id, name, captain_id, join_code)
  values (cat.id, cat.event_id, trim(p_team_name), auth.uid(), jc) returning id into t;
  insert into public.team_members (team_id, player_id, event_id, status, decided_at)
  values (t, auth.uid(), cat.event_id, 'approved', now());
  update public.captain_codes c set used_by = auth.uid(), used_at = now() where c.code = cc.code;
  return t;
exception when unique_violation then
  raise exception 'team_name_taken';
end;
$$;

-- Spelling (owner's notebook, 30 Nov 2026): Silhoutte -> Silhouette
update public.history_teams set name = 'Silhouette' where name = 'Silhoutte'
  and not exists (select 1 from public.history_teams h2 where h2.season_key = history_teams.season_key
                  and h2.category = history_teams.category and h2.name = 'Silhouette');
delete from public.history_teams where name = 'Silhoutte';
update public.player_history set team_name = 'Silhouette' where team_name = 'Silhoutte';
