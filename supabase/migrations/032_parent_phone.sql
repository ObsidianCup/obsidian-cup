-- =====================================================================
-- Obsidian Cup — 032: under 18, an organiser phones a parent (24 Dec 2026)
-- Safe to re-run. Run after 031_team_list_shows_real_state.sql.
--
-- Until now nothing could set profiles.guardian_consent_at, so a player under
-- 18 could never send an ID and a team with one of them was never confirmed.
-- Kept simple on purpose (owner, 24 Dec 2026):
-- * With the ID, a player of 13 to 17 also gives a parent's name and phone.
-- * The organiser phones the parent and presses one button. Only then can the
--   ID be approved, so a checked under-18 player always has a parent's yes.
-- * Under 13 nothing can be sent first: a parent contacts the organisers, who
--   write down the name and phone themselves.
-- =====================================================================

create table if not exists public.guardian_contacts (
  id bigint generated always as identity primary key,
  player_id uuid unique references public.profiles (id) on delete set null,   -- the record outlives the account (6 years, Privacy Notice)
  player_name text not null,
  guardian_name text not null check (char_length(guardian_name) between 3 and 120),
  phone text not null check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  added_at timestamptz not null default now(),
  agreed_at timestamptz,                    -- the parent said yes on the phone
  agreed_by uuid references auth.users (id) on delete set null,
  withdrawn_at timestamptz
);
alter table public.guardian_contacts enable row level security;
revoke all on public.guardian_contacts from public, anon, authenticated;
grant select on public.guardian_contacts to authenticated;
drop policy if exists "guardian_contacts: own or admin" on public.guardian_contacts;
create policy "guardian_contacts: own or admin" on public.guardian_contacts for select to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()));

-- The player gives (or corrects) the parent's name and phone, until the parent has agreed.
create or replace function public.set_my_parent(p_name text, p_phone text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare pr public.profiles; nm text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select * into pr from public.profiles where id = auth.uid();
  if pr.id is null then raise exception 'not_logged_in'; end if;
  if pr.guardian_consent_at is not null then return; end if;
  if pr.date_of_birth is null or public.age_on(pr.date_of_birth) >= 18 or public.age_on(pr.date_of_birth) < 13 then
    raise exception 'parent_not_needed';
  end if;
  if char_length(nm) not between 3 and 120 then raise exception 'parent_name_required'; end if;
  if p_phone is null or p_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'parent_phone_invalid'; end if;
  if right(regexp_replace(p_phone, '\D', '', 'g'), 10) = right(regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g'), 10) then
    raise exception 'parent_phone_own';
  end if;
  insert into public.guardian_contacts (player_id, player_name, guardian_name, phone)
  values (pr.id, coalesce(pr.legal_name, ''), nm, p_phone)
  on conflict (player_id) do update set player_name = excluded.player_name, guardian_name = excluded.guardian_name,
                                        phone = excluded.phone, added_at = now();
end;
$$;
revoke all on function public.set_my_parent(text, text) from public, anon;
grant execute on function public.set_my_parent(text, text) to authenticated;

-- Same as 019, but from 13 a parent's name and phone are enough to send the ID.
create or replace function public.may_send_id()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.verified_at is null and p.date_of_birth is not null
       and (public.age_on(p.date_of_birth) >= 18 or p.guardian_consent_at is not null
            or (public.age_on(p.date_of_birth) >= 13
                and exists (select 1 from public.guardian_contacts g where g.player_id = p.id)))
  );
$$;
revoke all on function public.may_send_id() from public, anon;
grant execute on function public.may_send_id() to authenticated;

-- The organiser has phoned the parent, who agrees.
create or replace function public.admin_parent_agreed(p_player uuid, p_name text, p_phone text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare pr public.profiles; nm text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then raise exception 'not_found'; end if;
  if char_length(nm) not between 3 and 120 then raise exception 'parent_name_required'; end if;
  if p_phone is null or p_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'parent_phone_invalid'; end if;
  insert into public.guardian_contacts (player_id, player_name, guardian_name, phone, agreed_at, agreed_by)
  values (pr.id, coalesce(pr.legal_name, ''), nm, p_phone, now(), auth.uid())
  on conflict (player_id) do update set player_name = excluded.player_name, guardian_name = excluded.guardian_name,
    phone = excluded.phone, agreed_at = now(), agreed_by = auth.uid(), withdrawn_at = null;
  update public.profiles set guardian_consent_at = now() where id = p_player;
end;
$$;
revoke all on function public.admin_parent_agreed(uuid, text, text) from public, anon;
grant execute on function public.admin_parent_agreed(uuid, text, text) to authenticated;

-- The parent changed their mind: not cleared to play any more, and an ID waiting for a
-- check goes. Under 13, the details that needed the parent's yes go too.
create or replace function public.admin_parent_withdrew(p_player uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.guardian_contacts set withdrawn_at = now(), agreed_at = null where player_id = p_player;
  delete from public.id_submissions where player_id = p_player;
  update public.profiles
     set phone = null, school_club = null, instagram = null, emergency_name = null, emergency_relationship = null,
         emergency_phone = null, positions = '{}'::jsonb, height_cm = null, weight_kg = null, standing_reach_cm = null,
         vertical_jump_cm = null, dominant_hand = null, dominant_foot = null, playing_level = null, playing_since = null,
         preferred_jersey = null, shirt_size = null, bio = null, show_sport_stats = false, school = null, college = null,
         clubs = '{}', avatar_version = 0, photo_ok = false, media_feature = false, guardian_consent_at = null
   where id = p_player and public.age_on(date_of_birth) < 13;
  update public.profiles set guardian_consent_at = null where id = p_player and guardian_consent_at is not null;
end;
$$;
revoke all on function public.admin_parent_withdrew(uuid) from public, anon;
grant execute on function public.admin_parent_withdrew(uuid) to authenticated;

-- An ID that shows an age under 18 is approved only after the parent's yes.
create or replace function public.profiles_check_needs_parent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.verified_at is not null and old.verified_at is null
     and public.age_on(new.date_of_birth) < 18 and new.guardian_consent_at is null then
    raise exception 'parent_call_first' using hint = 'This player is under 18. Call the parent first.';
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_check_needs_parent() from public, anon, authenticated;
drop trigger if exists profiles_check_needs_parent on public.profiles;
create trigger profiles_check_needs_parent before update of verified_at on public.profiles
  for each row execute function public.profiles_check_needs_parent();

-- Same as 019, plus: a checked player under 18 whose parent withdrew is not ready.
create or replace function public.final_list_problem(p_player uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; why text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return 'not_found'; end if;
  if pr.verified_at is null then return 'id_not_checked'; end if;
  if pr.guardian_consent_at is null and public.age_on(pr.date_of_birth, (
       select coalesce(c.age_on, e.starts_on, current_date) from public.event_categories c
         join public.events e on e.id = c.event_id where c.id = p_category)) < 18 then return 'guardian_required'; end if;
  if not pr.photo_ok then return 'photo_not_approved'; end if;
  why := public.eligibility(p_player, p_category);
  return why;
end;
$$;
revoke all on function public.final_list_problem(uuid, uuid) from public, anon, authenticated;
