-- =====================================================================
-- Obsidian Cup — 046: matches and courtside scoring
-- Safe to re-run. Run after 045.
--
-- Who may do what (checked here, never only in the page):
--   organiser (two-step login)  makes matches, checks team lists, scores, sees everything
--   helper (joined with a code) scores the matches of that tournament until 2 days after it ends
--   captain and vice captain    see their own match, send their own line-up, and never see the other
--                               team's players or line-up before both line-ups of a set are locked
-- A match is a pile of small notes (js/score-engine.js). A note is only ever added, never changed or
-- removed: an undo or a correction is one more note. That is the full history.
-- =====================================================================

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  practice boolean not null default false,
  event_id uuid references public.events(id) on delete set null,
  category_id uuid references public.event_categories(id) on delete set null,
  team_a uuid references public.teams(id) on delete set null,
  team_b uuid references public.teams(id) on delete set null,
  name_a text not null check (char_length(name_a) between 2 and 40),
  name_b text not null check (char_length(name_b) between 2 and 40),
  label text check (char_length(label) <= 60),
  court text check (char_length(court) <= 30),
  starts_at timestamptz,
  best int not null default 3 check (best in (1, 3, 5)),
  goal int not null default 25 check (goal between 5 and 50),
  last int not null default 15 check (last between 5 and 50),
  cap int not null default 0 check (cap between 0 and 60),
  own_list boolean[] not null default '{false,false}',   -- the organiser changed this team's list for this match
  res text not null default '' check (char_length(res) <= 60),
  rev int not null default 1,                            -- goes up when anything here or in the team lists changes
  removed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (team_a is null or team_a <> team_b)
);
create index if not exists matches_event on public.matches (event_id);
create index if not exists matches_category on public.matches (category_id);
create index if not exists matches_team_a on public.matches (team_a);
create index if not exists matches_team_b on public.matches (team_b);
create index if not exists matches_created_by on public.matches (created_by);

-- The team list of one match. A name is kept here only for a player without an account; for everybody
-- else it is read from the account, so it goes away with the account.
create table if not exists public.match_players (
  match_id uuid not null references public.matches(id) on delete cascade,
  side smallint not null check (side in (0, 1)),
  num smallint not null check (num between 0 and 99),
  player_id uuid references public.profiles(id) on delete set null,
  name text check (char_length(name) between 1 and 60),
  libero boolean not null default false,
  primary key (match_id, side, num)
);
create index if not exists match_players_player on public.match_players (player_id);

create table if not exists public.match_notes (
  match_id uuid not null references public.matches(id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]{3,40}$'),
  seq bigint generated always as identity,
  phone text not null,
  user_id uuid references auth.users(id) on delete set null,
  k text not null check (k in ('P','D','C','S','B','b','R','T','L','V','G','W','X','U','Q')),
  n int not null check (n between 1 and 5),
  s smallint check (s in (0, 1)),
  body jsonb not null,
  got_at timestamptz not null default now(),
  primary key (match_id, id)
);
create index if not exists match_notes_seq on public.match_notes (match_id, seq);
create index if not exists match_notes_user on public.match_notes (user_id);

create table if not exists public.match_phones (
  match_id uuid not null references public.matches(id) on delete cascade,
  phone text not null check (phone ~ '^[a-z0-9]{4,12}$'),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 24),
  role text not null default 'all' check (role in ('all', 'score', 'players', 'cap0', 'cap1')),
  seen_at timestamptz not null default now(),
  primary key (match_id, phone)
);
create index if not exists match_phones_user on public.match_phones (user_id);

create table if not exists public.match_helpers (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  until timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists match_helpers_user on public.match_helpers (user_id);

create table if not exists public.match_codes (
  event_id uuid primary key references public.events(id) on delete cascade,
  code text not null unique check (code ~ '^S-[A-Z2-9]{8}$'),
  expires_at timestamptz not null
);

-- Closed tables: players and helpers only use the functions below. Organisers may read them (backup).
do $$ declare x text; begin
  foreach x in array array['matches', 'match_players', 'match_notes', 'match_phones', 'match_helpers', 'match_codes'] loop
    execute format('alter table public.%I enable row level security', x);
    execute format('revoke all on public.%I from anon, authenticated', x);
    execute format('grant select on public.%I to authenticated', x);
    execute format('drop policy if exists "scoring: organisers read" on public.%I', x);
    execute format('create policy "scoring: organisers read" on public.%I for select to authenticated using ((select public.is_admin()))', x);
  end loop;
end $$;

-- A note can never be changed or erased on its own, not even by mistake in the SQL Editor
-- (it goes only together with its whole match, or loses the link to a deleted account).
create or replace function public.match_notes_forever()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'user_id' = to_jsonb(old) - 'user_id' and new.user_id is null then return new; end if;
  if tg_op = 'DELETE' and not exists (select 1 from public.matches where id = old.match_id) then return old; end if;
  raise exception 'history_is_kept';
end $$;
drop trigger if exists match_notes_forever on public.match_notes;
create trigger match_notes_forever before update or delete on public.match_notes
  for each row execute function public.match_notes_forever();

-- What this person is in this match: org, cap0, cap1, help or nothing.
create or replace function public.match_level(m public.matches)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null or m.id is null or m.removed_at is not null then null
    when public.is_admin() then 'org'
    when exists (select 1 from public.teams t where t.id = m.team_a and auth.uid() in (t.captain_id, t.vice_id)) then 'cap0'
    when exists (select 1 from public.teams t where t.id = m.team_b and auth.uid() in (t.captain_id, t.vice_id)) then 'cap1'
    when exists (select 1 from public.match_helpers h where h.user_id = auth.uid() and h.until > now()
                  and (m.practice or h.event_id = m.event_id)) then 'help'
  end;
$$;

-- Notes that count: not taken back, or put back again later.
create or replace function public.match_note_live(p_match uuid, p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select x.k = 'U' from public.match_notes x where x.match_id = p_match and x.k in ('X', 'U') and x.body->'ids' ? p_id
                    order by (x.body->>'at')::numeric desc, x.id desc limit 1), true);
$$;
create or replace function public.match_both_locked(p_match uuid, p_n int)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(distinct l.s) = 2 from public.match_notes l
   where l.match_id = p_match and l.k = 'L' and l.n = p_n and public.match_note_live(p_match, l.id);
$$;
create or replace function public.match_started(p_match uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.match_notes where match_id = p_match and k in ('L', 'P', 'W'));
$$;

-- Take the team list from the website, until the first line-up is locked or the organiser changes it.
create or replace function public.match_fill(p_match uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare m public.matches; t uuid; changed boolean := false; c int;
begin
  select * into m from public.matches where id = p_match for update;
  if m.id is null or public.match_started(p_match) then return; end if;
  for i in 0..1 loop
    t := case i when 0 then m.team_a else m.team_b end;
    continue when t is null or m.own_list[i + 1];
    delete from public.match_players mp where mp.match_id = p_match and mp.side = i
       and not exists (select 1 from public.team_members x where x.team_id = t and x.status = 'approved' and x.jersey_number = mp.num
                        and x.player_id = mp.player_id and x.special = mp.libero);
    get diagnostics c = row_count; changed := changed or c > 0;
    insert into public.match_players (match_id, side, num, player_id, libero)
      select p_match, i, x.jersey_number, x.player_id, x.special from public.team_members x
       where x.team_id = t and x.status = 'approved' and x.jersey_number is not null
      on conflict do nothing;
    get diagnostics c = row_count; changed := changed or c > 0;
  end loop;
  if changed then update public.matches set rev = rev + 1 where id = p_match; end if;
end $$;

-- One match as this person may see it.
create or replace function public.match_card(m public.matches, p_level text, p_list boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id, 'lvl', p_level, 'practice', m.practice, 'event_id', m.event_id, 'category_id', m.category_id, 'team_a', m.team_a, 'team_b', m.team_b,
    'event', (select e.name from public.events e where e.id = m.event_id), 'cat', (select c.name from public.event_categories c where c.id = m.category_id),
    'label', m.label, 'court', m.court, 'at', m.starts_at, 'made', m.created_at, 'res', m.res,
    'base', jsonb_build_object('best', m.best, 'goal', m.goal, 'last', m.last, 'cap', m.cap),
    'started', public.match_started(m.id),
    'teams', (select jsonb_agg(jsonb_build_object('name', case i when 0 then m.name_a else m.name_b end) ||
        -- a captain gets the other team's players only after both line-ups are locked once
        case when p_level in ('org', 'help', 'cap' || i) or exists (select 1 from generate_series(1, 5) g where public.match_both_locked(m.id, g)) then jsonb_build_object(
          'own', m.own_list[i + 1],
          'count', (select count(*) from public.match_players p where p.match_id = m.id and p.side = i),
          'lib', (select count(*) from public.match_players p where p.match_id = m.id and p.side = i and p.libero),
          'nonum', case when p_level in ('org', 'cap' || i) and not m.own_list[i + 1] then
            (select coalesce(jsonb_agg(jsonb_build_object('id', case when p_level = 'org' then pr.id end, 'name', coalesce(pr.display_name, pr.legal_name, '')) order by x.requested_at), '[]') from public.team_members x join public.profiles pr on pr.id = x.player_id
              where x.team_id = case i when 0 then m.team_a else m.team_b end and x.status = 'approved' and x.jersey_number is null) else '[]'::jsonb end,
          -- the first line-up: six = sent, later / org = the captain's answer, lock = checked
          'q', case when p_level in ('org', 'help', 'cap' || i) then coalesce(
            (select 'lock' from public.match_notes l where l.match_id = m.id and l.k = 'L' and l.n = 1 and l.s = i and public.match_note_live(m.id, l.id) limit 1),
            (select case when q.body ? 'six' then 'six' else q.body->>'w' end from public.match_notes q
              where q.match_id = m.id and q.k = 'Q' and q.n = 1 and q.s = i and public.match_note_live(m.id, q.id) order by (q.body->>'at')::numeric desc, q.id desc limit 1)) end)
          || case when p_list then '{}'::jsonb else jsonb_build_object('p', (select coalesce(jsonb_agg(jsonb_build_object('n', p.num, 'l', p.libero,
               'id', case when p_level = 'org' then p.player_id end,
               'name', coalesce(p.name, pr.display_name, pr.legal_name, '')) order by p.num), '[]')
               from public.match_players p left join public.profiles pr on pr.id = p.player_id where p.match_id = m.id and p.side = i)) end
        else '{"hidden": true}'::jsonb end order by i) from generate_series(0, 1) i));
$$;

-- Every match this person may open.
create or replace function public.score_list()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r record; out jsonb := '[]';
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  for r in select x.id from public.matches x where x.res not like '%|%' and x.removed_at is null and public.match_level(x) is not null order by x.id loop
    perform public.match_fill(r.id);
  end loop;
  select coalesce(jsonb_agg(public.match_card(z.m, z.lvl, true) order by (z.m).starts_at nulls last, (z.m).created_at), '[]') into out
    from (select x as m, public.match_level(x) as lvl from public.matches x where x.removed_at is null order by x.created_at desc limit 400) z where z.lvl is not null;
  return jsonb_build_object('matches', out, 'org', public.is_admin(),
    'helper', exists (select 1 from public.match_helpers h where h.user_id = auth.uid() and h.until > now()));
end $$;

-- The one call a phone makes while a match is open: sends its new notes, gets the notes of the others.
create or replace function public.score_sync(p_match uuid, p_phone text, p_since bigint default 0, p_rev int default 0,
  p_notes jsonb default '[]', p_name text default '', p_role text default 'all', p_res text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare m public.matches; lvl text; own int; e jsonb; no text[] := '{}'; seen int; rv int; six jsonb; c int; ph text;
begin
  select * into m from public.matches where id = p_match;
  lvl := public.match_level(m);
  if lvl is null then raise exception 'not_allowed'; end if;
  if p_phone !~ '^[a-z0-9]{4,12}$' or jsonb_typeof(p_notes) <> 'array' or jsonb_array_length(p_notes) > 300 then raise exception 'bad_request'; end if;
  own := case lvl when 'cap0' then 0 when 'cap1' then 1 end;
  if p_since = 0 then perform public.match_fill(p_match); end if;
  if jsonb_array_length(p_notes) > 0 then
    -- one phone at a time per match, so the numbers in "seq" come out in order and nobody misses a note
    perform 1 from public.matches where id = p_match for update;
    select count(*) into c from public.match_notes where match_id = p_match;
    for e in select * from jsonb_array_elements(p_notes) loop
      ph := coalesce(e->>'by', p_phone);
      if jsonb_typeof(e) <> 'object' or coalesce(e->>'id', '') !~ '^[a-z0-9-]{3,40}$' or coalesce(e->>'k', '') !~ '^[PDCSBbRTLVGWXUQ]$'
         or coalesce(e->>'n', '') !~ '^[1-5]$' or coalesce(e->>'r', '') !~ '^[0-9]{1,3}$' or coalesce(e->>'at', '') !~ '^[0-9]{12,14}$'
         or ph !~ '^[a-z0-9]{4,12}$' or (e->>'k' not in ('G', 'X', 'U') and coalesce(e->>'s', '') !~ '^[01]$')
         or (e->>'k' in ('X', 'U') and jsonb_typeof(e->'ids') is distinct from 'array')
         or length(e::text) > 1500 or c >= 6000 then
        no := no || coalesce(e->>'id', ''); continue;
      end if;
      if own is not null then   -- a captain: only the own team's line-up, six different players of the list, no libero
        six := e->'six';
        if e->>'k' <> 'Q' or (e->>'s')::int <> own or not (coalesce(e->>'w', '') in ('later', 'org') or (jsonb_typeof(six) = 'array' and jsonb_array_length(six) = 6
             and (select count(distinct p.num) from public.match_players p where p.match_id = p_match and p.side = own and not p.libero and six @> to_jsonb(p.num)) = 6)) then
          no := no || (e->>'id'); continue;
        end if;
      end if;
      insert into public.match_notes (match_id, id, phone, user_id, k, n, s, body)
        values (p_match, e->>'id', ph, auth.uid(), e->>'k', (e->>'n')::int, (e->>'s')::smallint, e || jsonb_build_object('by', ph))
        on conflict (match_id, id) do nothing;
      c := c + 1;
    end loop;
  end if;
  if own is null and p_res is not null and p_res ~ '^[0-9 ,|–-]{0,60}$' and p_res <> m.res then
    update public.matches set res = p_res where id = p_match;
  end if;
  insert into public.match_phones as x (match_id, phone, user_id, name, role)
    values (p_match, p_phone, auth.uid(), left(coalesce(p_name, ''), 24), case when own is not null then lvl when p_role in ('all', 'score', 'players') then p_role else 'all' end)
    on conflict (match_id, phone) do update set name = excluded.name, role = excluded.role, seen_at = now(), user_id = excluded.user_id
    where x.name <> excluded.name or x.role <> excluded.role or x.seen_at < now() - interval '15 seconds';
  select * into m from public.matches where id = p_match;
  -- a captain's copy is read again when the other team's players become visible
  seen := case when own is not null and exists (select 1 from generate_series(1, 5) g where public.match_both_locked(p_match, g)) then 1 else 0 end;
  rv := m.rev * 2 + seen;
  return jsonb_build_object('lvl', lvl, 'rev', rv, 'no', to_jsonb(no), 'now', floor(extract(epoch from clock_timestamp()) * 1000),
    'seq', coalesce((select max(seq) from public.match_notes where match_id = p_match), 0),
    'match', case when rv <> p_rev then public.match_card(m, lvl, false) end,
    'notes', (select coalesce(jsonb_agg(q.body order by q.seq), '[]') from public.match_notes q where q.match_id = p_match and
       case when own is null then q.seq > p_since
            when q.k = 'Q' then q.s = own and q.seq > p_since
            -- the other line-up: hidden until both are locked, so it is sent again after that
            when q.k in ('L', 'R') and q.s <> own then public.match_both_locked(p_match, q.n)
            else q.seq > p_since end),
    'phones', case when own is null then (select coalesce(jsonb_agg(jsonb_build_object('id', x.phone, 'name', x.name, 'role', x.role,
       'on', x.seen_at > now() - interval '40 seconds')), '[]') from public.match_phones x where x.match_id = p_match) else '[]'::jsonb end);
end $$;

-- ---------- Organiser ----------
create or replace function public.score_save(p jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare m public.matches; a public.teams; b public.teams; pr boolean := coalesce((p->>'practice')::boolean, false); locked boolean; out uuid;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p->>'id' is not null then
    select * into m from public.matches where id = (p->>'id')::uuid and removed_at is null for update;
    if m.id is null then raise exception 'not_found'; end if;
    locked := public.match_started(m.id); pr := m.practice;
  end if;
  if pr then
    a.name := coalesce(m.name_a, 'Practice A'); b.name := coalesce(m.name_b, 'Practice B');
  else
    select * into a from public.teams where id = (p->>'team_a')::uuid and status <> 'withdrawn';
    select * into b from public.teams where id = (p->>'team_b')::uuid and status <> 'withdrawn';
    if a.id is null or b.id is null then raise exception 'not_found'; end if;
    if a.id = b.id or a.category_id <> b.category_id then raise exception 'match_teams'; end if;
  end if;
  if m.id is null then
    insert into public.matches (practice, event_id, category_id, team_a, team_b, name_a, name_b, label, court, starts_at, best, goal, last, cap, created_by)
      values (pr, a.event_id, a.category_id, a.id, b.id, a.name, b.name, nullif(trim(p->>'label'), ''), nullif(trim(p->>'court'), ''), (p->>'at')::timestamptz,
              (p->>'best')::int, (p->>'goal')::int, (p->>'last')::int, (p->>'cap')::int, auth.uid()) returning id into out;
    if pr then
      insert into public.match_players (match_id, side, num, name, libero)
        select out, s, n, case s when 0 then 'A' else 'B' end || n, n = 12 from generate_series(0, 1) s, generate_series(1, 12) n;
    end if;
  else
    out := m.id;
    if locked and ((a.id, b.id) is distinct from (m.team_a, m.team_b) and not pr
                   or ((p->>'best')::int, (p->>'goal')::int, (p->>'last')::int, (p->>'cap')::int) is distinct from (m.best, m.goal, m.last, m.cap)) then
      raise exception 'match_started';   -- the rules of a running match are changed inside the match, with a note in the history
    end if;
    if not pr then
      if a.id is distinct from m.team_a then delete from public.match_players where match_id = out and side = 0; m.own_list[1] := false; end if;
      if b.id is distinct from m.team_b then delete from public.match_players where match_id = out and side = 1; m.own_list[2] := false; end if;
    end if;
    update public.matches set event_id = case when pr then event_id else a.event_id end, category_id = case when pr then category_id else a.category_id end,
      team_a = a.id, team_b = b.id, name_a = a.name, name_b = b.name, label = nullif(trim(p->>'label'), ''), court = nullif(trim(p->>'court'), ''),
      starts_at = (p->>'at')::timestamptz, best = (p->>'best')::int, goal = (p->>'goal')::int, last = (p->>'last')::int, cap = (p->>'cap')::int,
      own_list = m.own_list, rev = rev + 1 where id = out;
  end if;
  perform public.match_fill(out);
  return out;
end $$;

-- The team list of one match: null = the website's list again. After the first locked line-up players can only be added.
create or replace function public.score_roster(p_match uuid, p_side int, p_players jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare m public.matches; t uuid;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into m from public.matches where id = p_match and removed_at is null for update;
  if m.id is null or p_side not in (0, 1) then raise exception 'not_found'; end if;
  t := case p_side when 0 then m.team_a else m.team_b end;
  if p_players is null then
    if public.match_started(p_match) or t is null then raise exception 'match_started'; end if;
    m.own_list[p_side + 1] := false;
    update public.matches set own_list = m.own_list, rev = rev + 1 where id = p_match;
    delete from public.match_players where match_id = p_match and side = p_side;
    perform public.match_fill(p_match); return;
  end if;
  if (select count(*) <> count(distinct x->>'n') or count(*) > 20 from jsonb_array_elements(p_players) x) then raise exception 'jersey_taken'; end if;
  if public.match_started(p_match) and exists (select 1 from public.match_players o where o.match_id = p_match and o.side = p_side
       and not exists (select 1 from jsonb_array_elements(p_players) x where (x->>'n')::int = o.num and (x->>'l')::boolean = o.libero
                        and nullif(x->>'id', '')::uuid is not distinct from o.player_id)) then raise exception 'match_started'; end if;
  delete from public.match_players where match_id = p_match and side = p_side;
  insert into public.match_players (match_id, side, num, player_id, name, libero)
    select p_match, p_side, (x->>'n')::int, w.player_id, case when w.player_id is null then nullif(left(trim(x->>'name'), 60), '') end, coalesce((x->>'l')::boolean, false)
      from jsonb_array_elements(p_players) x
      left join public.team_members w on w.team_id = t and w.player_id = nullif(x->>'id', '')::uuid;
  m.own_list[p_side + 1] := true;
  update public.matches set own_list = m.own_list, rev = rev + 1 where id = p_match;
end $$;

-- A match without points is deleted. One with points is only hidden: the history stays in the database.
create or replace function public.score_remove(p_match uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if exists (select 1 from public.matches where id = p_match and (practice or not public.match_started(id))) then delete from public.matches where id = p_match;
  else update public.matches set removed_at = now() where id = p_match; end if;
end $$;

-- ---------- Helpers ----------
create or replace function public.score_code(p_event uuid, p_new boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if not exists (select 1 from public.events where id = p_event) then raise exception 'not_found'; end if;
  if p_new then
    insert into public.match_codes (event_id, code, expires_at) values (p_event, 'S-' || public.random_code(8), now() + interval '7 days')
      on conflict (event_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  end if;
  return jsonb_build_object('code', (select code from public.match_codes where event_id = p_event and expires_at > now()),
    'until', (select expires_at from public.match_codes where event_id = p_event and expires_at > now()),
    'helpers', (select coalesce(jsonb_agg(jsonb_build_object('id', h.user_id, 'name', coalesce(pr.display_name, pr.legal_name, pr.email), 'until', h.until) order by h.created_at), '[]')
                  from public.match_helpers h join public.profiles pr on pr.id = h.user_id where h.event_id = p_event));
end $$;
create or replace function public.score_join(p_code text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare c public.match_codes; e public.events;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into c from public.match_codes where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')) and expires_at > now();
  if c.code is null then raise exception 'score_code_invalid'; end if;
  select * into e from public.events where id = c.event_id;
  insert into public.match_helpers (event_id, user_id, until)
    values (c.event_id, auth.uid(), greatest(now() + interval '7 days', ((coalesce(e.ends_on, e.starts_on, current_date) + 3)::timestamp at time zone 'Asia/Dhaka')))
    on conflict (event_id, user_id) do update set until = excluded.until;
  return e.name;
end $$;
create or replace function public.score_helper_remove(p_event uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from public.match_helpers where event_id = p_event and user_id = p_user;
end $$;

-- Only these are for the page; the rest is closed.
do $$ declare r record; begin
  for r in select p.oid::regprocedure sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
      and (p.proname like 'match\_%' or p.proname in ('score_list', 'score_sync', 'score_save', 'score_roster', 'score_remove', 'score_code', 'score_join', 'score_helper_remove')) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname like 'score\_%' then execute format('grant execute on function %s to authenticated', r.sig); end if;
  end loop;
end $$;
