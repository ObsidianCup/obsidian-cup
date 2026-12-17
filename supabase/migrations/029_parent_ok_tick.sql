-- =====================================================================
-- Obsidian Cup — 029: "my parent or guardian agrees" tick (17 Dec 2026)
-- Safe to re-run. Run after 028_player_stories.sql.
--
-- Bangladesh's Personal Data Protection Act 2026 counts everyone under 18 as
-- a child. The full guardian consent (a private link the parent fills in, see
-- docs/legal section 6) comes later, after payments (owner, 17 Dec 2026).
-- Until then, players under 18 tick "my parent or guardian knows about this
-- account and agrees" when they finish their account details.
--
-- * parent_ok_at: when the player ticked it. The player can set it once;
--   the database always stores the real time, and it cannot be taken back
--   or changed by the player (only by deleting the account).
-- * This is the player's own statement, not guardian consent:
--   guardian_consent_at stays the only thing that unlocks under-13 details,
--   ID checks and team entries.
-- =====================================================================

alter table public.profiles add column if not exists parent_ok_at timestamptz;

grant update (parent_ok_at) on public.profiles to authenticated;

create or replace function public.parent_ok_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.parent_ok_at is not null then
    new.parent_ok_at := old.parent_ok_at;          -- once set, it stays
  elsif new.parent_ok_at is not null then
    new.parent_ok_at := now();                     -- the real time, never a chosen one
  end if;
  return new;
end $$;

revoke all on function public.parent_ok_guard() from public, anon, authenticated;

drop trigger if exists profiles_parent_ok_guard on public.profiles;
create trigger profiles_parent_ok_guard
  before update of parent_ok_at on public.profiles
  for each row execute function public.parent_ok_guard();
