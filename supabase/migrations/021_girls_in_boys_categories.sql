-- =====================================================================
-- Obsidian Cup — 021: girls may play in boys' categories
-- Safe to re-run. Run after 020_history_lists_update.sql.
--
-- Owner, 30 Nov 2026: "for boys U19 and all age, females are allowed to
-- participate as long as the criteria are met. We try to promote inclusion."
-- (Season 4 had girls in U19 teams.) Girls' categories stay girls only.
-- Everything else in eligibility() is exactly as in 019.
-- =====================================================================

create or replace function public.eligibility(p_player uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.profiles; cat public.event_categories; ev public.events; age int; on_day date; lvl text;
begin
  select * into pr from public.profiles where id = p_player;
  select * into cat from public.event_categories where id = p_category;
  select * into ev from public.events where id = cat.event_id;
  if pr.id is null or cat.id is null then return 'not_found'; end if;
  if coalesce(trim(pr.legal_name), '') = '' or pr.date_of_birth is null or pr.gender is null then return 'profile_incomplete'; end if;
  -- Girls' categories are for girls only. Boys' categories are open: girls may
  -- play in them too, under the same age and level rules (owner, 30 Nov 2026).
  if cat.gender = 'female' and pr.gender <> 'female' then return 'gender'; end if;
  on_day := coalesce(cat.age_on, ev.starts_on, current_date);
  age := public.age_on(pr.date_of_birth, on_day);
  if cat.min_age is not null and age < cat.min_age then return 'too_young'; end if;
  if cat.max_age is not null and age > cat.max_age then return 'too_old'; end if;
  if age < 13 and pr.guardian_consent_at is null then return 'guardian_required'; end if;
  if pr.banned_until is not null and pr.banned_until >= on_day then return 'banned'; end if;
  lvl := public.level_calc(p_player, on_day);
  if lvl is null then return 'level_missing'; end if;
  if lvl = 'not_allowed' then return 'level_not_allowed'; end if;
  if not (lvl = any (public.category_levels(cat))) then return 'level'; end if;
  if pr.lvl_bksp = 'current' and not coalesce(cat.bksp_students_ok, cat.max_age is null) then return 'bksp'; end if;
  return null;
end;
$$;
revoke all on function public.eligibility(uuid, uuid) from public, anon, authenticated;
