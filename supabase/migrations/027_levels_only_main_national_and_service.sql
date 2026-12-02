-- =====================================================================
-- Obsidian Cup — 027: who is not allowed (owner, 2 Dec 2026)
-- Safe to re-run. Run after 026_team_registration_and_payments.sql.
--
-- Owner: "Make all divisional players allowed till first division. Only national
-- main team not allowed." Then, asked to choose: the main national team AND service
-- teams stay blocked; former players come back 2 years after their last match.
--
-- New rule:
-- * Not allowed: players of Bangladesh's MAIN (senior) national team now, and players
--   of service and department teams (Army, Navy, Air Force, BGB, Police, Ansar & VDP,
--   Fire Service, ...). Also anyone who left one of those less than 2 years ago.
-- * District and divisional: Premier, First and Second Division league players,
--   players in leagues abroad, age-group national team players, district or division
--   team players, BKSP students (current or former), and former main national or
--   service players after the 2 years.
-- * Amateur: everyone else.
--
-- Answers given before this rule (with the old questions) that could now mean
-- something different are unlocked once, so those players answer the new questions:
-- "national team now" (the old question counted any age group) and "played for such
-- a team before" (the old question also counted Premier, First Division and abroad).
-- =====================================================================

create or replace function public.level_calc(p_player uuid, p_on date)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; answers text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return null; end if;
  if pr.lvl_answered_at is not null then
    answers := case
      when pr.lvl_national or pr.lvl_service
        or (pr.lvl_left_on is not null and pr.lvl_left_on > p_on - interval '2 years') then 'not_allowed'
      when pr.lvl_district or pr.lvl_league in ('second', 'first', 'premier') or pr.lvl_abroad
        or pr.lvl_bksp in ('current', 'former') or pr.lvl_left_on is not null then 'district'
      else 'amateur' end;
  end if;
  if answers is null and pr.playing_level is null then return null; end if;
  if public.level_rank(pr.playing_level) > public.level_rank(answers) then return pr.playing_level; end if;
  return coalesce(answers, pr.playing_level);
end;
$$;
revoke all on function public.level_calc(uuid, date) from public, anon, authenticated;

-- Unlock old answers whose meaning changed (once: only answers sent before this rule).
update public.profiles
   set lvl_answered_at = null
 where lvl_answered_at < timestamptz '2026-12-02 12:00:00+00'
   and (lvl_national is true or lvl_left_on is not null);
