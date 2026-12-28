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
