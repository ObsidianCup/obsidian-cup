-- =====================================================================
-- Obsidian Cup — 032: a parent or guardian gives consent (24 Dec 2026)
-- Safe to re-run. Run after 031_team_list_shows_real_state.sql.
--
-- Until now nothing could set profiles.guardian_consent_at, so a player under
-- 18 could never send an ID and a team with one of them was never confirmed.
--
-- 1. The player makes a private link on My account and sends it to a parent
--    (WhatsApp, SMS). One live link per player, 7 days, works once.
-- 2. The parent opens /pages/parent.html, without an account. They see only the
--    player's first name, give the player's year of birth as a check (5 tries),
--    tick each box and type their name. "I do not agree" and "not my child"
--    close the link.
-- 3. The signed record keeps who, what, when and which document. Organisers see
--    it, can note that they phoned the parent, and can withdraw the consent
--    when the parent asks.
--
-- Visitors who are not logged in may run exactly three functions here
-- (guardian_link_info, guardian_sign, guardian_decline). Each needs the
-- 32-character secret from the link and does nothing without it.
-- =====================================================================

-- The words the parent agrees to (also in seed/legal_documents.sql).
insert into public.legal_documents (key, version, lang, title, sha256, url) values
  ('guardian', '1.1', 'en', 'Obsidian Cup Parent / Guardian Consent', '6945f2c7241555d37b4af249909ae330b8bd49a337aaf2c180bf9469959b9f77', '/legal/en/guardian-1.1.md'),
  ('guardian', '1.1', 'bn', 'Obsidian Cup অভিভাবকের সম্মতি', '54f0415c5aaea4fadc43c5482aca3749010eeea9840f2c591625348819e2c505', '/legal/bn/guardian-1.1.md')
on conflict (key, version, lang) do update set title = excluded.title, sha256 = excluded.sha256, url = excluded.url;

-- ---------- Tables ----------
create table if not exists public.guardian_links (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  token text not null unique,
  state text not null default 'waiting' check (state in ('waiting', 'declined', 'not_mine', 'locked')),
  tries int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table public.guardian_links enable row level security;
revoke all on public.guardian_links from public, anon, authenticated;   -- only the functions below

-- Kept when the player deletes the account, like consent_records (6 years, Privacy Notice).
create table if not exists public.guardian_consents (
  id bigint generated always as identity primary key,
  player_id uuid references public.profiles (id) on delete set null,
  player_name text not null,
  player_code text,
  guardian_name text not null check (char_length(guardian_name) between 3 and 120),   -- typed by the parent: the signature
  relationship text not null check (relationship in ('mother', 'father', 'guardian')),
  phone text not null check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  boxes text[] not null,
  media_feature boolean not null default false,
  doc_key text not null default 'guardian' check (doc_key = 'guardian'),
  doc_version text not null,
  doc_lang text not null,
  doc_sha256 text not null,
  user_agent text check (char_length(user_agent) <= 400),
  signed_at timestamptz not null default now(),
  called_at timestamptz,                    -- an organiser phoned and the parent confirmed
  called_by uuid references auth.users (id) on delete set null,
  withdrawn_at timestamptz,
  foreign key (doc_key, doc_version, doc_lang) references public.legal_documents (key, version, lang)
);
create index if not exists guardian_consents_player on public.guardian_consents (player_id);
alter table public.guardian_consents enable row level security;
revoke all on public.guardian_consents from public, anon, authenticated;
grant select on public.guardian_consents to authenticated;
drop policy if exists "guardian_consents: organisers read" on public.guardian_consents;
create policy "guardian_consents: organisers read" on public.guardian_consents
  for select to authenticated using ((select public.is_admin()));

-- ---------- The player's side ----------
create or replace function public.my_guardian_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; l public.guardian_links; c public.guardian_consents;
begin
  select * into pr from public.profiles where id = auth.uid();
  if pr.id is null then raise exception 'not_logged_in'; end if;
  select * into c from public.guardian_consents where player_id = pr.id order by id desc limit 1;
  if pr.guardian_consent_at is not null then
    return jsonb_build_object('state', 'signed', 'signed_at', pr.guardian_consent_at,
                              'guardian_name', c.guardian_name, 'media', coalesce(c.media_feature, false));
  end if;
  select * into l from public.guardian_links where player_id = pr.id;
  if l.player_id is null then
    return jsonb_build_object('state', case when c.withdrawn_at is not null then 'withdrawn' else 'none' end);
  end if;
  if l.state <> 'waiting' then return jsonb_build_object('state', l.state); end if;
  if l.expires_at <= now() then return jsonb_build_object('state', 'expired'); end if;
  return jsonb_build_object('state', 'waiting', 'token', l.token, 'expires_at', l.expires_at);
end;
$$;
revoke all on function public.my_guardian_status() from public, anon;
grant execute on function public.my_guardian_status() to authenticated;

-- A new link replaces the old one, which stops working at once.
create or replace function public.make_guardian_link()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare pr public.profiles;
begin
  select * into pr from public.profiles where id = auth.uid();
  if pr.id is null then raise exception 'not_logged_in'; end if;
  if pr.date_of_birth is null or coalesce(trim(pr.legal_name), '') = '' then raise exception 'details_required'; end if;
  if public.age_on(pr.date_of_birth) >= 18 or pr.guardian_consent_at is not null then raise exception 'guardian_not_needed'; end if;
  insert into public.guardian_links (player_id, token) values (pr.id, replace(gen_random_uuid()::text, '-', ''))
  on conflict (player_id) do update
    set token = excluded.token, state = 'waiting', tries = 0, created_at = now(), expires_at = now() + interval '7 days';
  return public.my_guardian_status();
end;
$$;
revoke all on function public.make_guardian_link() from public, anon;
grant execute on function public.make_guardian_link() to authenticated;

-- ---------- The parent's side (no account, only the link) ----------
-- Only the first name: a link sent to the wrong person says little about the player.
create or replace function public.guardian_first_name(p_name text)
returns text language sql immutable set search_path = '' as $$
  select split_part(coalesce(nullif(regexp_replace(trim(p_name), '^((md|md\.|mohammad|mohammed|muhammad|mohammod|mst|mst\.|most|mosammat|মো\.?|মোঃ|মোহাম্মদ|মোছা\.?|মোছাঃ|মোসাম্মৎ)\s+)+', '', 'i'), ''), trim(p_name)), ' ', 1);
$$;
revoke all on function public.guardian_first_name(text) from public, anon, authenticated;

create or replace function public.guardian_link_info(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l public.guardian_links; pr public.profiles;
begin
  select * into l from public.guardian_links where token = p_token and state = 'waiting' and expires_at > now();
  if l.player_id is null then return jsonb_build_object('state', 'closed'); end if;
  select * into pr from public.profiles where id = l.player_id;
  if public.age_on(pr.date_of_birth) >= 18 then return jsonb_build_object('state', 'closed'); end if;
  return jsonb_build_object('state', 'open', 'name', public.guardian_first_name(pr.legal_name));
end;
$$;
revoke all on function public.guardian_link_info(text) from public;
grant execute on function public.guardian_link_info(text) to anon, authenticated;

-- Answers with a word instead of an error, so wrong tries are counted.
create or replace function public.guardian_sign(
  p_token text, p_birth_year int, p_name text, p_relationship text, p_phone text,
  p_boxes text[], p_media boolean, p_version text, p_lang text, p_user_agent text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  l public.guardian_links; pr public.profiles; sha text;
  needed constant text[] := array['account', 'taking_part', 'health', 'emergency', 'coverage', 'contact', 'authority'];
  nm text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
begin
  select * into l from public.guardian_links where token = p_token and state = 'waiting' and expires_at > now() for update;
  if l.player_id is null then return 'closed'; end if;
  select * into pr from public.profiles where id = l.player_id for update;
  if public.age_on(pr.date_of_birth) >= 18 then return 'closed'; end if;

  if p_birth_year is distinct from extract(year from pr.date_of_birth)::int then
    update public.guardian_links set tries = tries + 1, state = case when tries + 1 >= 5 then 'locked' else state end
     where player_id = l.player_id;
    return case when l.tries + 1 >= 5 then 'closed' else 'wrong_year' end;
  end if;
  if char_length(nm) not between 3 and 120 then return 'bad_name'; end if;
  if p_relationship is null or p_relationship not in ('mother', 'father', 'guardian') then return 'bad_relationship'; end if;
  if p_phone is null or p_phone !~ '^\+?[0-9 ()-]{7,20}$' then return 'bad_phone'; end if;
  if pr.phone is not null and digits = right(regexp_replace(pr.phone, '\D', '', 'g'), 10) then return 'own_phone'; end if;
  if p_boxes is null or not (needed <@ p_boxes) then return 'boxes_missing'; end if;
  select d.sha256 into sha from public.legal_documents d where d.key = 'guardian' and d.version = p_version and d.lang = p_lang;
  if sha is null then return 'bad_document'; end if;

  insert into public.guardian_consents (player_id, player_name, player_code, guardian_name, relationship, phone, boxes,
                                        media_feature, doc_version, doc_lang, doc_sha256, user_agent)
  values (pr.id, pr.legal_name, pr.player_code, nm, p_relationship, p_phone,
          needed || case when coalesce(p_media, false) then array['media_feature'] else array[]::text[] end,
          coalesce(p_media, false), p_version, p_lang, sha, left(p_user_agent, 400));
  -- part B of the Media Consent is the parent's choice, not the player's
  update public.profiles set guardian_consent_at = now(), media_feature = coalesce(p_media, false) where id = pr.id;
  delete from public.guardian_links where player_id = pr.id;
  return 'ok';
end;
$$;
revoke all on function public.guardian_sign(text, int, text, text, text, text[], boolean, text, text, text) from public;
grant execute on function public.guardian_sign(text, int, text, text, text, text[], boolean, text, text, text) to anon, authenticated;

create or replace function public.guardian_decline(p_token text, p_not_mine boolean default false)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.guardian_links set state = case when p_not_mine then 'not_mine' else 'declined' end
   where token = p_token and state = 'waiting' and expires_at > now();
  return case when found then 'ok' else 'closed' end;
end;
$$;
revoke all on function public.guardian_decline(text, boolean) from public;
grant execute on function public.guardian_decline(text, boolean) to anon, authenticated;

-- Under 18, a player may switch "feature me" off, but only a parent's yes switches it on.
create or replace function public.profiles_media_parent_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.media_feature and not old.media_feature and public.age_on(new.date_of_birth) < 18
     and not coalesce((select c.media_feature from public.guardian_consents c
                        where c.player_id = new.id and c.withdrawn_at is null order by c.id desc limit 1), false) then
    raise exception 'media_parent_only' using hint = 'Under 18, a parent or guardian makes this choice.';
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_media_parent_guard() from public, anon, authenticated;
drop trigger if exists profiles_media_parent_guard on public.profiles;
create trigger profiles_media_parent_guard before update of media_feature on public.profiles
  for each row execute function public.profiles_media_parent_guard();

-- ---------- Organisers ----------
create or replace function public.admin_guardian_called(p_consent bigint, p_ok boolean default true)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.guardian_consents
     set called_at = case when p_ok then now() end, called_by = case when p_ok then auth.uid() end
   where id = p_consent;
end;
$$;
revoke all on function public.admin_guardian_called(bigint, boolean) from public, anon;
grant execute on function public.admin_guardian_called(bigint, boolean) to authenticated;

-- The parent emailed to withdraw: the player is not cleared to play any more, and
-- an ID waiting for a check goes. Under 13, the details that needed consent go too.
create or replace function public.admin_withdraw_guardian(p_player uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.guardian_consents set withdrawn_at = now() where player_id = p_player and withdrawn_at is null;
  delete from public.guardian_links where player_id = p_player;
  delete from public.id_submissions where player_id = p_player;
  update public.profiles
     set phone = null, school_club = null, instagram = null, emergency_name = null, emergency_relationship = null,
         emergency_phone = null, positions = '{}'::jsonb, height_cm = null, weight_kg = null, standing_reach_cm = null,
         vertical_jump_cm = null, dominant_hand = null, dominant_foot = null, playing_level = null, playing_since = null,
         preferred_jersey = null, shirt_size = null, bio = null, show_sport_stats = false, school = null, college = null,
         clubs = '{}', avatar_version = 0, photo_ok = false, media_feature = false, guardian_consent_at = null
   where id = p_player and public.age_on(date_of_birth) < 13;
  update public.profiles set guardian_consent_at = null, media_feature = false where id = p_player and guardian_consent_at is not null;
end;
$$;
revoke all on function public.admin_withdraw_guardian(uuid) from public, anon;
grant execute on function public.admin_withdraw_guardian(uuid) to authenticated;

-- ---------- Teams: no parent's consent, no confirmed team ----------
-- Same as 019, plus the consent. It comes first, because the ID cannot be sent without it.
create or replace function public.final_list_problem(p_player uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.profiles; why text;
begin
  select * into pr from public.profiles where id = p_player;
  if pr.id is null then return 'not_found'; end if;
  if pr.guardian_consent_at is null and public.age_on(pr.date_of_birth, (
       select coalesce(c.age_on, e.starts_on, current_date) from public.event_categories c
         join public.events e on e.id = c.event_id where c.id = p_category)) < 18 then return 'guardian_required'; end if;
  if pr.verified_at is null then return 'id_not_checked'; end if;
  if not pr.photo_ok then return 'photo_not_approved'; end if;
  why := public.eligibility(p_player, p_category);
  return why;
end;
$$;
revoke all on function public.final_list_problem(uuid, uuid) from public, anon, authenticated;
