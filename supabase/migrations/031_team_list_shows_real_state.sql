-- =====================================================================
-- Obsidian Cup — 031: the team list says who is really ready
-- Safe to re-run. Run after 030_every_photo_checked.sql.
--
-- Found in the Season 5 practice run (23 Dec 2026):
-- * The captain's squad list said "Ready" for players whose ID was not checked
--   or whose photo was not approved: it only looked at age, category and level.
--   The team then stayed unconfirmed and nothing on the page said why. The list
--   now uses the same check as the confirmation (final_list_problem, 019).
-- * A player the captain had removed could press "Join the team" again, was told
--   the request was sent, but nothing reached the captain. Now it does; the
--   captain still has to accept.
-- =====================================================================

create or replace function public.team_roster(p_team uuid)
returns table (player_id uuid, name text, player_code text, positions jsonb, status text,
               jersey_number smallint, special boolean, eligible boolean, problem text,
               guardian_needed boolean)
language sql stable security definer set search_path = '' as $$
  select m.player_id, coalesce(p.display_name, p.legal_name), p.player_code, p.positions, m.status,
         m.jersey_number, m.special,
         public.eligibility(m.player_id, t.category_id) is null,
         case when t.captain_id = auth.uid() or public.is_admin() or m.player_id = auth.uid()
              -- a reason the player can never fix comes before "ID not checked"
              then coalesce(public.eligibility(m.player_id, t.category_id), public.final_list_problem(m.player_id, t.category_id)) end,
         (public.age_on(p.date_of_birth, coalesce(c.age_on, e.starts_on, current_date)) < 18 and p.guardian_consent_at is null)
    from public.teams t
    join public.event_categories c on c.id = t.category_id
    join public.events e on e.id = t.event_id
    join public.team_members m on m.team_id = t.id
    join public.profiles p on p.id = m.player_id
   where t.id = p_team
     and m.status in ('requested', 'approved')
     and (t.captain_id = auth.uid() or public.is_admin()
          or (m.status = 'approved' and public.is_team_member(t.id)))
   order by m.status desc, coalesce(p.display_name, p.legal_name);
$$;
revoke all on function public.team_roster(uuid) from public, anon;
grant execute on function public.team_roster(uuid) to authenticated;

create or replace function public.request_join(p_join_code text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; why text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into tm from public.teams where join_code = upper(trim(coalesce(p_join_code, '')));
  if tm.id is null or tm.status = 'withdrawn' then raise exception 'join_code_invalid'; end if;
  if not public.registration_open(tm.event_id) then raise exception 'registration_closed'; end if;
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
