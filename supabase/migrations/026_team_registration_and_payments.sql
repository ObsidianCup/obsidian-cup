-- =====================================================================
-- Obsidian Cup — 026: team registration and payments on the website
-- Safe to re-run. Run after 025_two_categories_and_spelling.sql.
--
-- Owner, 30 Nov 2026 (docs/NEXT-BUILD-PLAN.md, section 9): one flow on the site
-- instead of forms, screenshots and a notebook.
-- * Any player can start a team in an open category (no captain code needed;
--   organiser codes from 009 still work). The website checks eligibility.
-- * Prices by date: early / regular / late, worked out by the database.
-- * One official bKash number per event, shown on the team page.
-- * The captain enters the transaction ID; an organiser marks it received.
-- * A team is confirmed only when it has paid and every player is ready
--   (ID checked, photo approved, eligible) and the squad is big enough.
-- * Unpaid teams lose their slot after the event's payment window (48 h);
--   the oldest waitlist team then gets 24 hours to pay.
-- * Confirmed team lists are public 5 days before the first day.
-- =====================================================================

-- ---------- events: prices, payment number, payment window ----------
alter table public.events add column if not exists price_early int check (price_early between 0 and 1000000);
alter table public.events add column if not exists early_until timestamptz;
alter table public.events add column if not exists price_late int check (price_late between 0 and 1000000);
alter table public.events add column if not exists late_from timestamptz;
alter table public.events add column if not exists payment_number text check (payment_number ~ '^01[3-9][0-9]{8}$');
alter table public.events add column if not exists pay_hours int not null default 48 check (pay_hours between 1 and 336);
-- fee_bdt (009) is the regular price.

create or replace function public.event_price(p_event uuid, p_at timestamptz default now())
returns int language sql stable security definer set search_path = '' as $$
  select case
    when e.price_early is not null and e.early_until is not null and p_at < e.early_until then e.price_early
    when e.price_late is not null and e.late_from is not null and p_at >= e.late_from then e.price_late
    else e.fee_bdt end
  from public.events e where e.id = p_event;
$$;
revoke all on function public.event_price(uuid, timestamptz) from public, anon;   -- logged-in only (014: visitors run no database function)
grant execute on function public.event_price(uuid, timestamptz) to authenticated;

-- ---------- teams: waitlist, slot held until, paid ----------
alter table public.teams drop constraint if exists teams_status_check;
alter table public.teams add constraint teams_status_check check (status in ('forming', 'submitted', 'confirmed', 'withdrawn', 'waitlist'));
alter table public.teams add column if not exists slot_held_until timestamptz;
alter table public.teams add column if not exists paid_at timestamptz;
alter table public.teams add column if not exists released_at timestamptz;

-- teams that hold (or wait for) a place in a category
create or replace function public.category_teams_holding(p_category uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.teams where category_id = p_category and status in ('forming', 'submitted', 'confirmed');
$$;
revoke all on function public.category_teams_holding(uuid) from public, anon, authenticated;

-- Any player starts a team in an open category.
create or replace function public.start_team(p_category uuid, p_team_name text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare cat public.event_categories; ev public.events; t uuid; why text; jc text; is_full boolean;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into cat from public.event_categories where id = p_category;
  if cat.id is null then raise exception 'not_found'; end if;
  select * into ev from public.events where id = cat.event_id;
  if not public.registration_open(ev.id) then raise exception 'registration_closed'; end if;
  if char_length(trim(coalesce(p_team_name, ''))) not between 2 and 40 then raise exception 'team_name_required'; end if;
  why := public.eligibility(auth.uid(), cat.id);
  if why is not null then raise exception 'not_eligible_%', why; end if;
  if exists (select 1 from public.team_members where category_id = cat.id and player_id = auth.uid() and status in ('requested', 'approved')) then
    raise exception 'already_in_team';
  end if;
  is_full := cat.team_slots is not null and public.category_teams_holding(cat.id) >= cat.team_slots;
  loop
    jc := 'T-' || public.random_code(6);
    exit when not exists (select 1 from public.teams where join_code = jc);
  end loop;
  insert into public.teams (category_id, event_id, name, captain_id, join_code, status, slot_held_until)
  values (cat.id, cat.event_id, trim(p_team_name), auth.uid(), jc,
          case when is_full then 'waitlist' else 'forming' end,
          case when is_full then null else now() + make_interval(hours => ev.pay_hours) end)
  returning id into t;
  insert into public.team_members (team_id, player_id, event_id, status, decided_at)
  values (t, auth.uid(), cat.event_id, 'approved', now());
  return t;
exception when unique_violation then
  raise exception 'team_name_taken';
end;
$$;
revoke all on function public.start_team(uuid, text) from public, anon;
grant execute on function public.start_team(uuid, text) to authenticated;

-- ---------- payments ----------
create table if not exists public.team_payments (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  txid text not null check (txid ~ '^[A-Z0-9]{8,12}$'),
  amount int not null check (amount between 1 and 1000000),
  from_last4 text check (from_last4 ~ '^[0-9]{4}$'),
  status text not null default 'waiting' check (status in ('waiting', 'received', 'rejected')),
  note text check (char_length(note) <= 300),
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz
);
-- a transaction ID can only ever be used once
create unique index if not exists team_payments_txid_once on public.team_payments (txid) where status <> 'rejected';
alter table public.team_payments enable row level security;
revoke all on public.team_payments from anon, authenticated;
grant select on public.team_payments to authenticated;
drop policy if exists "team payments: team or admin" on public.team_payments;
create policy "team payments: team or admin" on public.team_payments for select to authenticated
  using ((select public.is_admin()) or public.is_team_member(team_id)
         or exists (select 1 from public.teams t where t.id = team_id and t.captain_id = (select auth.uid())));

create or replace function public.submit_payment(p_team uuid, p_txid text, p_from_last4 text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; id_out uuid; amt int; tx text := upper(regexp_replace(coalesce(p_txid, ''), '\s', '', 'g'));
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.id is null then raise exception 'not_found'; end if;
  if tm.captain_id is distinct from auth.uid() then raise exception 'not_captain'; end if;
  if tm.status not in ('forming', 'submitted') then raise exception 'team_not_payable'; end if;
  if tm.paid_at is not null then raise exception 'already_paid'; end if;
  if tx !~ '^[A-Z0-9]{8,12}$' then raise exception 'txid_invalid' using hint = 'A bKash transaction ID has 8 to 12 letters and numbers.'; end if;
  if nullif(p_from_last4, '') is not null and p_from_last4 !~ '^[0-9]{4}$' then raise exception 'last4_invalid'; end if;
  if exists (select 1 from public.team_payments where team_id = p_team and status = 'waiting') then
    raise exception 'payment_waiting' using hint = 'A payment is already waiting for the organisers.';
  end if;
  amt := public.event_price(tm.event_id, now());
  if amt is null then raise exception 'no_price'; end if;
  insert into public.team_payments (team_id, txid, amount, from_last4, submitted_by)
  values (p_team, tx, amt, nullif(p_from_last4, ''), auth.uid()) returning id into id_out;
  update public.teams set status = 'submitted' where id = p_team and status = 'forming';
  return id_out;
exception when unique_violation then
  raise exception 'txid_used' using hint = 'This transaction ID has already been used.';
end;
$$;
revoke all on function public.submit_payment(uuid, text, text) from public, anon;
grant execute on function public.submit_payment(uuid, text, text) to authenticated;

-- Is the team ready to be confirmed? null = yes, otherwise a reason.
create or replace function public.team_ready_problem(p_team uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare tm public.teams; cat public.event_categories; n int; bad int;
begin
  select * into tm from public.teams where id = p_team;
  if tm.id is null then return 'not_found'; end if;
  if tm.paid_at is null then return 'not_paid'; end if;
  select * into cat from public.event_categories where id = tm.category_id;
  select count(*) into n from public.team_members where team_id = p_team and status = 'approved';
  if n < cat.min_players then return 'too_few_players'; end if;
  select count(*) into bad from public.team_members m where m.team_id = p_team and m.status = 'approved'
     and public.final_list_problem(m.player_id, tm.category_id) is not null;
  if bad > 0 then return 'players_not_ready'; end if;
  return null;
end;
$$;
revoke all on function public.team_ready_problem(uuid) from public, anon;
grant execute on function public.team_ready_problem(uuid) to authenticated;

-- Confirm every paid team that is ready (organiser button, and every hour).
create or replace function public.confirm_ready_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'not_admin'; end if;
  for r in select id from public.teams where status in ('forming', 'submitted') and paid_at is not null loop
    if public.team_ready_problem(r.id) is null then
      update public.teams set status = 'confirmed' where id = r.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.confirm_ready_teams() from public, anon;
grant execute on function public.confirm_ready_teams() to authenticated;

create or replace function public.admin_decide_payment(p_payment uuid, p_received boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare pay public.team_payments;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into pay from public.team_payments where id = p_payment for update;
  if pay.id is null then raise exception 'not_found'; end if;
  update public.team_payments set status = case when p_received then 'received' else 'rejected' end,
         note = left(p_note, 300), decided_by = auth.uid(), decided_at = now()
   where id = p_payment;
  if p_received then
    update public.teams set paid_at = now(), slot_held_until = null where id = pay.team_id;
    perform public.confirm_ready_teams();
  else
    -- turned down: the team can send a corrected transaction ID before its slot runs out
    update public.teams set status = 'forming' where id = pay.team_id and status = 'submitted';
  end if;
  return (select status from public.teams where id = pay.team_id);
end;
$$;
revoke all on function public.admin_decide_payment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_payment(uuid, boolean, text) to authenticated;

create or replace function public.admin_payment_queue()
returns table (payment_id uuid, team_id uuid, team_name text, event_name text, category text, txid text,
               amount int, from_last4 text, submitted_at timestamptz, captain_code text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select p.id, t.id, t.name, e.name, c.name, p.txid, p.amount, p.from_last4, p.submitted_at, pr.player_code
      from public.team_payments p
      join public.teams t on t.id = p.team_id
      join public.events e on e.id = t.event_id
      join public.event_categories c on c.id = t.category_id
      left join public.profiles pr on pr.id = t.captain_id
     where p.status = 'waiting'
     order by p.submitted_at;
end;
$$;
revoke all on function public.admin_payment_queue() from public, anon;
grant execute on function public.admin_payment_queue() to authenticated;

-- ---------- slots: release unpaid teams, offer to the waitlist ----------
create or replace function public.release_unpaid_teams()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; n int := 0; nxt public.teams; cat public.event_categories;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'not_admin'; end if;
  for r in select t.* from public.teams t
            where t.status in ('forming', 'submitted') and t.paid_at is null
              and t.slot_held_until is not null and t.slot_held_until < now()
              and not exists (select 1 from public.team_payments p where p.team_id = t.id and p.status = 'waiting') loop
    update public.teams set status = 'withdrawn', released_at = now() where id = r.id;
    n := n + 1;
  end loop;
  -- fill free places from the waitlist, oldest first; they get 24 hours
  for cat in select c.* from public.event_categories c
              where exists (select 1 from public.teams w where w.category_id = c.id and w.status = 'waitlist') loop
    while cat.team_slots is null or public.category_teams_holding(cat.id) < cat.team_slots loop
      select * into nxt from public.teams where category_id = cat.id and status = 'waitlist' order by created_at limit 1;
      exit when nxt.id is null;
      update public.teams set status = 'forming', slot_held_until = now() + interval '24 hours' where id = nxt.id;
      nxt := null;
    end loop;
  end loop;
  return n;
end;
$$;
revoke all on function public.release_unpaid_teams() from public, anon;
grant execute on function public.release_unpaid_teams() to authenticated;

-- A waitlist team keeps its members, but they cannot pay until offered a place.
create or replace function public.teams_waitlist_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'confirmed' and new.paid_at is null then
    raise exception 'team_not_paid' using hint = 'A team is confirmed only after its payment is received.';
  end if;
  return new;
end;
$$;
drop trigger if exists teams_waitlist_guard on public.teams;
create trigger teams_waitlist_guard before insert or update on public.teams
  for each row execute function public.teams_waitlist_guard();

-- ---------- what players see ----------
-- Open events and categories with today's price and places left.
create or replace function public.open_categories()
returns table (category_id uuid, event_id uuid, event_name text, sport text, starts_on date, ends_on date, venue text,
               category text, gender text, min_age int, max_age int, levels text[], min_players int, max_players int,
               price int, payment_number text, team_slots int, places_left int, registration_closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, e.id, e.name, e.sport, e.starts_on, e.ends_on, e.venue, c.name, c.gender, c.min_age, c.max_age,
         public.category_levels(c), c.min_players, c.max_players, public.event_price(e.id, now()), e.payment_number,
         c.team_slots, case when c.team_slots is null then null else greatest(c.team_slots - public.category_teams_holding(c.id), 0) end,
         e.registration_closes_at
    from public.events e join public.event_categories c on c.event_id = e.id
   where public.registration_open(e.id)
   order by e.starts_on, c.name;
$$;
revoke all on function public.open_categories() from public, anon;   -- logged-in only (014: visitors run no database function)
grant execute on function public.open_categories() to authenticated;

-- The player's own teams, with everything the team page needs.
create or replace function public.my_teams()
returns table (team_id uuid, team_name text, join_code text, status text, is_captain boolean, my_status text,
               event_name text, category text, starts_on date, price int, payment_number text, slot_held_until timestamptz,
               paid_at timestamptz, payment_status text, ready_problem text, players int, min_players int, max_players int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, case when t.captain_id = auth.uid() then t.join_code end, t.status, t.captain_id = auth.uid(), m.status,
         e.name, c.name, e.starts_on, public.event_price(e.id, now()), e.payment_number, t.slot_held_until, t.paid_at,
         (select p.status from public.team_payments p where p.team_id = t.id order by p.submitted_at desc limit 1),
         public.team_ready_problem(t.id),
         (select count(*)::int from public.team_members x where x.team_id = t.id and x.status = 'approved'),
         c.min_players, c.max_players
    from public.team_members m
    join public.teams t on t.id = m.team_id
    join public.events e on e.id = t.event_id
    join public.event_categories c on c.id = t.category_id
   where m.player_id = auth.uid() and m.status in ('requested', 'approved') and t.status <> 'withdrawn'
   order by e.starts_on, t.name;
$$;
revoke all on function public.my_teams() from public, anon;
grant execute on function public.my_teams() to authenticated;

-- A team's name and category from its join link (before joining).
create or replace function public.team_by_code(p_join_code text)
returns table (team_name text, event_name text, category text, status text)
language sql stable security definer set search_path = '' as $$
  select t.name, e.name, c.name, t.status
    from public.teams t join public.events e on e.id = t.event_id join public.event_categories c on c.id = t.category_id
   where t.join_code = upper(trim(coalesce(p_join_code, ''))) and t.status <> 'withdrawn';
$$;
revoke all on function public.team_by_code(text) from public, anon;
grant execute on function public.team_by_code(text) to authenticated;

-- Confirmed team lists, public from 5 days before the first day (Rules page).
create or replace function public.public_team_lists(p_event uuid)
returns table (category text, team_name text, players text[])
language sql stable security definer set search_path = '' as $$
  select c.name, t.name,
         array(select coalesce(p.display_name, p.legal_name) from public.team_members m join public.profiles p on p.id = m.player_id
                where m.team_id = t.id and m.status = 'approved' order by coalesce(p.display_name, p.legal_name))
    from public.teams t join public.events e on e.id = t.event_id join public.event_categories c on c.id = t.category_id
   where t.event_id = p_event and t.status = 'confirmed' and e.starts_on is not null and current_date >= e.starts_on - 5
   order by c.name, t.name;
$$;
revoke all on function public.public_team_lists(uuid) from public, anon;   -- logged-in only (014: visitors run no database function)
grant execute on function public.public_team_lists(uuid) to authenticated;

-- Organisers: every team of an event with its state.
create or replace function public.admin_event_teams(p_event uuid)
returns table (team_id uuid, team_name text, category text, status text, captain_code text, players int,
               paid_at timestamptz, slot_held_until timestamptz, ready_problem text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select t.id, t.name, c.name, t.status, pr.player_code,
           (select count(*)::int from public.team_members x where x.team_id = t.id and x.status = 'approved'),
           t.paid_at, t.slot_held_until, public.team_ready_problem(t.id), t.created_at
      from public.teams t join public.event_categories c on c.id = t.category_id
      left join public.profiles pr on pr.id = t.captain_id
     where t.event_id = p_event
     order by c.name, t.status, t.created_at;
end;
$$;
revoke all on function public.admin_event_teams(uuid) from public, anon;
grant execute on function public.admin_event_teams(uuid) to authenticated;



-- ---------- squads stay editable after sending payment and on the waitlist (until confirmed) ----------
create or replace function public.captain_decide(p_team uuid, p_player uuid, p_approve boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; cat public.event_categories; n int;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if tm.status not in ('forming', 'submitted', 'waitlist') and not public.is_admin() then raise exception 'team_locked'; end if;
  select * into cat from public.event_categories where id = tm.category_id;
  if p_approve then
    select count(*) into n from public.team_members where team_id = p_team and status = 'approved';
    if n >= cat.max_players then raise exception 'squad_full'; end if;
    if public.eligibility(p_player, cat.id) is not null then raise exception 'not_eligible_%', public.eligibility(p_player, cat.id); end if;
  end if;
  update public.team_members set status = case when p_approve then 'approved' else 'declined' end, decided_at = now()
   where team_id = p_team and player_id = p_player and status = 'requested';
  if not found then raise exception 'no_request'; end if;
end;
$$;

create or replace function public.captain_remove(p_team uuid, p_player uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if p_player = tm.captain_id then raise exception 'cannot_remove_captain'; end if;
  if tm.status not in ('forming', 'submitted', 'waitlist') and not public.is_admin() then raise exception 'team_locked'; end if;
  update public.team_members set status = 'removed', decided_at = now(), jersey_number = null, special = false
   where team_id = p_team and player_id = p_player and status in ('requested', 'approved');
end;
$$;

create or replace function public.captain_set_player(p_team uuid, p_player uuid, p_jersey smallint, p_special boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams; cat public.event_categories; n int;
begin
  select * into tm from public.teams where id = p_team for update;
  if tm.captain_id is distinct from auth.uid() and not public.is_admin() then raise exception 'not_captain'; end if;
  if tm.status not in ('forming', 'submitted', 'waitlist') and not public.is_admin() then raise exception 'team_locked'; end if;
  select * into cat from public.event_categories where id = tm.category_id;
  if p_special then
    if cat.special_role is null then raise exception 'no_special_role'; end if;
    select count(*) into n from public.team_members
     where team_id = p_team and status = 'approved' and special and player_id <> p_player;
    if cat.max_special is not null and n >= cat.max_special then raise exception 'special_limit'; end if;
  end if;
  update public.team_members set jersey_number = p_jersey, special = coalesce(p_special, false)
   where team_id = p_team and player_id = p_player and status = 'approved';
  if not found then raise exception 'not_in_team'; end if;
exception when unique_violation then
  raise exception 'jersey_taken';
end;
$$;

create or replace function public.leave_team(p_team uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare tm public.teams;
begin
  select * into tm from public.teams where id = p_team;
  if tm.captain_id = auth.uid() then raise exception 'captain_cannot_leave'; end if;
  if tm.status not in ('forming', 'submitted', 'waitlist') then raise exception 'team_locked'; end if;
  update public.team_members set status = 'left', decided_at = now(), jersey_number = null, special = false
   where team_id = p_team and player_id = auth.uid() and status in ('requested', 'approved');
end;
$$;

-- ---------- timed jobs (need Supabase's pg_cron; skipped quietly without it) ----------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$select cron.schedule('oc-release-unpaid', '*/15 * * * *', 'select public.release_unpaid_teams()')$c$;
    execute $c$select cron.schedule('oc-confirm-ready', '7 * * * *', 'select public.confirm_ready_teams()')$c$;
    raise notice 'Slot release and team confirmation scheduled.';
  else
    raise notice 'pg_cron is off: slot release and confirmation are not scheduled (the organiser page buttons still work).';
  end if;
exception when others then
  raise notice 'Timed jobs not scheduled: %', sqlerrm;
end $$;
