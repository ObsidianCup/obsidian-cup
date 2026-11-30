-- =====================================================================
-- Obsidian Cup — 019: playing levels, ID check, "played before" history
-- Safe to re-run. Run after 018_email_kick.sql.
--
-- Owner's decisions, 30 Nov 2026 (docs/NEXT-BUILD-PLAN.md, section 8; Rules page):
-- * Levels: amateur | district (district and divisional) | not_allowed.
--   Worked out from the player's own answers (asked once, then locked) and
--   the organisers' level, whichever is higher. Players can never lower it.
-- * Boys categories: amateur + district. Girls categories (volleyball and
--   futsal): amateur only, unless the category says otherwise. BKSP students
--   who are still studying cannot play youth categories (any category with a
--   maximum age), unless the category says otherwise.
-- * Age is counted on the first day of the tournament (event_categories.age_on
--   or events.starts_on), as before.
-- * ID check: the player uploads an ID photo (private bucket "id-docs") and its
--   number; an organiser checks it. The number itself is then deleted: only the
--   type of ID, its last 4 characters and a one-way fingerprint stay, so the same
--   ID can never be used for a second account. After the check the name, date of
--   birth, gender and profile photo are locked; a new photo needs an organiser.
-- * Only checked players with an approved photo, who are eligible, can be on a
--   confirmed team. Not even an organiser can confirm a team that is not ready.
-- * "Played before": players claim past seasons, teams and awards from the real
--   lists; everything waits for an organiser. One approved winner per award.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Profile columns
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists lvl_national boolean;          -- plays for a national team now
alter table public.profiles add column if not exists lvl_league text check (lvl_league in ('none', 'second', 'first', 'premier'));
alter table public.profiles add column if not exists lvl_service boolean;           -- service or department team (Army, Police, Ansar, ...)
alter table public.profiles add column if not exists lvl_abroad boolean;            -- professional or semi-professional league abroad
alter table public.profiles add column if not exists lvl_district boolean;          -- ever played for a district or division team
alter table public.profiles add column if not exists lvl_bksp text check (lvl_bksp in ('never', 'current', 'former'));
alter table public.profiles add column if not exists lvl_left_on date;              -- last match for a not-allowed team, if any
alter table public.profiles add column if not exists lvl_answered_at timestamptz;   -- answers given (and locked) at
alter table public.profiles add column if not exists old_level text;                -- what the player picked before 019, for organisers

alter table public.profiles add column if not exists id_type text check (id_type in ('nid', 'passport', 'student_id', 'birth_certificate'));
alter table public.profiles add column if not exists id_last4 text check (id_last4 ~ '^[0-9A-Z]{1,4}$');
alter table public.profiles add column if not exists id_hash text;
alter table public.profiles add column if not exists photo_ok boolean not null default false;
alter table public.profiles add column if not exists banned_until date;
alter table public.profiles add column if not exists banned_reason text check (char_length(banned_reason) <= 300);
alter table public.profiles add column if not exists played_before boolean;
create unique index if not exists profiles_id_hash_unique on public.profiles (id_hash) where id_hash is not null;
-- None of these are in the players' column grants: they change only through the functions below.

-- Old self-chosen levels (new / amateur / club / league / national) were skill
-- guesses, not organiser decisions: keep them for organisers to look at, and
-- let the new answers decide. Organisers set playing_level from now on.
alter table public.profiles drop constraint if exists profiles_playing_level_check;
update public.profiles set old_level = playing_level, playing_level = null
 where playing_level is not null and playing_level not in ('amateur', 'district', 'not_allowed');
alter table public.profiles add constraint profiles_playing_level_check
  check (playing_level in ('amateur', 'district', 'not_allowed'));

-- ---------------------------------------------------------------------
-- 2. Levels
-- ---------------------------------------------------------------------
create or replace function public.level_rank(p_level text)
returns int language sql immutable set search_path = '' as $$
  select case p_level when 'amateur' then 1 when 'district' then 2 when 'not_allowed' then 3 else 0 end;
$$;

-- The level a player has on a given day (null = questions not answered yet).
create or replace function public.level_calc(p_player uuid, p_on date)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; answers text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return null; end if;
  if pr.lvl_answered_at is not null then
    answers := case
      when pr.lvl_national or pr.lvl_service or pr.lvl_abroad or pr.lvl_league in ('first', 'premier')
        or (pr.lvl_left_on is not null and pr.lvl_left_on > p_on - interval '2 years') then 'not_allowed'
      when pr.lvl_district or pr.lvl_league = 'second' or pr.lvl_bksp in ('current', 'former')
        or pr.lvl_left_on is not null then 'district'
      else 'amateur' end;
  end if;
  if answers is null and pr.playing_level is null then return null; end if;
  if public.level_rank(pr.playing_level) > public.level_rank(answers) then return pr.playing_level; end if;
  return coalesce(answers, pr.playing_level);
end;
$$;
revoke all on function public.level_calc(uuid, date) from public, anon, authenticated;

-- The same, for the player themself, organisers or the server.
create or replace function public.level_on(p_player uuid, p_on date default current_date)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not (auth.uid() is null or auth.uid() = p_player or public.is_admin()) then raise exception 'not_allowed'; end if;
  return public.level_calc(p_player, p_on);
end;
$$;
revoke all on function public.level_on(uuid, date) from public, anon;
grant execute on function public.level_on(uuid, date) to authenticated;

create or replace function public.my_level()
returns text language sql stable security definer set search_path = '' as $$
  select public.level_on(auth.uid(), current_date);
$$;
revoke all on function public.my_level() from public, anon;
grant execute on function public.my_level() to authenticated;

-- The player answers once; the answers then lock. "p_true" is the promise
-- that the answers are true (the Rules page says what happens if not).
create or replace function public.answer_level_questions(
  p_national boolean, p_league text, p_service boolean, p_abroad boolean,
  p_district boolean, p_bksp text, p_left_on date, p_true boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  select * into pr from public.profiles where id = auth.uid();
  if pr.lvl_answered_at is not null then
    raise exception 'level_locked' using hint = 'Your answers are locked. Email obsidiancup.official@gmail.com if something changed.';
  end if;
  if pr.date_of_birth is null then raise exception 'dob_required' using hint = 'Add your date of birth first.'; end if;
  if public.age_on(pr.date_of_birth) < 13 and pr.guardian_consent_at is null then
    raise exception 'guardian_required_under_13'
      using hint = 'Players under 13 need a parent or guardian''s consent before adding more details.';
  end if;
  if p_true is not true then raise exception 'promise_required' using hint = 'Confirm that your answers are true.'; end if;
  if p_national is null or p_service is null or p_abroad is null or p_district is null
     or p_league not in ('none', 'second', 'first', 'premier') or p_bksp not in ('never', 'current', 'former') then
    raise exception 'answers_incomplete' using hint = 'Answer every question.';
  end if;
  if p_left_on is not null and (p_left_on > current_date or p_left_on < date '1970-01-01') then
    raise exception 'left_on_invalid' using hint = 'Check the date of your last match for that team.';
  end if;
  perform set_config('oc.allow_level', '1', true);
  update public.profiles
     set lvl_national = p_national, lvl_league = p_league, lvl_service = p_service, lvl_abroad = p_abroad,
         lvl_district = p_district, lvl_bksp = p_bksp, lvl_left_on = p_left_on, lvl_answered_at = now()
   where id = auth.uid();
  return public.level_on(auth.uid(), current_date);
end;
$$;
revoke all on function public.answer_level_questions(boolean, text, boolean, boolean, boolean, text, date, boolean) from public, anon;
grant execute on function public.answer_level_questions(boolean, text, boolean, boolean, boolean, text, date, boolean) to authenticated;

-- Organisers: set the organisers' level (it only ever counts when higher than
-- the answers), unlock the answers so the player can answer again, ban a player.
create or replace function public.admin_set_level(p_player uuid, p_level text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if nullif(p_level, '') is not null and p_level not in ('amateur', 'district', 'not_allowed') then
    raise exception 'bad_level';
  end if;
  update public.profiles set playing_level = nullif(p_level, '') where id = p_player;
end;
$$;
revoke all on function public.admin_set_level(uuid, text) from public, anon;
grant execute on function public.admin_set_level(uuid, text) to authenticated;

create or replace function public.admin_unlock_level_answers(p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.profiles set lvl_answered_at = null where id = p_player;
end;
$$;
revoke all on function public.admin_unlock_level_answers(uuid) from public, anon;
grant execute on function public.admin_unlock_level_answers(uuid) to authenticated;

create or replace function public.admin_ban(p_player uuid, p_until date, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.profiles set banned_until = p_until, banned_reason = case when p_until is null then null else left(p_reason, 300) end
   where id = p_player;
end;
$$;
revoke all on function public.admin_ban(uuid, date, text) from public, anon;
grant execute on function public.admin_ban(uuid, date, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Locks for players (organisers and the server are not limited)
-- ---------------------------------------------------------------------
create or replace function public.profiles_player_limits()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not (public.is_admin() or auth.uid() is null) then
    -- the organisers' level and everything about the ID check: organisers only
    new.playing_level := old.playing_level;
    new.old_level := old.old_level;
    new.id_type := old.id_type; new.id_last4 := old.id_last4; new.id_hash := old.id_hash;
    new.banned_until := old.banned_until; new.banned_reason := old.banned_reason;
    new.verified_at := old.verified_at; new.verified_by := old.verified_by;
    -- level answers: only through answer_level_questions, and only once
    if coalesce(current_setting('oc.allow_level', true), '') <> '1' then
      new.lvl_national := old.lvl_national; new.lvl_league := old.lvl_league; new.lvl_service := old.lvl_service;
      new.lvl_abroad := old.lvl_abroad; new.lvl_district := old.lvl_district; new.lvl_bksp := old.lvl_bksp;
      new.lvl_left_on := old.lvl_left_on; new.lvl_answered_at := old.lvl_answered_at;
    end if;
    -- photo approval: a player can only take it away (to change the photo)
    if new.photo_ok and not old.photo_ok then new.photo_ok := false; end if;
    if coalesce(current_setting('oc.allow_history', true), '') <> '1' then
      new.played_before := old.played_before;
    end if;
    if old.verified_at is not null then
      if new.gender is distinct from old.gender then
        raise exception 'locked_after_verification'
          using hint = 'Your gender is locked after your ID check. Email obsidiancup.official@gmail.com to change it.';
      end if;
      if new.avatar_version is distinct from old.avatar_version and old.photo_ok then
        raise exception 'photo_locked'
          using hint = 'Your photo is locked after your ID check. Tap "Change photo" to ask for a new one.';
      end if;
    end if;
    if cardinality(old.sports) > 0 and cardinality(new.sports) = 0 then
      raise exception 'sports_required' using hint = 'Keep at least one sport.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_player_limits on public.profiles;
create trigger profiles_player_limits before update on public.profiles
  for each row execute function public.profiles_player_limits();

-- A checked player asks to change their photo: the approval is taken away,
-- the new photo can be uploaded, and an organiser approves it again.
create or replace function public.request_photo_change()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  update public.profiles set photo_ok = false where id = auth.uid();
end;
$$;
revoke all on function public.request_photo_change() from public, anon;
grant execute on function public.request_photo_change() to authenticated;

create or replace function public.admin_approve_photo(p_player uuid, p_ok boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.profiles set photo_ok = coalesce(p_ok, false) and avatar_version > 0 where id = p_player;
end;
$$;
revoke all on function public.admin_approve_photo(uuid, boolean) from public, anon;
grant execute on function public.admin_approve_photo(uuid, boolean) to authenticated;

-- Photos: same rule as 010, plus: once checked and approved, the photo stays.
create or replace function public.may_have_avatar()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid()
       and p.date_of_birth is not null
       and (public.age_on(p.date_of_birth) >= 13 or p.guardian_consent_at is not null)
       and not (p.verified_at is not null and p.photo_ok)
  );
$$;
revoke all on function public.may_have_avatar() from public, anon;
grant execute on function public.may_have_avatar() to authenticated;

-- ---------------------------------------------------------------------
-- 4. ID check
-- ---------------------------------------------------------------------
-- A secret that makes the ID fingerprints impossible to guess from outside.
create table if not exists public.private_settings (key text primary key, value text not null);
alter table public.private_settings enable row level security;
revoke all on public.private_settings from public, anon, authenticated;
insert into public.private_settings (key, value)
values ('id_pepper', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

create or replace function public.normalize_id_number(p_number text)
returns text language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p_number, ''), '[^0-9A-Za-z]', '', 'g'));
$$;

create or replace function public.id_fingerprint(p_type text, p_number text)
returns text language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(p_type || ':' || public.normalize_id_number(p_number) || ':' ||
         (select value from public.private_settings where key = 'id_pepper'), 'UTF8')), 'hex');
$$;
revoke all on function public.id_fingerprint(text, text) from public, anon, authenticated;

-- What the player sends for the check. Deleted as soon as an organiser has checked it.
create table if not exists public.id_submissions (
  player_id uuid primary key references public.profiles(id) on delete cascade,
  id_type text not null check (id_type in ('nid', 'passport', 'student_id', 'birth_certificate')),
  id_number text not null check (char_length(id_number) between 5 and 30),
  photo_count int not null default 1 check (photo_count between 1 and 2),   -- 2 = birth certificate + school ID
  submitted_at timestamptz not null default now()
);
alter table public.id_submissions enable row level security;
revoke all on public.id_submissions from anon, authenticated;
grant select on public.id_submissions to authenticated;
drop policy if exists "id submissions: own or admin" on public.id_submissions;
create policy "id submissions: own or admin" on public.id_submissions for select to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()));

-- May this player send an ID? Date of birth entered, 18+ or a guardian's
-- consent, and not checked yet.
create or replace function public.may_send_id()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.verified_at is null and p.date_of_birth is not null
       and (public.age_on(p.date_of_birth) >= 18 or p.guardian_consent_at is not null)
  );
$$;
revoke all on function public.may_send_id() from public, anon;
grant execute on function public.may_send_id() to authenticated;

create or replace function public.send_id_for_check(p_type text, p_number text, p_photos int default 1)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare n text := public.normalize_id_number(p_number);
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if not public.may_send_id() then
    raise exception 'id_not_allowed'
      using hint = 'Add your date of birth first. Players under 18 need a parent or guardian''s consent before sending an ID.';
  end if;
  if p_type not in ('nid', 'passport', 'student_id', 'birth_certificate') then raise exception 'bad_id_type'; end if;
  if p_type = 'birth_certificate' and n !~ '^[0-9]{17}$' then
    raise exception 'brn_17_digits' using hint = 'A birth registration number has 17 digits.';
  end if;
  if p_type = 'nid' and n !~ '^([0-9]{10}|[0-9]{13}|[0-9]{17})$' then
    raise exception 'nid_digits' using hint = 'A national ID number has 10, 13 or 17 digits.';
  end if;
  if char_length(n) < 5 or char_length(n) > 30 then raise exception 'id_number_invalid' using hint = 'Check the ID number.'; end if;
  insert into public.id_submissions (player_id, id_type, id_number, photo_count)
  values (auth.uid(), p_type, n, case when p_type = 'birth_certificate' then 2 else 1 end)
  on conflict (player_id) do update set id_type = excluded.id_type, id_number = excluded.id_number,
                                        photo_count = excluded.photo_count, submitted_at = now();
end;
$$;
revoke all on function public.send_id_for_check(text, text, int) from public, anon;
grant execute on function public.send_id_for_check(text, text, int) to authenticated;

-- The organiser has looked at the ID photo (and, for a birth certificate, the
-- government's birth registration website) and confirms the details as they
-- appear on the ID. The number is deleted; the same ID can never be used again.
create or replace function public.admin_check_id(p_player uuid, p_legal_name text, p_dob date, p_gender text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare s public.id_submissions; pr public.profiles; fp text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into s from public.id_submissions where player_id = p_player;
  if s.player_id is null then raise exception 'no_id_sent' using hint = 'This player has not sent an ID yet.'; end if;
  select * into pr from public.profiles where id = p_player;
  if pr.avatar_version = 0 then
    raise exception 'photo_required' using hint = 'The player needs a profile photo, so the face can be compared on match day.';
  end if;
  if coalesce(trim(p_legal_name), '') = '' or p_dob is null or p_gender not in ('female', 'male') then
    raise exception 'details_required' using hint = 'Fill in the name, date of birth and gender exactly as on the ID.';
  end if;
  fp := public.id_fingerprint(s.id_type, s.id_number);
  if exists (select 1 from public.profiles where id_hash = fp and id <> p_player) then
    raise exception 'id_already_used' using hint = 'This ID is already checked on another account.';
  end if;
  update public.profiles
     set legal_name = trim(p_legal_name), date_of_birth = p_dob, gender = p_gender,
         id_type = s.id_type, id_last4 = right(s.id_number, 4), id_hash = fp,
         verified_at = now(), verified_by = auth.uid(), photo_ok = true
   where id = p_player;
  delete from public.id_submissions where player_id = p_player;
end;
$$;
revoke all on function public.admin_check_id(uuid, text, date, text) from public, anon;
grant execute on function public.admin_check_id(uuid, text, date, text) to authenticated;

-- The organiser turns the ID down (blurry, wrong details): the player sends again.
create or replace function public.admin_reject_id(p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from public.id_submissions where player_id = p_player;
end;
$$;
revoke all on function public.admin_reject_id(uuid) from public, anon;
grant execute on function public.admin_reject_id(uuid) to authenticated;

-- Taking a check back also frees the ID (e.g. checked on the wrong account).
create or replace function public.admin_set_verified(p_player uuid, p_verified boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_verified then
    raise exception 'use_admin_check_id' using hint = 'Check the ID on the organiser page.';
  end if;
  update public.profiles
     set verified_at = null, verified_by = null, id_hash = null, id_type = null, id_last4 = null, photo_ok = false
   where id = p_player;
end;
$$;
revoke all on function public.admin_set_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated;

-- Waiting ID checks, oldest first, for the organiser page.
create or replace function public.admin_id_queue()
returns table (player_id uuid, player_code text, legal_name text, date_of_birth date, gender text,
               id_type text, id_number text, photo_count int, avatar_version int, submitted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select s.player_id, p.player_code, p.legal_name, p.date_of_birth, p.gender,
           s.id_type, s.id_number, s.photo_count, p.avatar_version, s.submitted_at
      from public.id_submissions s join public.profiles p on p.id = s.player_id
     order by s.submitted_at;
end;
$$;
revoke all on function public.admin_id_queue() from public, anon;
grant execute on function public.admin_id_queue() to authenticated;

-- Photos waiting for approval (a checked player changed their photo).
create or replace function public.admin_photo_queue()
returns table (player_id uuid, player_code text, legal_name text, avatar_version int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select p.id, p.player_code, p.legal_name, p.avatar_version from public.profiles p
     where p.verified_at is not null and not p.photo_ok and p.avatar_version > 0
     order by p.updated_at;
end;
$$;
revoke all on function public.admin_photo_queue() from public, anon;
grant execute on function public.admin_photo_queue() to authenticated;

-- ID photos: private bucket, the player adds their own (id-1 = the ID, id-2 =
-- school ID with a birth certificate); organisers read and delete them after the check.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('id-docs', 'id-docs', false, 1500000, array['image/webp', 'image/jpeg'])
    on conflict (id) do update set public = false, file_size_limit = 1500000,
                                   allowed_mime_types = array['image/webp', 'image/jpeg'];

    drop policy if exists "id docs: player and organisers read" on storage.objects;
    create policy "id docs: player and organisers read" on storage.objects
      for select to authenticated
      using (bucket_id = 'id-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

    drop policy if exists "id docs: player adds own" on storage.objects;
    create policy "id docs: player adds own" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'id-docs' and name in (auth.uid()::text || '/id-1.webp', auth.uid()::text || '/id-2.webp')
                  and public.may_send_id());

    drop policy if exists "id docs: player replaces own" on storage.objects;
    create policy "id docs: player replaces own" on storage.objects
      for update to authenticated
      using (bucket_id = 'id-docs' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'id-docs' and name in (auth.uid()::text || '/id-1.webp', auth.uid()::text || '/id-2.webp')
                  and public.may_send_id());

    drop policy if exists "id docs: player or organiser removes" on storage.objects;
    create policy "id docs: player or organiser removes" on storage.objects
      for delete to authenticated
      using (bucket_id = 'id-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

    -- a checked, approved photo cannot be removed by the player either
    drop policy if exists "avatars: player or organiser removes" on storage.objects;
    create policy "avatars: player or organiser removes" on storage.objects
      for delete to authenticated
      using (bucket_id = 'avatars' and (public.is_admin()
             or ((storage.foldername(name))[1] = auth.uid()::text and public.may_have_avatar())));
  end if;
end
$$;

-- ---------------------------------------------------------------------
-- 5. Categories and eligibility
-- ---------------------------------------------------------------------
alter table public.event_categories add column if not exists allowed_levels text[];   -- null = girls amateur, others amateur + district
alter table public.event_categories add column if not exists bksp_students_ok boolean; -- null = not in youth categories (with a maximum age)
alter table public.event_categories drop constraint if exists event_categories_levels_ok;
alter table public.event_categories add constraint event_categories_levels_ok
  check (allowed_levels is null or (cardinality(allowed_levels) between 1 and 2
         and allowed_levels <@ array['amateur', 'district']::text[]));

create or replace function public.category_levels(cat public.event_categories)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(cat.allowed_levels,
                  case when cat.gender = 'female' then array['amateur']::text[] else array['amateur', 'district']::text[] end);
$$;

-- Returns null when eligible, otherwise a reason code. Same checks as 009, plus
-- level, BKSP and bans. Age and level are counted on the first day.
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
  if cat.gender <> 'any' and pr.gender <> cat.gender then return 'gender'; end if;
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

-- Why a player cannot be on a confirmed team (null = ready).
create or replace function public.final_list_problem(p_player uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; why text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return 'not_found'; end if;
  if pr.verified_at is null then return 'id_not_checked'; end if;
  if not pr.photo_ok then return 'photo_not_approved'; end if;
  why := public.eligibility(p_player, p_category);
  return why;
end;
$$;
revoke all on function public.final_list_problem(uuid, uuid) from public, anon, authenticated;

-- My own reason for a category (for the account page), null = fine.
create or replace function public.my_final_list_problem(p_category uuid)
returns text language sql stable security definer set search_path = '' as $$
  select public.final_list_problem(auth.uid(), p_category);
$$;
revoke all on function public.my_final_list_problem(uuid) from public, anon;
grant execute on function public.my_final_list_problem(uuid) to authenticated;

-- A team can only be confirmed when every approved player is ready.
create or replace function public.teams_confirm_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare bad int;
begin
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    select count(*) into bad from public.team_members m
     where m.team_id = new.id and m.status = 'approved'
       and public.final_list_problem(m.player_id, new.category_id) is not null;
    if bad > 0 then
      raise exception 'team_not_ready'
        using hint = bad || ' player(s) are not ready: ID not checked, photo not approved, or not eligible.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists teams_confirm_guard on public.teams;
create trigger teams_confirm_guard before insert or update on public.teams
  for each row execute function public.teams_confirm_guard();

-- Organisers: every player on a team with what is still missing.
create or replace function public.admin_team_check(p_team uuid)
returns table (player_id uuid, player_code text, legal_name text, level text, problem text)
language plpgsql stable security definer set search_path = '' as $$
declare t public.teams;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into t from public.teams where id = p_team;
  return query
    select p.id, p.player_code, p.legal_name,
           public.level_calc(p.id, coalesce(c.age_on, e.starts_on, current_date)),
           public.final_list_problem(p.id, t.category_id)
      from public.team_members m
      join public.profiles p on p.id = m.player_id
      join public.event_categories c on c.id = t.category_id
      join public.events e on e.id = t.event_id
     where m.team_id = p_team and m.status = 'approved'
     order by p.legal_name;
end;
$$;
revoke all on function public.admin_team_check(uuid) from public, anon;
grant execute on function public.admin_team_check(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Past seasons ("Have you played Obsidian Cup before?")
-- ---------------------------------------------------------------------
create table if not exists public.history_seasons (
  key text primary key check (key ~ '^[a-z]{2}-s[0-9]{1,2}$'),
  sport text not null check (sport in ('volleyball', 'futsal')),
  number int not null check (number between 1 and 99),
  name text not null check (char_length(name) <= 120),
  starts_on date not null,
  ends_on date not null,
  venue text check (char_length(venue) <= 160)
);
create table if not exists public.history_teams (
  season_key text not null references public.history_seasons(key) on delete cascade,
  category text not null check (char_length(category) <= 60),
  name text not null check (char_length(name) <= 60),
  result text check (result in ('champion', 'runner_up')),
  primary key (season_key, category, name)
);
create table if not exists public.history_awards (
  season_key text not null references public.history_seasons(key) on delete cascade,
  category text not null check (char_length(category) <= 60),
  award text not null check (award in ('mvp', 'spiker', 'setter', 'receiver')),
  winner_name text not null check (char_length(winner_name) <= 120),
  primary key (season_key, category, award)
);
alter table public.history_seasons enable row level security;
alter table public.history_teams enable row level security;
alter table public.history_awards enable row level security;
revoke all on public.history_seasons, public.history_teams, public.history_awards from anon, authenticated;
grant select on public.history_seasons, public.history_teams, public.history_awards to anon, authenticated;
grant insert, update, delete on public.history_seasons, public.history_teams, public.history_awards to authenticated; -- admin only, by policy
do $$
declare t text;
begin
  foreach t in array array['history_seasons', 'history_teams', 'history_awards'] loop
    execute format('drop policy if exists "%s: public read" on public.%I', t, t);
    execute format('create policy "%s: public read" on public.%I for select to anon, authenticated using (true)', t, t);
    execute format('drop policy if exists "%s: admin write" on public.%I', t, t);
    execute format('create policy "%s: admin write" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t, t);
  end loop;
end
$$;

create table if not exists public.player_history (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id) on delete cascade,
  season_key text not null references public.history_seasons(key) on delete cascade,
  category text not null check (char_length(category) <= 60),
  team_name text not null check (char_length(trim(team_name)) between 2 and 60),
  team_listed boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  unique (player_id, season_key, category)
);
create table if not exists public.player_awards (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id) on delete cascade,
  season_key text not null references public.history_seasons(key) on delete cascade,
  category text not null check (char_length(category) <= 60),
  award text not null check (award in ('mvp', 'spiker', 'setter', 'receiver')),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  unique (player_id, season_key, category, award)
);
-- one approved winner per award
create unique index if not exists player_awards_one_winner on public.player_awards (season_key, category, award)
  where status = 'approved';
alter table public.player_history enable row level security;
alter table public.player_awards enable row level security;
revoke all on public.player_history, public.player_awards from anon, authenticated;
grant select on public.player_history, public.player_awards to authenticated;
drop policy if exists "player history: own or admin" on public.player_history;
create policy "player history: own or admin" on public.player_history for select to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "player awards: own or admin" on public.player_awards;
create policy "player awards: own or admin" on public.player_awards for select to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()));

create or replace function public.set_played_before(p_played boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if p_played is null then raise exception 'answer_required'; end if;
  if not p_played and exists (select 1 from public.player_history where player_id = auth.uid() and status <> 'rejected') then
    raise exception 'has_seasons' using hint = 'Remove your waiting seasons first.';
  end if;
  perform set_config('oc.allow_history', '1', true);
  update public.profiles set played_before = p_played where id = auth.uid();
end;
$$;
revoke all on function public.set_played_before(boolean) from public, anon;
grant execute on function public.set_played_before(boolean) to authenticated;

-- Claim a season and team. Waiting claims can be changed; approved or
-- rejected ones only by organisers.
create or replace function public.claim_season(p_season text, p_category text, p_team text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare r public.player_history; id_out uuid; listed boolean;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if not exists (select 1 from public.history_seasons where key = p_season) then raise exception 'bad_season'; end if;
  if not exists (select 1 from public.history_teams where season_key = p_season and category = p_category) then
    raise exception 'bad_category';
  end if;
  if char_length(trim(coalesce(p_team, ''))) not between 2 and 60 then raise exception 'team_required' using hint = 'Choose your team.'; end if;
  if (select count(*) from public.player_history where player_id = auth.uid()) >= 20 then raise exception 'too_many'; end if;
  listed := exists (select 1 from public.history_teams where season_key = p_season and category = p_category
                     and lower(name) = lower(trim(p_team)));
  select * into r from public.player_history where player_id = auth.uid() and season_key = p_season and category = p_category;
  if r.id is not null and r.status <> 'waiting' then
    raise exception 'claim_decided' using hint = 'An organiser has already looked at this season. Email us to change it.';
  end if;
  perform set_config('oc.allow_history', '1', true);
  update public.profiles set played_before = true where id = auth.uid();
  insert into public.player_history (player_id, season_key, category, team_name, team_listed)
  values (auth.uid(), p_season, p_category, trim(p_team), listed)
  on conflict (player_id, season_key, category) do update set team_name = excluded.team_name,
                                                             team_listed = excluded.team_listed, created_at = now()
  returning id into id_out;
  return id_out;
end;
$$;
revoke all on function public.claim_season(text, text, text) from public, anon;
grant execute on function public.claim_season(text, text, text) to authenticated;

create or replace function public.claim_award(p_season text, p_category text, p_award text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare id_out uuid; st text;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if not exists (select 1 from public.history_awards where season_key = p_season and category = p_category and award = p_award) then
    raise exception 'bad_award';
  end if;
  if not exists (select 1 from public.player_history where player_id = auth.uid() and season_key = p_season
                  and category = p_category and status <> 'rejected') then
    raise exception 'season_first' using hint = 'Add the season and team first.';
  end if;
  select status into st from public.player_awards where player_id = auth.uid() and season_key = p_season
     and category = p_category and award = p_award;
  if st is not null and st <> 'waiting' then raise exception 'claim_decided'; end if;
  insert into public.player_awards (player_id, season_key, category, award)
  values (auth.uid(), p_season, p_category, p_award)
  on conflict (player_id, season_key, category, award) do update set created_at = now()
  returning id into id_out;
  return id_out;
end;
$$;
revoke all on function public.claim_award(text, text, text) from public, anon;
grant execute on function public.claim_award(text, text, text) to authenticated;

-- The player takes back a waiting claim (a season also takes its waiting awards).
create or replace function public.withdraw_claim(p_kind text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare r public.player_history;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if p_kind = 'award' then
    delete from public.player_awards where id = p_id and player_id = auth.uid() and status = 'waiting';
  elsif p_kind = 'season' then
    select * into r from public.player_history where id = p_id and player_id = auth.uid() and status = 'waiting';
    if r.id is null then return; end if;
    delete from public.player_awards where player_id = auth.uid() and season_key = r.season_key
       and category = r.category and status = 'waiting';
    delete from public.player_history where id = r.id;
  else
    raise exception 'bad_kind';
  end if;
end;
$$;
revoke all on function public.withdraw_claim(text, uuid) from public, anon;
grant execute on function public.withdraw_claim(text, uuid) to authenticated;

-- Organisers decide. Approving an award also approves its season, so the
-- profile never shows an award without its team.
create or replace function public.admin_decide_claim(p_kind text, p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare a public.player_awards; st text := case when p_approve then 'approved' else 'rejected' end;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_kind = 'season' then
    update public.player_history set status = st, note = left(p_note, 300), decided_at = now(), decided_by = auth.uid()
     where id = p_id;
    if not p_approve then
      update public.player_awards w set status = 'rejected', decided_at = now(), decided_by = auth.uid()
        from public.player_history h
       where h.id = p_id and w.player_id = h.player_id and w.season_key = h.season_key
         and w.category = h.category and w.status = 'waiting';
    end if;
  elsif p_kind = 'award' then
    select * into a from public.player_awards where id = p_id;
    if a.id is null then raise exception 'not_found'; end if;
    if p_approve and exists (select 1 from public.player_awards where season_key = a.season_key and category = a.category
                              and award = a.award and status = 'approved' and id <> a.id) then
      raise exception 'award_taken' using hint = 'Another player already has this award. Reject theirs first if it was wrong.';
    end if;
    update public.player_awards set status = st, note = left(p_note, 300), decided_at = now(), decided_by = auth.uid()
     where id = p_id;
    if p_approve then
      update public.player_history set status = 'approved', decided_at = now(), decided_by = auth.uid()
       where player_id = a.player_id and season_key = a.season_key and category = a.category and status <> 'approved';
    end if;
  else
    raise exception 'bad_kind';
  end if;
end;
$$;
revoke all on function public.admin_decide_claim(text, uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_claim(text, uuid, boolean, text) to authenticated;

-- Organisers give a season (and optionally an award) directly, already approved.
create or replace function public.admin_give_history(p_player uuid, p_season text, p_category text, p_team text, p_award text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if not exists (select 1 from public.history_seasons where key = p_season) then raise exception 'bad_season'; end if;
  if char_length(trim(coalesce(p_team, ''))) not between 2 and 60 then raise exception 'team_required'; end if;
  insert into public.player_history (player_id, season_key, category, team_name, team_listed, status, decided_at, decided_by)
  values (p_player, p_season, p_category, trim(p_team),
          exists (select 1 from public.history_teams where season_key = p_season and category = p_category and lower(name) = lower(trim(p_team))),
          'approved', now(), auth.uid())
  on conflict (player_id, season_key, category) do update set team_name = excluded.team_name, team_listed = excluded.team_listed,
          status = 'approved', decided_at = now(), decided_by = auth.uid();
  if nullif(p_award, '') is not null then
    if exists (select 1 from public.player_awards where season_key = p_season and category = p_category
                and award = p_award and status = 'approved' and player_id <> p_player) then
      raise exception 'award_taken' using hint = 'Another player already has this award.';
    end if;
    insert into public.player_awards (player_id, season_key, category, award, status, decided_at, decided_by)
    values (p_player, p_season, p_category, p_award, 'approved', now(), auth.uid())
    on conflict (player_id, season_key, category, award) do update set status = 'approved', decided_at = now(), decided_by = auth.uid();
  end if;
  perform set_config('oc.allow_history', '1', true);
  update public.profiles set played_before = true where id = p_player;
end;
$$;
revoke all on function public.admin_give_history(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_give_history(uuid, text, text, text, text) to authenticated;

-- Everything waiting, oldest first, with what the site says (for comparing).
create or replace function public.admin_claim_queue()
returns table (kind text, id uuid, player_id uuid, player_code text, legal_name text, season_key text,
               category text, team_name text, team_listed boolean, award text, winner_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select 'season'::text, h.id, h.player_id, p.player_code, p.legal_name, h.season_key, h.category, h.team_name,
           h.team_listed, null::text, null::text, h.created_at
      from public.player_history h join public.profiles p on p.id = h.player_id
     where h.status = 'waiting'
    union all
    select 'award'::text, w.id, w.player_id, p.player_code, p.legal_name, w.season_key, w.category,
           (select h.team_name from public.player_history h where h.player_id = w.player_id
             and h.season_key = w.season_key and h.category = w.category),
           null::boolean, w.award, ha.winner_name, w.created_at
      from public.player_awards w
      join public.profiles p on p.id = w.player_id
      left join public.history_awards ha on ha.season_key = w.season_key and ha.category = w.category and ha.award = w.award
     where w.status = 'waiting'
     order by 12;
end;
$$;
revoke all on function public.admin_claim_queue() from public, anon;
grant execute on function public.admin_claim_queue() to authenticated;

-- ---------------------------------------------------------------------
-- 7. The real lists from the site (regenerate with scripts/build_history_seed.py)
-- ---------------------------------------------------------------------
-- history:begin (written by scripts/build_history_seed.py from the site's pages; do not edit by hand)
insert into public.history_seasons (key, sport, number, name, starts_on, ends_on, venue) values ('vb-s1', 'volleyball', 1, 'Obsidian Volleyball Cup', '2026-01-11', '2026-01-12', 'DBox Sports Complex') on conflict (key) do update set sport = excluded.sport, number = excluded.number, name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on, venue = excluded.venue;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Boys, interschool', 'Adamjee', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Boys, interschool', 'Blackstone', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Boys, interschool', 'Galactic Ganjas', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Boys, interschool', 'Nexhai', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Boys, interschool', 'Silhouette', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Boys, interschool', 'Underdogs', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Girls, open age', '2C00L4SCH00L', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Girls, open age', 'Panthers', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Girls, open age', 'Pythons', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s1', 'Girls, open age', 'Sparrow', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Boys, interschool', 'mvp', 'Rafan Faiyyaz Hossain') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Boys, interschool', 'spiker', 'Zayan Ahsan') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Boys, interschool', 'setter', 'Ajaan Nasim Chowdhury') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Boys, interschool', 'receiver', 'Md Rezwan Mostafa') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Girls, open age', 'mvp', 'Anushka Binte Atik') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Girls, open age', 'spiker', 'Subah Tasfia') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Girls, open age', 'setter', 'Antara Labiba Sultana Zahin') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s1', 'Girls, open age', 'receiver', 'Tulpa Hasan') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_seasons (key, sport, number, name, starts_on, ends_on, venue) values ('vb-s2', 'volleyball', 2, 'Obsidian Volleyball All Stars Cup', '2026-02-06', '2026-02-07', 'Shaheed Noor Hossain National Volleyball Stadium') on conflict (key) do update set sport = excluded.sport, number = excluded.number, name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on, venue = excluded.venue;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Arachnix', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Arkhos', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Dhaka Colonizers', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Fearless Flyers', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Silhouette', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Topstar Holdings', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s2', 'Boys, open age', 'Zenith', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s2', 'Boys, open age', 'mvp', 'Abdullah Al Azmi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s2', 'Boys, open age', 'spiker', 'Arefin Zaman Shrabon') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s2', 'Boys, open age', 'setter', 'Ahsan Zarif Chowdhury') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s2', 'Boys, open age', 'receiver', 'Fahad Khandokar Talha') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_seasons (key, sport, number, name, starts_on, ends_on, venue) values ('vb-s3', 'volleyball', 3, 'Obsidian Volleyball Super Cup', '2026-04-03', '2026-04-04', 'Shaheed Noor Hossain National Volleyball Stadium') on conflict (key) do update set sport = excluded.sport, number = excluded.number, name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on, venue = excluded.venue;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Boys, open age', 'Dhaka Colonizers', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Boys, open age', 'Fearless Flyers', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Boys, open age', 'Pagla Baburchi', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Boys, open age', 'Zenith', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Girls, open age', 'Net Ninjas', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Girls, open age', 'Panthers', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Girls, open age', 'Pythons', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Girls, open age', 'Ravens', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s3', 'Girls, open age', 'Solstice', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Girls, open age', 'mvp', 'Subah Tasfia') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Girls, open age', 'spiker', 'Subah Tasfia') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Girls, open age', 'setter', 'Antara Labiba Sultana Zahin') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Girls, open age', 'receiver', 'Atia Fayruz Rayta') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Boys, open age', 'mvp', 'Md Nurnabi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Boys, open age', 'spiker', 'Abdullah Al Azmi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Boys, open age', 'setter', 'Zain Adian') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s3', 'Boys, open age', 'receiver', 'Md Mominul Islam') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_seasons (key, sport, number, name, starts_on, ends_on, venue) values ('fs-s1', 'futsal', 1, 'Obsidian Futsal Cup', '2026-06-23', '2026-06-23', 'JAFF Arena and Academy, Bashundhara') on conflict (key) do update set sport = excluded.sport, number = excluded.number, name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on, venue = excluded.venue;
insert into public.history_teams (season_key, category, name, result) values ('fs-s1', 'Girls, futsal', 'FC Bambarballers', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('fs-s1', 'Girls, futsal', 'Ravens', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('fs-s1', 'Girls, futsal', 'Team 01', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('fs-s1', 'Girls, futsal', 'Thaelor', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('fs-s1', 'Girls, futsal', 'Vortex', null) on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_seasons (key, sport, number, name, starts_on, ends_on, venue) values ('vb-s4', 'volleyball', 4, 'Obsidian Volleyball Cup', '2026-07-01', '2026-07-04', 'Shaheed Noor Hossain National Volleyball Stadium') on conflict (key) do update set sport = excluded.sport, number = excluded.number, name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on, venue = excluded.venue;
insert into public.history_teams (season_key, category, name, result) values ('vb-s4', 'Boys, open age', 'Fearless Flyers', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s4', 'Boys, open age', 'Legend Hunters', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s4', 'Girls, open age', 'Panthers', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s4', 'Girls, open age', 'Pythons', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s4', 'U19 boys', 'Fearless Flyers', 'runner_up') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_teams (season_key, category, name, result) values ('vb-s4', 'U19 boys', 'Silhouette', 'champion') on conflict (season_key, category, name) do update set result = excluded.result;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'U19 boys', 'mvp', 'Abdullah Al Azmi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'U19 boys', 'spiker', 'Nowshad Shifat Muttaki') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'U19 boys', 'setter', 'Sowife Mahi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'U19 boys', 'receiver', 'Mustakim Billah') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Boys, open age', 'mvp', 'Rezwan Rahman') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Boys, open age', 'spiker', 'Abdullah Al Azmi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Boys, open age', 'setter', 'Taif Forazi') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Boys, open age', 'receiver', 'Eaz Nur Symun') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Girls, open age', 'mvp', 'Kazi Nowshin Anjum Anushka') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Girls, open age', 'spiker', 'Nawrin Sharmin Adiba') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Girls, open age', 'setter', 'Antara Labiba Sultana Zahin') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
insert into public.history_awards (season_key, category, award, winner_name) values ('vb-s4', 'Girls, open age', 'receiver', 'Umme Kulsum Tahira') on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;
-- history:end
