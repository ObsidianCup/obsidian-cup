-- =====================================================================
-- Obsidian Cup — 030: every profile photo is checked by an organiser
-- Safe to re-run. Run after 029_parent_ok_tick.sql.
--
-- The problem (owner, 18 Dec 2026): a player's profile photo never reached
-- "Waiting for you". The "New photos" list (019) only showed players whose ID
-- was already checked. A photo added at sign-up, before the ID check, was only
-- seen inside the ID check, so until the player sent an ID nobody looked at it.
--
-- * "New photos" now lists every photo that is not approved yet, checked ID
--   or not (players whose ID check is waiting are left out: the photo is
--   shown and approved there).
-- * Any new photo needs approval again (photo_ok goes back to false).
-- * Organisers can ask for a new photo: the photo is removed, and the
--   player's account says the organisers asked for a new one (photo_redo_at).
--   Uploading a new photo clears the note and puts it in "New photos".
-- =====================================================================

alter table public.profiles add column if not exists photo_redo_at timestamptz;
-- Not in the players' column grants: only admin_ask_new_photo sets it.

-- A new or removed photo always waits for an organiser again.
create or replace function public.profiles_photo_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.avatar_version is distinct from old.avatar_version then
    -- (organisers and the server may set the approval in the same change)
    if not ((public.is_admin() or auth.uid() is null) and new.photo_ok is distinct from old.photo_ok) then
      new.photo_ok := false;
    end if;
    if new.avatar_version > old.avatar_version then new.photo_redo_at := null; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_photo_review() from public, anon, authenticated;
drop trigger if exists profiles_photo_review on public.profiles;
create trigger profiles_photo_review before update of avatar_version on public.profiles
  for each row execute function public.profiles_photo_review();

-- Photos waiting for approval: every photo not approved yet.
create or replace function public.admin_photo_queue()
returns table (player_id uuid, player_code text, legal_name text, avatar_version int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select p.id, p.player_code, p.legal_name, p.avatar_version from public.profiles p
     where not p.photo_ok and p.avatar_version > 0
       and not exists (select 1 from public.id_submissions s where s.player_id = p.id)
     order by p.updated_at;
end;
$$;
revoke all on function public.admin_photo_queue() from public, anon;
grant execute on function public.admin_photo_queue() to authenticated;

-- The organiser asks for a new photo. The page then deletes the photo file
-- (organisers may delete photos, 019).
create or replace function public.admin_ask_new_photo(p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.profiles set avatar_version = 0, photo_ok = false, photo_redo_at = now() where id = p_player;
end;
$$;
revoke all on function public.admin_ask_new_photo(uuid) from public, anon;
grant execute on function public.admin_ask_new_photo(uuid) to authenticated;
