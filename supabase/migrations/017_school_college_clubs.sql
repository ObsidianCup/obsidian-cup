-- 017: separate school, college or university, and clubs (owner, 29 Nov 2026)
--
-- A player can be at a school and play for a club, or play for more than one
-- club, so the single "School, college or club" box (school_club, 120 letters)
-- becomes three: school, college (college or university) and clubs (up to 5).
-- Whatever a player already wrote in school_club is copied into school once,
-- so nothing is lost; school_club itself stays as it is.
-- Safe to run more than once.

create or replace function public.clubs_ok(c text[])
returns boolean
language sql immutable set search_path = ''
as $$
  select c is not null and cardinality(c) <= 5
     and not exists (select 1 from unnest(c) as x where x is null or char_length(trim(x)) = 0 or char_length(x) > 120);
$$;

alter table public.profiles add column if not exists school text check (char_length(school) <= 120);
alter table public.profiles add column if not exists college text check (char_length(college) <= 120);
alter table public.profiles add column if not exists clubs text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_clubs_ok;
alter table public.profiles add constraint profiles_clubs_ok check (public.clubs_ok(clubs));

update public.profiles set school = school_club
 where school is null and school_club is not null and trim(school_club) <> '';

grant update (school, college, clubs) on public.profiles to authenticated;

-- Players under 13 need a parent's consent before adding these too (same rule
-- as the other personal details in 007).
create or replace function public.profiles_study_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if public.age_on(new.date_of_birth) < 13 and new.guardian_consent_at is null
     and (new.school is not null or new.college is not null or cardinality(new.clubs) > 0) then
    raise exception 'guardian_required_under_13'
      using hint = 'Players under 13 need a parent or guardian''s consent before adding more details.';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_study_guard on public.profiles;
create trigger profiles_study_guard before insert or update on public.profiles
  for each row execute function public.profiles_study_guard();
