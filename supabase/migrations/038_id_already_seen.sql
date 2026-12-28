-- =====================================================================
-- Obsidian Cup — 038: players whose ID an organiser has already seen
-- Safe to re-run. Run after 037_late_payments_until_3_days_before.sql.
--
-- Owner, 28 Dec 2026: some players are known, and their ID has been seen already.
-- An organiser marks them as verified without a photo of the ID. The player gets an
-- email: no photo needed, carry the ID on match day.
-- * Kept: when and by whom (id_seen_at, id_seen_by). Empty for a player who sent a photo.
-- * The name, date of birth and gender are set as on the ID and then locked, as before.
-- * The profile photo is still approved on its own (New photos).
-- * Under 18 without a parent's yes: the ID counts as seen, and the player is verified the
--   moment the parent step is done. Under 13 stays closed.
-- =====================================================================

-- Not in the players' column grants: only the functions below set them.
alter table public.profiles add column if not exists id_seen_at timestamptz;
alter table public.profiles add column if not exists id_seen_by uuid references auth.users (id) on delete set null;

create or replace function public.admin_id_seen(p_player uuid, p_legal_name text, p_dob date, p_gender text, p_type text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare pr public.profiles; waits boolean;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into pr from public.profiles where id = p_player for update;
  if pr.id is null then raise exception 'not_found'; end if;
  if pr.verified_at is not null then raise exception 'already_checked'; end if;
  if exists (select 1 from public.id_submissions where player_id = p_player) then raise exception 'id_waiting'; end if;
  if coalesce(trim(p_legal_name), '') = '' or p_dob is null or p_gender is null or p_gender not in ('female', 'male') then
    raise exception 'details_required' using hint = 'Fill in the name, date of birth and gender exactly as on the ID.';
  end if;
  if p_type is not null and p_type not in ('nid', 'passport', 'student_id', 'birth_certificate') then raise exception 'bad_id_type'; end if;
  if public.age_on(p_dob) < 13 then raise exception 'guardian_required_under_13'; end if;
  waits := public.age_on(p_dob) < 18 and pr.guardian_consent_at is null;
  update public.profiles
     set legal_name = trim(p_legal_name), date_of_birth = p_dob, gender = p_gender, id_type = p_type,
         id_seen_at = now(), id_seen_by = auth.uid()
   where id = p_player;
  if not waits then
    update public.profiles set verified_at = now(), verified_by = auth.uid() where id = p_player;
  end if;
  -- one email, also when the button is pressed again for a player who waits for a parent
  if pr.email is not null and pr.id_seen_at is null then
    insert into public.email_queue (to_email, template, lang, data)
    values (pr.email, 'id_seen', coalesce(pr.language, 'en'),
            jsonb_build_object('name', coalesce(pr.display_name, trim(p_legal_name)), 'parent', waits, 'photo', pr.avatar_version = 0));
  end if;
  return case when waits then 'parent' else 'verified' end;
end;
$$;
revoke all on function public.admin_id_seen(uuid, text, date, text, text) from public, anon;
grant execute on function public.admin_id_seen(uuid, text, date, text, text) to authenticated;

-- While the parent step is open: the details stay as on the ID, and the parent's yes verifies the player.
-- (Named to run after profiles_player_limits, which keeps players away from verified_at.)
create or replace function public.profiles_seen_id()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.id_seen_at is null or old.verified_at is not null then return new; end if;
  if not (public.is_admin() or auth.uid() is null)
     and (new.legal_name is distinct from old.legal_name or new.date_of_birth is distinct from old.date_of_birth
          or new.gender is distinct from old.gender) then
    raise exception 'locked_after_verification'
      using hint = 'Your name, date of birth and gender are locked after your ID check. Email obsidiancup.official@gmail.com to change them.';
  end if;
  if new.id_seen_at is not null and new.guardian_consent_at is not null and old.guardian_consent_at is null then
    new.verified_at := now(); new.verified_by := new.id_seen_by;
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_seen_id() from public, anon, authenticated;
drop trigger if exists profiles_seen_id on public.profiles;
create trigger profiles_seen_id before update on public.profiles
  for each row execute function public.profiles_seen_id();

-- Same as 019, plus: taking the check away also forgets that the ID was seen.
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
     set verified_at = null, verified_by = null, id_hash = null, id_type = null, id_last4 = null, photo_ok = false,
         id_seen_at = null, id_seen_by = null
   where id = p_player;
end;
$$;
revoke all on function public.admin_set_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated;

-- Same as 036, plus the id_seen email.
create or replace function public.email_claim(p_limit int default 50, p_daily_cap int default 450)
returns setof public.email_queue
language plpgsql volatile security definer set search_path = ''
as $$
declare
  sent_today int;
  room int;
  known constant text[] := array['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice',
                                  'team_pay_reminder', 'team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice', 'id_seen'];
begin
  select (select count(*) from public.email_queue where sent_at > now() - interval '24 hours')
       + (select count(*) from auth.users where created_at > now() - interval '24 hours') into sent_today;
  room := greatest(0, least(p_limit, p_daily_cap - sent_today));

  update public.email_queue e
     set attempts = 5, last_error = case
           when not (e.template = any (known)) then 'skipped: unknown template'
           when e.created_at < now() - interval '7 days' then 'skipped: older than 7 days'
           else 'skipped: not a confirmed player account' end
   where e.sent_at is null and e.attempts < 5
     and (not (e.template = any (known))
          or e.created_at < now() - interval '7 days'
          or (e.template = 'parent_notice' and not exists (
                select 1 from public.parent_notices n
                 where n.id = (e.data ->> 'notice')::bigint and n.parent_email = e.to_email))
          or (e.template not in ('account_deleted', 'parent_notice') and not exists (
                select 1 from auth.users u
                 where lower(u.email) = lower(e.to_email) and u.email_confirmed_at is not null)));

  return query
  update public.email_queue q
     set claimed_at = now(), attempts = q.attempts + 1
   where q.id in (
     select e.id from public.email_queue e
      where e.sent_at is null and e.attempts < 5
        and (e.claimed_at is null or e.claimed_at < now() - interval '10 minutes')
        and (e.template <> 'welcome' or sent_today < least(300, p_daily_cap))
      order by (e.template = 'welcome'), e.created_at
      limit room
      for update skip locked)
  returning q.*;
end;
$$;
revoke all on function public.email_claim(int, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.email_claim(int, int) to service_role';
  end if;
end $$;

notify pgrst, 'reload schema';
