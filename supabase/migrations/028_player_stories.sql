-- =====================================================================
-- Obsidian Cup — 028: player stories (14 Dec 2026)
-- Safe to re-run. Run after 027_levels_only_main_national_and_service.sql.
--
-- The "Tell us about your time at Obsidian Cup" form on the Player stories page
-- used to open the visitor's email app, which fails on many phones. Now the form
-- saves the story here instead.
--
-- * Anyone can SEND a story (insert only). Nobody but an organiser can READ one.
-- * Organisers (signed in with the two-step code, see 006) see them on the
--   organiser page under "Waiting for you" -> "Stories", and can remove them.
-- * Limits against junk: short fields, at most 40 stories an hour site-wide.
-- =====================================================================

create table if not exists public.player_stories (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text check (name is null or char_length(name) <= 120),
  email       text check (email is null or (char_length(email) <= 200 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')),
  tournament  text not null check (char_length(tournament) between 1 and 120),
  message     text not null check (char_length(message) between 20 and 4000)
);

alter table public.player_stories enable row level security;

revoke all on public.player_stories from anon, authenticated;
grant insert (name, email, tournament, message) on public.player_stories to anon, authenticated;
grant select, delete on public.player_stories to authenticated;

drop policy if exists "anyone can send a story" on public.player_stories;
create policy "anyone can send a story" on public.player_stories
  for insert to anon, authenticated with check (true);

drop policy if exists "organisers read stories" on public.player_stories;
create policy "organisers read stories" on public.player_stories
  for select to authenticated using (public.is_admin());

drop policy if exists "organisers remove stories" on public.player_stories;
create policy "organisers remove stories" on public.player_stories
  for delete to authenticated using (public.is_admin());

-- At most 40 new stories an hour, so a bot cannot flood the table.
create or replace function public.player_stories_limit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.player_stories
      where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Too many stories right now. Try again in an hour.'
      using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end;
$$;
revoke all on function public.player_stories_limit() from public, anon, authenticated;

drop trigger if exists player_stories_limit on public.player_stories;
create trigger player_stories_limit before insert on public.player_stories
  for each row execute function public.player_stories_limit();
