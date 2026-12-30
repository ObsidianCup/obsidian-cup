// Security tests for the Supabase setup, run against an in-memory Postgres
// with Supabase's auth pieces simulated. Usage (from a folder with
// @electric-sql/pglite installed):  node rls_test.mjs <repo-root>
import { PGlite } from '@electric-sql/pglite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || '.';
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('  ok   ', name); } else { fail++; console.log('  FAIL ', name); } };
const expectError = async (sql, params, pattern, name) => {
  try { await db.query(sql, params); ok(false, name + ' (no error)'); }
  catch (e) { ok(pattern.test(e.message), name + (pattern.test(e.message) ? '' : ' — got: ' + e.message)); }
};

// --- Simulate Supabase -------------------------------------------------
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz,
    raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant execute on function auth.jwt() to anon, authenticated;
  -- stand-in for Supabase Storage (only what the photo rules need)
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid());
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant execute on function storage.foldername(text) to authenticated;
`);
const as = async (who, aal = 'aal1') => {   // who: uuid | 'anon' | null(owner); aal2 = passed two-step login
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims', '', false)`);
  if (who === null) { await db.query(`select set_config('request.jwt.claim.sub', '', false)`); return; }
  if (who === 'anon') { await db.query(`select set_config('request.jwt.claim.sub', '', false)`); await db.exec('set role anon'); return; }
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [who]);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: who, aal })]);
  await db.exec('set role authenticated');
};
// Logged in `mins` minutes ago (Supabase records the sign-in time in "amr").
const asLogin = async (who, mins) => {
  await as(who);
  const at = Math.floor(Date.now() / 1000) - mins * 60;
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: who, aal: 'aal1', amr: [{ method: 'password', timestamp: at }] })]);
};

await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/001_foundation.sql'), 'utf8'));
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/001_foundation.sql'), 'utf8')); // re-run is safe
for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) {
  await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
}
await db.exec(fs.readFileSync(path.join(root, 'supabase/seed/legal_documents.sql'), 'utf8'));
for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) {   // whole setup re-run is safe
  await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
}
// The older blocks test payments with players who are not ready. "Ready first, then pay" has its own block, (044), which puts the real rule back.
await db.exec(`create or replace function public.team_pay_problem(p_team uuid) returns text language sql stable security definer set search_path = '' as 'select null::text'`);
console.log('setup ran twice without errors');

// --- Users -------------------------------------------------------------
const mk = async (email, confirmed = true) =>
  (await db.query(`insert into auth.users (email, email_confirmed_at) values ($1, $2) returning id`,
    [email, confirmed ? new Date() : null])).rows[0].id;
const A = await mk('alice@example.com');
const B = await mk('bob@example.com');
const ADMIN = await mk('ObsidianCup.Official@gmail.com');
const KID = await mk('kid@example.com');

await as(null);
ok((await db.query('select count(*)::int n from public.profiles')).rows[0].n === 4, 'sign-up creates an empty profile for each user');

console.log('\nPlayer A, own profile');
await as(A);
await db.query(`update public.profiles set legal_name = 'Alice Bonnie Carter', date_of_birth = '2000-05-01', phone = '+880 1711 000000' where id = $1`, [A]);
let me = (await db.query('select * from public.profiles where id = $1', [A])).rows[0];
ok(/^OC-ABC[2-9]{3}$/.test(me.player_code), 'player code made from initials: ' + me.player_code);
await db.query(`update public.profiles set legal_name = 'Zed Q' where id = $1`, [A]);
me = (await db.query('select * from public.profiles where id = $1', [A])).rows[0];
ok(/^OC-ABC/.test(me.player_code), 'player code never changes after a name change');
await expectError(`update public.profiles set player_code = 'OC-HACK1' where id = $1`, [A], /permission denied/, 'cannot set own player code');
await expectError(`update public.profiles set verified_at = now() where id = $1`, [A], /permission denied/, 'cannot verify self');
await expectError(`update public.profiles set email = 'x@y.z' where id = $1`, [A], /permission denied/, 'cannot change stored email directly');
await expectError(`update public.profiles set phone = 'not a phone' where id = $1`, [A], /check constraint/, 'invalid phone rejected');

console.log('\nPlayer A, other people\'s data');
ok((await db.query('select * from public.profiles where id = $1', [B])).rows.length === 0, 'cannot read another player');
ok((await db.query('select * from public.profiles')).rows.length === 1, 'listing all profiles shows only own');
const upd = await db.query(`update public.profiles set legal_name = 'Hacked' where id = $1`, [B]);
ok(upd.affectedRows === 0, 'cannot edit another player');
await expectError(`delete from public.profiles where id = $1`, [A], /permission denied/, 'cannot delete profiles');
await expectError(`insert into public.profiles (id) values (gen_random_uuid())`, [], /permission denied/, 'cannot create profiles directly');
await expectError(`select * from public.admins`, [], /permission denied/, 'cannot read admin list');
await expectError(`insert into public.admins values ('alice@example.com')`, [], /permission denied/, 'cannot make self admin');
ok((await db.query('select * from public.email_queue')).rows.length === 0, 'cannot read email queue');
ok((await db.query('select public.is_admin() a')).rows[0].a === false, 'is_admin false for a player');
ok((await db.query('select public.is_admin_email() a')).rows[0].a === false, 'is_admin_email false for a player');
await as(A, 'aal2');
ok((await db.query('select public.is_admin() a')).rows[0].a === false, 'a player with two-step login is still not admin');
await as(A);
await expectError(`select public.admin_set_verified($1, true)`, [B], /not_admin/, 'admin action refused for a player');

console.log('\nConsent records');
await db.query(`insert into public.consent_records (doc_key, doc_version, doc_lang) values ('terms','1.0','en')`);
const c = (await db.query(`select * from public.consent_records`)).rows;
ok(c.length === 1 && c[0].user_id === A && c[0].email === 'alice@example.com' && c[0].doc_sha256?.length === 64, 'consent stamped with own id, email and fingerprint');
await expectError(`insert into public.consent_records (user_id, doc_key, doc_version, doc_lang) values ($1,'terms','1.0','en')`, [B], /permission denied/, 'cannot record consent as someone else');
await expectError(`update public.consent_records set choice = 'declined'`, [], /permission denied/, 'consent records cannot be edited');
await expectError(`delete from public.consent_records`, [], /permission denied/, 'consent records cannot be deleted');
await expectError(`insert into public.consent_records (doc_key, doc_version, doc_lang) values ('fake','9','en')`, [], /foreign key/, 'cannot consent to a document that does not exist');
ok((await db.query(`select * from public.my_consents`)).rows.length === 1, 'my_consents shows own latest choices');

console.log('\nPlayer B');
await as(B);
await db.query(`insert into public.consent_records (doc_key, doc_version, doc_lang) values ('privacy','1.0','en')`);
ok((await db.query(`select * from public.consent_records`)).rows.length === 1, 'B sees only own consent records');
ok((await db.query(`select * from public.my_consents`)).rows.length === 1, 'B my_consents only own');
await db.query(`update public.profiles set legal_name = 'Bob Dylan', date_of_birth = '1999-01-01' where id = $1`, [B]);

console.log('\nUnder 13');
await as(KID);
await db.query(`update public.profiles set legal_name = 'Kid Kay', date_of_birth = $2 where id = $1`, [KID, new Date(Date.now() - 10 * 365.25 * 864e5).toISOString().slice(0, 10)]);
await expectError(`update public.profiles set phone = '+8801711000000' where id = $1`, [KID], /guardian_required_under_13/, 'under-13 cannot add phone before guardian consent');
await expectError(`update public.profiles set media_feature = true where id = $1`, [KID], /guardian_required_under_13/, 'under-13 cannot opt into media feature');

console.log('\nAnonymous visitor');
await as('anon');
await expectError(`select * from public.profiles`, [], /permission denied/, 'anon cannot read profiles');
await expectError(`select * from public.consent_records`, [], /permission denied/, 'anon cannot read consent records');
ok((await db.query(`select count(*)::int n from public.legal_documents`)).rows[0].n >= 10, 'anon can read the list of legal documents');

console.log('\nAdmin without the two-step code');
await as(ADMIN, 'aal1');
ok((await db.query('select public.is_admin() a')).rows[0].a === false, 'admin password alone gives no admin powers');
ok((await db.query('select public.is_admin_email() a')).rows[0].a === true, 'admin page can tell it should ask for the code');
ok((await db.query('select * from public.profiles')).rows.length === 1, 'without the code an admin sees only their own profile');
await expectError(`select public.admin_set_verified($1, true)`, [B], /not_admin/, 'without the code admin actions are refused');

console.log('\nAdmin');
await as(ADMIN, 'aal2');
ok((await db.query('select public.is_admin() a')).rows[0].a === true, 'admin recognised (email case ignored)');
ok((await db.query('select * from public.profiles')).rows.length === 4, 'admin sees all profiles');
await expectError(`select public.admin_set_verified($1, true)`, [B], /use_admin_check_id/, 'verifying without an ID check is refused (019)');
await as(null);
await db.query(`update public.profiles set avatar_version = 1, gender = 'male' where id = $1`, [B]);
await db.query(`insert into public.id_submissions (player_id, id_type, id_number) values ($1, 'passport', 'BB1234567')`, [B]);
await as(ADMIN, 'aal2');
await db.query(`select public.admin_check_id($1, 'Bob Dylan', '1999-01-01', 'male')`, [B]);
ok((await db.query('select verified_at from public.profiles where id = $1', [B])).rows[0].verified_at !== null, 'admin can verify a player');
ok((await db.query('select * from public.email_queue')).rows.filter(r => r.template === 'welcome').length === 3, 'welcome emails queued for players with codes');
await as(B);
await expectError(`update public.profiles set date_of_birth = '2010-01-01' where id = $1`, [B], /locked_after_verification/, 'verified player cannot change date of birth');
await db.query(`update public.profiles set phone = '+8801800000000' where id = $1`, [B]);
ok((await db.query('select phone from public.profiles where id = $1', [B])).rows[0].phone === '+8801800000000', 'verified player can still edit phone');

console.log('\nUnconfirmed email pretending to be admin');
await as(null);
await db.query(`delete from auth.users where id = $1`, [ADMIN]);
const FAKE = await mk('obsidiancup.official@gmail.com', false);
await as(FAKE, 'aal2');
ok((await db.query('select public.is_admin() a')).rows[0].a === false, 'unconfirmed admin email gets no admin rights');

console.log('\nReserved and changed player codes');
await as(null);
await db.query(`insert into public.reserved_player_codes (email, code) values ('uriana@example.com', 'OC-UF023')`);
const U = await mk('Uriana@Example.com');
await as(U);
await expectError(`select * from public.reserved_player_codes`, [], /permission denied/, 'players cannot see reserved codes');
await db.query(`update public.profiles set legal_name = 'Uriana Faiha' where id = $1`, [U]);
ok((await db.query('select player_code from public.profiles where id = $1', [U])).rows[0].player_code === 'OC-UF023', 'reserved code given on first name save');
await as(null);
const Other = await mk('other@example.com');
await as(Other);
await db.query(`update public.profiles set legal_name = 'Ursula Fox' where id = $1`, [Other]);
ok((await db.query('select player_code from public.profiles where id = $1', [Other])).rows[0].player_code !== 'OC-UF023', 'nobody else gets a reserved code');
await as(null);
await db.query(`update public.profiles set player_code = 'OC-ZZ999' where id = $1`, [A]);
ok((await db.query('select player_code from public.profiles where id = $1', [A])).rows[0].player_code === 'OC-ZZ999', 'organiser (SQL Editor) can change a code');
const q = (await db.query(`select data->>'player_code' c from public.email_queue where to_email = 'alice@example.com' and template = 'welcome'`)).rows;
ok(q.length === 1 && q[0].c === 'OC-ZZ999', 'queued welcome email shows the changed code');
await expectError(`update public.profiles set player_code = 'bad code' where id = $1`, [A], /check constraint/, 'badly formatted code rejected');
await as(A);
await expectError(`update public.profiles set player_code = 'OC-AA222' where id = $1`, [A], /permission denied/, 'player still cannot change own code');

console.log('\nDate of birth change limit');
await as(null);
const D = await mk('dob@example.com');
await as(D);
await db.query(`update public.profiles set date_of_birth = '2001-01-01' where id = $1`, [D]);
await db.query(`update public.profiles set date_of_birth = '2001-01-02' where id = $1`, [D]);
await db.query(`update public.profiles set date_of_birth = '2001-01-03' where id = $1`, [D]);
ok((await db.query('select dob_changes from public.profiles where id = $1', [D])).rows[0].dob_changes === 2, 'first entry free, then two changes counted');
await expectError(`update public.profiles set date_of_birth = '2001-01-04' where id = $1`, [D], /dob_change_limit/, 'third change refused');
await db.query(`update public.profiles set phone = '+358 40 1234567' where id = $1`, [D]);
ok(true, 'other fields still save after the limit');
await expectError(`update public.profiles set dob_changes = 0 where id = $1`, [D], /permission denied/, 'player cannot reset the counter');
await as(null);
await db.query(`update public.profiles set date_of_birth = '2001-01-05' where id = $1`, [D]);
ok((await db.query('select date_of_birth::text d from public.profiles where id = $1', [D])).rows[0].d === '2001-01-05', 'organiser can still correct it');

console.log('\nSports profile');
await as(A);
await db.query(`update public.profiles set height_cm = 178, weight_kg = 70, standing_reach_cm = 230, vertical_jump_cm = 55, dominant_hand = 'right', dominant_foot = 'left', playing_level = 'club', playing_since = 2019, preferred_jersey = 7, shirt_size = 'M', bio = 'Setter from Mirpur', show_sport_stats = true where id = $1`, [A]);
ok((await db.query('select height_cm, playing_level from public.profiles where id = $1', [A])).rows[0].height_cm === 178, 'player saves a sports profile');
await expectError(`update public.profiles set height_cm = 40 where id = $1`, [A], /check constraint/, 'impossible height refused');
await expectError(`update public.profiles set preferred_jersey = 100 where id = $1`, [A], /check constraint/, 'jersey over 99 refused');
await expectError(`update public.profiles set dominant_hand = 'feet' where id = $1`, [A], /check constraint/, 'unknown playing hand refused');
await expectError(`update public.profiles set playing_since = 2099 where id = $1`, [A], /playing_since_future/, 'start year in the future refused');
await expectError(`update public.profiles set bio = repeat('x', 281) where id = $1`, [A], /check constraint/, 'bio over 280 characters refused');
await db.query(`update public.profiles set weight_kg = null where id = $1`, [A]);
ok((await db.query('select weight_kg from public.profiles where id = $1', [A])).rows[0].weight_kg === null, 'player can clear a sports detail');
await as(B);
ok((await db.query(`update public.profiles set height_cm = 150 where id = $1`, [A])).affectedRows === 0, 'cannot edit another player\'s sports profile');
await as(KID);
await expectError(`update public.profiles set height_cm = 140 where id = $1`, [KID], /guardian_required_under_13/, 'under-13 cannot add a sports profile before guardian consent');

console.log('\nPlayers choose their own code');
await as(null);
const P = await mk('pick@example.com');
const Q = await mk('quick@example.com');
await as(P);
await db.query(`update public.profiles set legal_name = 'Priya Kaur' where id = $1`, [P]);
const auto = (await db.query('select player_code from public.profiles where id = $1', [P])).rows[0].player_code;
ok(/^OC-PK[2-9]{3}$/.test(auto), 'gets an automatic code first: ' + auto);
const sugg = (await db.query('select * from public.suggest_player_codes() s')).rows.map(r => r.s);
ok(sugg.length >= 4 && sugg.every(c => /^OC-PK[0-9]{3,4}$/.test(c) && c !== auto), 'suggestions use own initials: ' + sugg.join(' '));
const st = async c => (await db.query('select public.player_code_status($1) s', [c])).rows[0].s;
ok(await st('OC-PK777') === 'ok', 'free code is available');
ok(await st('oc-pk 777') === 'ok', 'lower case and spaces are fine');
ok(await st('OC-AB777') === 'initials', 'code with someone else\'s initials refused');
ok(await st('OC-PK7') === 'format', 'too few digits refused');
ok(await st('OC-PK77777') === 'format', 'too many digits refused');
ok(await st('OC-UF023') === 'initials', 'reserved founder code refused');
ok((await db.query(`select public.choose_player_code('OC-PK777') c`)).rows[0].c === 'OC-PK777', 'player takes OC-PK777');
let pk = (await db.query('select player_code, code_changes from public.profiles where id = $1', [P])).rows[0];
ok(pk.player_code === 'OC-PK777' && pk.code_changes === 1, 'code changed and counted');
ok((await db.query(`select data->>'player_code' c from public.email_queue where template = 'welcome'`)).rows.length === 0, 'player still cannot read the email queue');
await as(Q);
await db.query(`update public.profiles set legal_name = 'Pavel Kim' where id = $1`, [Q]);
ok(await st('OC-PK777') === 'taken', 'someone else sees OC-PK777 as taken');
ok(await st(auto) === 'taken', 'the code Priya gave up is retired, not reusable: ' + auto);
await expectError(`select public.choose_player_code('OC-PK777')`, [], /code_taken/, 'cannot grab a taken code');
await expectError(`update public.profiles set code_changes = 0 where id = $1`, [Q], /permission denied/, 'player cannot reset the change counter');
await as(P);
await db.query(`select public.choose_player_code('OC-PK2026')`);
ok(await st('OC-PK123') === 'limit', 'after 2 changes no more');
await expectError(`select public.choose_player_code('OC-PK123')`, [], /code_limit/, 'third change refused');
await db.query(`update public.profiles set legal_name = 'Priya K' where id = $1`, [P]);
ok((await db.query('select player_code from public.profiles where id = $1', [P])).rows[0].player_code === 'OC-PK2026', 'normal profile saves do not touch the code');
await as(null);
const welcome = (await db.query(`select template, data->>'player_code' c from public.email_queue where to_email = 'pick@example.com' order by id`)).rows;
ok(welcome.length === 1 && welcome[0].c === 'OC-PK2026', 'unsent welcome email shows the latest code');
await db.query(`update public.email_queue set sent_at = now() where to_email = 'pick@example.com'`);
await db.query(`update public.profiles set player_code = 'OC-PK555' where id = $1`, [P]);
ok((await db.query(`select * from public.email_queue where to_email = 'pick@example.com' and template = 'code_changed'`)).rows.length === 1, 'after the welcome email went out, a code-changed email is queued');
await as('anon');
await expectError(`select public.player_code_status('OC-PK999')`, [], /permission denied/, 'visitors cannot check codes');
await expectError(`select public.choose_player_code('OC-PK999')`, [], /permission denied/, 'visitors cannot choose codes');

console.log('\nLogin with player code (server side)');
await as(A);
await expectError(`select public.login_code_lookup('OC-PK555', '1.2.3.4')`, [], /permission denied/, 'players cannot look up emails by code');
await as('anon');
await expectError(`select public.login_code_lookup('OC-PK555', '1.2.3.4')`, [], /permission denied/, 'visitors cannot look up emails by code');
await expectError(`select * from public.login_code_attempts`, [], /permission denied/, 'visitors cannot read login attempts');
await db.exec('reset role'); await db.exec('set role service_role');
const look = async (c, ip) => (await db.query('select public.login_code_lookup($1, $2) e', [c, ip])).rows[0].e;
ok(await look('pk555', '1.2.3.4') === 'pick@example.com', 'server finds the email for a code typed loosely ("pk555")');
ok(await look('OC-ZZ000', '1.2.3.4') === null, 'unknown code gives nothing');
for (let i = 0; i < 5; i++) await db.query(`select public.login_code_record('OC-PK555', '9.9.9.9', false)`);
await expectError(`select public.login_code_lookup('OC-PK555', '5.5.5.5')`, [], /too_many_attempts/, '5 wrong passwords lock that code for 15 minutes');
ok(await look('OC-UF023', '5.5.5.5') === 'uriana@example.com', 'other codes still work');
for (let i = 0; i < 20; i++) await db.query(`select public.login_code_record($1, '7.7.7.7', false)`, ['OC-X' + (100 + i)]);
await expectError(`select public.login_code_lookup('OC-UF023', '7.7.7.7')`, [], /too_many_attempts/, '20 failures from one address block that address');

console.log('\nEvents and teams');
await as(null);
const mkp = async (email, name, dob, gender) => { const id = await mk(email); await db.query(`update public.profiles set legal_name=$2, date_of_birth=$3, gender=$4, lvl_national=false, lvl_league='none', lvl_service=false, lvl_abroad=false, lvl_district=false, lvl_bksp='never', lvl_answered_at=now() where id=$1`, [id, name, dob, gender]); return id; };
const CAP = await mkp('cap@example.com', 'Rina Akter', '2005-05-05', 'female');
const P1 = await mkp('p1@example.com', 'Mim Khan', '2006-01-01', 'female');
const P2 = await mkp('p2@example.com', 'Tania Islam', '2004-02-02', 'female');
const BOY = await mkp('boy@example.com', 'Rafi Hasan', '2005-03-03', 'male');
const OLD = await mkp('old@example.com', 'Nadia Old', '1980-03-03', 'female');
const ADM2 = await mk('ObsidianCup.Official@gmail.com');
await as(ADM2, 'aal1');
await expectError(`insert into public.events (slug, name, sport) values ('s5','x','volleyball')`, [], /row-level security|permission denied/, 'admin without two-step cannot create events');
await as(ADM2, 'aal2');
const EV5 = (await db.query(`insert into public.events (slug, name, sport, starts_on, status) values ('ovc-s5', 'Obsidian Volleyball Cup Season 5', 'volleyball', '2027-02-01', 'open') returning id`)).rows[0].id;
const CATG = (await db.query(`insert into public.event_categories (event_id, name, gender, max_age, min_players, max_players, special_role, max_special) values ($1, 'Girls U23', 'female', 23, 2, 3, 'libero', 1) returning id`, [EV5])).rows[0].id;
const codes = (await db.query(`select * from public.admin_issue_captain_codes($1, 2, 'test') c`, [CATG])).rows.map(r => r.c);
ok(codes.length === 2 && codes.every(c => /^CAP-[A-Z2-9]{8}$/.test(c)), 'organiser issues captain codes: ' + codes.join(' '));
await as(P1);
ok((await db.query(`select * from public.captain_codes`)).rows.length === 0, 'players cannot see captain codes');
ok((await db.query(`select * from public.events`)).rows.some(r => r.slug === 'ovc-s5'), 'players can see open events');
await expectError(`select public.admin_issue_captain_codes($1, 1)`, [CATG], /not_admin/, 'players cannot issue captain codes');
await as(BOY);
await expectError(`select public.create_team($1, 'Boys Try')`, [codes[0]], /not_eligible_gender/, 'wrong gender cannot captain a girls team');
await as(CAP);
const TEAM = (await db.query(`select public.create_team($1, 'Night Owls') t`, [codes[0].toLowerCase()])).rows[0].t;
ok(!!TEAM, 'captain creates a team with the code (case ignored)');
await expectError(`select public.create_team($1, 'Again')`, [codes[0]], /captain_code_invalid/, 'a captain code works only once');
const JC = (await db.query(`select join_code from public.teams where id = $1`, [TEAM])).rows[0].join_code;
ok(/^T-[A-Z2-9]{6}$/.test(JC), 'team gets a join code ' + JC);
await as(P1); await db.query(`select public.request_join($1)`, [JC.toLowerCase()]);
await as(P2); await db.query(`select public.request_join($1)`, [JC]);
await as(OLD); await expectError(`select public.request_join($1)`, [JC], /not_eligible_too_old/, 'too old for U23 cannot join');
await as(P1);
await expectError(`select public.captain_decide($1, $2, true)`, [TEAM, P2], /not_captain/, 'only the captain approves');
await expectError(`update public.team_members set status = 'approved'`, [], /permission denied/, 'no direct changes to team members');
await as(CAP);
await db.query(`select public.captain_decide($1, $2, true)`, [TEAM, P1]);
await db.query(`select public.captain_decide($1, $2, true)`, [TEAM, P2]);
await as(null); const P3 = await mkp('p3@example.com', 'Sara Ali', '2007-07-07', 'female'); await as(P3); await db.query(`select public.request_join($1)`, [JC]);
await as(CAP);
await expectError(`select public.captain_decide($1, $2, true)`, [TEAM, P3], /squad_full/, 'squad size limit enforced (max 3)');
await db.query(`select public.captain_set_player($1, $2, 7::smallint, true)`, [TEAM, P1]);
await expectError(`select public.captain_set_player($1, $2, 8::smallint, true)`, [TEAM, P2], /special_limit/, 'only 1 libero allowed here');
await expectError(`select public.captain_set_player($1, $2, 7::smallint, false)`, [TEAM, P2], /jersey_taken/, 'jersey numbers are unique in a team');
const roster = (await db.query(`select * from public.team_roster($1)`, [TEAM])).rows;
ok(roster.length === 4 && !('phone' in roster[0]) && !('date_of_birth' in roster[0]), 'captain roster has no phone or date of birth');
ok(roster.find(r => r.player_id === P1).guardian_needed === false, 'roster says who still needs guardian consent');
ok(roster.every(r => r.problem !== null), 'captain sees "ID not checked" for unchecked players, not "Ready" (031)');
await as(null); const SECOND = (await db.query(`select id from public.event_categories where id = $1`, [CATG])).rows[0].id;
await as(P3);
await expectError(`select public.create_team($1, 'Night Owls')`, [codes[1]], /already_in_team/, 'a player waiting on one team cannot captain another in the same event');
await as(CAP); await db.query(`select public.captain_remove($1, $2)`, [TEAM, P3]);
await as(P3); await db.query(`select public.request_join($1)`, [JC]);
await as(CAP); ok((await db.query(`select * from public.team_roster($1)`, [TEAM])).rows.some(r => r.player_id === P3 && r.status === 'requested'), 'a removed player can ask again and the captain sees it (031)');
await as(P3);
await db.query(`select public.leave_team($1)`, [TEAM]);
await expectError(`select public.create_team($1, 'night owls ')`, [codes[1]], /team_name_taken/, 'team names are unique in a category (case and spaces ignored)');
ok((await db.query(`select * from public.teams`)).rows.length === 0, 'a player outside a team cannot see it');
await as(P2);
ok((await db.query(`select * from public.team_roster($1)`, [TEAM])).rows.every(r => r.problem === null || r.player_id === P2), 'teammates do not see each other\'s eligibility problems');
await as(CAP); await expectError(`select public.leave_team($1)`, [TEAM], /captain_cannot_leave/, 'captain cannot walk away from the team');
await as(ADM2, 'aal2'); await db.query(`update public.events set status = 'closed' where id = $1`, [EV5]);
await as(null); const LATE = await mkp('late@example.com', 'Late Comer', '2006-06-06', 'female');
await as(LATE); await expectError(`select public.request_join($1)`, [JC], /registration_closed/, 'no joining after registration closes');

console.log('\nEmail sender');
await as(A);
await expectError(`select * from public.email_claim(10)`, [], /permission denied/, 'players cannot claim emails');
await as('anon');
await expectError(`select public.email_done(1, true)`, [], /permission denied/, 'visitors cannot mark emails sent');
await db.exec('reset role');
await db.exec('grant usage on schema public to service_role; grant all on all tables in schema public to service_role;'); // as on Supabase
await db.exec('set role service_role');
await db.query(`insert into public.email_queue (to_email, template, data) values ('stranger@nowhere.example', 'welcome', '{}'), ('alice@example.com', 'evil', '{}')`);
await db.query(`insert into public.email_queue (to_email, template, data, created_at) values ('alice@example.com', 'welcome', '{}', now() - interval '8 days')`);
const before = (await db.query(`select count(*)::int n from public.email_queue where sent_at is null`)).rows[0].n;
const claimedAll = (await db.query(`select * from public.email_claim(100)`)).rows;
ok(!claimedAll.some(r => r.to_email === 'stranger@nowhere.example'), 'never sends to an address that is not a confirmed account');
ok(!claimedAll.some(r => r.template === 'evil'), 'never sends an unknown template');
ok((await db.query(`select count(*)::int n from public.email_queue where last_error like 'skipped:%'`)).rows[0].n >= 3, 'strangers, unknown templates and old backlog are marked skipped');
for (const r of claimedAll) await db.query(`select public.email_release($1)`, [r.id]);
const c1 = (await db.query(`select * from public.email_claim(2)`)).rows;
const c2 = (await db.query(`select * from public.email_claim(50)`)).rows;
ok(c1.length === 2 && !c2.some(r => c1.find(x => x.id === r.id)), 'two runs never get the same email');
await db.query(`select public.email_done($1, true)`, [c1[0].id]);
await db.query(`select public.email_done($1, false, 'smtp down')`, [c1[1].id]);
const r1 = (await db.query(`select sent_at, claimed_at from public.email_queue where id = $1`, [c1[1].id])).rows[0];
ok(r1.sent_at === null && r1.claimed_at === null, 'a failed email is released for the next run');
ok((await db.query(`select * from public.email_claim(50, 1)`)).rows.length === 0, 'daily cap stops sending');
await db.query(`update public.email_queue set attempts = 5, claimed_at = null where id = $1`, [c1[1].id]);
ok(!(await db.query(`select * from public.email_claim(50)`)).rows.some(r => r.id === c1[1].id), 'an email that failed 5 times is not tried again');
ok(before >= 3, 'queue had emails to send: ' + before);

console.log('\nPlayer card, photo and gate check');
await as(null);
const OLDIE = await mkp('card@example.com', 'Nusrat Jahan', '2003-04-04', 'female');
const KID2 = await mkp('kid2@example.com', 'Ayaan Rahman', '2018-06-06', 'male');
const NODOB = await mk('nodob@example.com');
const tok = (await db.query(`select card_token from public.profiles where id = $1`, [OLDIE])).rows[0].card_token;
ok(!!tok, 'every player gets a private card token');
await as(OLDIE);
await db.query(`update public.profiles set card_token = gen_random_uuid() where id = $1`, [OLDIE]).catch(() => {});
await as(null);
ok((await db.query(`select card_token from public.profiles where id = $1`, [OLDIE])).rows[0].card_token === tok, 'a player cannot set the card token directly');
await as(OLDIE);
const tok2 = (await db.query(`select public.new_card_token() t`)).rows[0].t;
ok(tok2 && tok2 !== tok, 'a player can replace their QR with a new one');
await expectError(`select * from public.check_player($1)`, [tok2], /organisers_only/, 'a player cannot use the gate check');
await as(ADM2, 'aal1');
await expectError(`select * from public.check_player($1)`, [tok2], /organisers_only/, 'organiser without two-step cannot use the gate check');
await as(ADM2, 'aal2');
const chk = (await db.query(`select * from public.check_player($1)`, [tok2])).rows;
ok(chk.length === 1 && chk[0].legal_name === 'Nusrat Jahan' && chk[0].player_code && chk[0].verified === false, 'organiser sees name, code and ID status from the QR');
ok((await db.query(`select * from public.check_player($1)`, [tok])).rows.length === 0, 'the old QR no longer works after it is replaced');
ok((await db.query(`select * from public.check_player(gen_random_uuid())`)).rows.length === 0, 'an unknown QR shows nothing');
const capCheck = (await db.query(`select * from public.check_player((select card_token from public.profiles where id = $1))`, [CAP])).rows[0];
ok(Array.isArray(capCheck.teams), 'gate check lists the player\'s current teams');

await as(OLDIE);
await db.query(`update public.profiles set avatar_version = 1 where id = $1`, [OLDIE]);
await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [OLDIE + '/avatar.webp']);
ok(true, 'a player (13+) can add a profile photo');
await expectError(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [CAP + '/avatar.webp'], /row-level security/, 'a player cannot put a photo in someone else\'s folder');
await expectError(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [OLDIE + '/other.png'], /row-level security/, 'only the one photo file name is allowed');
await as(CAP);
ok((await db.query(`select count(*)::int n from storage.objects where bucket_id = 'avatars'`)).rows[0].n === 0, 'other players cannot see someone\'s photo');
await as(ADM2, 'aal2');
ok((await db.query(`select count(*)::int n from storage.objects where bucket_id = 'avatars'`)).rows[0].n === 1, 'organisers can see photos (for the gate check)');
await as(KID2);
await expectError(`update public.profiles set avatar_version = 1 where id = $1`, [KID2], /guardian_required_under_13/, 'under-13s cannot add a photo before guardian consent');
await expectError(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [KID2 + '/avatar.webp'], /row-level security/, 'under-13s cannot upload a photo file before guardian consent');
await as(NODOB);
await expectError(`update public.profiles set avatar_version = 1 where id = $1`, [NODOB], /guardian_required_under_13/, 'no photo before a date of birth is entered');
await as(null);
ok((await db.query(`select public from storage.buckets where id = 'avatars'`)).rows[0]?.public === false, 'the photo bucket is private');

console.log('\nSports choice, level and player card (011)');
await as(null);
const SP = await mkp('sports@example.com', 'Sadia Rahman', '2004-04-04', 'female');
await as(SP);
await db.query(`update public.profiles set sports = '{volleyball}' where id = $1`, [SP]);
ok((await db.query(`select sports from public.profiles where id=$1`, [SP])).rows[0].sports.join() === 'volleyball', 'a player picks their sport');
await db.query(`update public.profiles set sports = '{volleyball,football}' where id = $1`, [SP]);
ok((await db.query(`select sports from public.profiles where id=$1`, [SP])).rows[0].sports.length === 2, 'a player can add futsal later');
await expectError(`update public.profiles set sports = '{}' where id = $1`, [SP], /sports_required/, 'a player cannot remove every sport');
await expectError(`update public.profiles set sports = '{cricket}' where id = $1`, [SP], /check constraint|violates/, 'only volleyball and futsal can be chosen');
await db.query(`update public.profiles set playing_level = 'district' where id = $1`, [SP]);
ok((await db.query(`select playing_level from public.profiles where id=$1`, [SP])).rows[0].playing_level === null, 'a player cannot set the organisers\' level (019: levels come from the answers)');
await expectError(`select public.admin_set_level($1, 'club')`, [SP], /not_admin/, 'a player cannot use the organiser level tool');
await as(ADM2, 'aal1');
await expectError(`select public.admin_set_level($1, 'club')`, [SP], /not_admin/, 'organiser without two-step cannot set a level');
await as(ADM2, 'aal2');
await db.query(`select public.admin_set_level($1, 'amateur')`, [SP]);
await as(null);
ok((await db.query(`select playing_level from public.profiles where id=$1`, [SP])).rows[0].playing_level === 'amateur', 'an organiser sets the level (Amateur)');
await as(SP);
await db.query(`update public.profiles set playing_level = 'national', height_cm = 170 where id = $1`, [SP]);
const lv = (await db.query(`select playing_level, height_cm from public.profiles where id=$1`, [SP])).rows[0];
ok(lv.playing_level === 'amateur' && lv.height_cm === 170, 'the player still saves other fields, but the level stays as the organiser set it');
ok(Array.isArray((await db.query(`select public.my_card() c`)).rows[0].c), 'a player reads their own current teams');
await as(P1);
const mine = (await db.query(`select public.my_card() c`)).rows[0].c;
ok(mine.length >= 1 && mine[0].team && mine[0].event, 'a player in a team sees the team and tournament on their card');
await expectError(`select public.admin_player_teams($1)`, [P1], /not_admin/, 'a player cannot look up someone else\'s teams');
await as(ADM2, 'aal2');
ok(Array.isArray((await db.query(`select public.admin_player_teams($1) c`, [P1])).rows[0].c), 'an organiser looks up a player\'s teams');

console.log('\nLive-card switch (012)');
await as(P1);
ok((await db.query(`select on_off from public.site_settings where key='live_card'`)).rows[0]?.on_off === false, 'players can read the live-card switch (off by default)');
await expectError(`update public.site_settings set on_off = true`, [], /permission denied/, 'players cannot flip the switch directly');
await expectError(`select public.admin_set_switch('live_card', true)`, [], /not_admin/, 'players cannot use the switch tool');
await as('anon');
await expectError(`select * from public.site_settings`, [], /permission denied/, 'visitors who are not logged in cannot read switches');
await as(ADM2, 'aal1');
await expectError(`select public.admin_set_switch('live_card', true)`, [], /not_admin/, 'organiser without two-step cannot flip the switch');
await as(ADM2, 'aal2');
await db.query(`select public.admin_set_switch('live_card', true)`);
await as(P1);
ok((await db.query(`select on_off from public.site_settings where key='live_card'`)).rows[0].on_off === true, 'an organiser turns the live card on and players see it');

console.log('\nDelete account');
const del = `select public.request_account_deletion($1) d`;
await asLogin(P2, 60);
await expectError(del, ['DELETE'], /login_again/, 'deleting needs a login in the last 15 minutes');
await asLogin(P2, 1);
await expectError(del, ['delete'], /confirm_word/, 'the player must type DELETE');
await expectError(del, ['DELETE'], /on_team_after_deadline/, 'cannot delete while on a team after the deadline');
await asLogin(CAP, 1);
await expectError(del, ['DELETE'], /captain_of_active_team/, 'a captain of an active team cannot delete');
await as(ADM2, 'aal2'); await db.query(`update public.events set status = 'open' where id = $1`, [EV5]);
await asLogin(P1, 2);
const p1On = (await db.query(del, ['DELETE'])).rows[0].d;
ok(new Date(p1On) > new Date(Date.now() + 13.9 * 864e5), 'deletion is set 14 days ahead');
await as(null);
ok((await db.query(`select status from public.team_members where team_id = $1 and player_id = $2`, [TEAM, P1])).rows[0].status === 'left', 'before the deadline, asking to delete leaves the team');
await as(ADM2, 'aal2'); await db.query(`update public.events set status = 'closed' where id = $1`, [EV5]);
await asLogin(P3, 1);
await db.query(del, ['DELETE']);
await expectError(`update public.profiles set deletion_requested_at = null where id = $1`, [P3], /permission denied/, 'players cannot change the deletion date directly');
await as(null);
ok((await db.query(`select count(*)::int n from public.email_queue where template = 'deletion_requested' and to_email = 'p3@example.com'`)).rows[0].n === 1, 'a "deletion requested" email is queued');
await as(P3);
ok((await db.query(`select public.cancel_account_deletion() c`)).rows[0].c === true, 'logging in again cancels the deletion');
ok((await db.query(`select deletion_requested_at from public.profiles where id = $1`, [P3])).rows[0].deletion_requested_at === null, 'the account is kept');
await asLogin(P3, 1); await db.query(del, ['DELETE']);
await expectError(`select * from public.due_account_deletions()`, [], /permission denied/, 'players cannot run the deletion job');
await expectError(`select public.finish_account_deletion($1)`, [P3], /permission denied/, 'players cannot finish a deletion');
await as(null);
const p3code = (await db.query(`select player_code from public.profiles where id = $1`, [P3])).rows[0].player_code;
await db.exec('set role service_role');
ok((await db.query(`select * from public.due_account_deletions()`)).rows.length === 0, 'nothing is deleted before 14 days');
ok((await db.query(`select public.finish_account_deletion($1) f`, [P3])).rows[0].f === false, 'finishing early does nothing');
await db.exec('reset role');
await db.query(`update public.profiles set deletion_requested_at = now() - interval '15 days' where id = $1`, [P3]);
await db.exec('set role service_role');
ok((await db.query(`select * from public.due_account_deletions() u`)).rows.some(r => r.u === P3), 'after 14 days the job finds the account');
ok((await db.query(`select public.finish_account_deletion($1) f`, [P3])).rows[0].f === true, 'the job finishes the deletion');
await db.query(`select public.finish_account_deletion($1)`, [P3]);   // a retry after a failed login delete
await db.exec('reset role');
await db.query(`delete from auth.users where id = $1`, [P3]);
ok((await db.query(`select count(*)::int n from public.profiles where id = $1`, [P3])).rows[0].n === 0, 'deleting the login removes the profile');
ok((await db.query(`select public.player_code_free($1, $2) f`, [p3code, A])).rows[0].f === false, 'the player code is retired, never given out again');
ok((await db.query(`select count(*)::int n from public.email_queue where template = 'account_deleted' and to_email = 'p3@example.com'`)).rows[0].n === 1, 'a goodbye email is queued');

console.log('\nSecurity hardening (014)');
await as(null);
const open = (await db.query(`
  select p.oid::regprocedure::text sig from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
     and has_function_privilege('anon', p.oid, 'execute')`)).rows.map(r => r.sig);
ok(open.length === 0, 'visitors who are not logged in can run no database function' + (open.length ? ' — open: ' + open.join(', ') : ''));
const tablesOpen = (await db.query(`
  select c.relname from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity`)).rows.map(r => r.relname);
ok(tablesOpen.length === 0, 'every table has row level security on' + (tablesOpen.length ? ' — off: ' + tablesOpen.join(', ') : ''));
const anonWrite = (await db.query(`
  select c.relname from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
     and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update')
          or has_table_privilege('anon', c.oid, 'delete') or has_table_privilege('anon', c.oid, 'truncate'))`)).rows.map(r => r.relname);
ok(anonWrite.length === 0, 'visitors can write to no table' + (anonWrite.length ? ' — writable: ' + anonWrite.join(', ') : ''));
const loose = (await db.query(`
  select p.oid::regprocedure::text sig from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`)).rows.map(r => r.sig);
ok(loose.length === 0, 'every owner-rights function pins its search path' + (loose.length ? ' — loose: ' + loose.join(', ') : ''));
await db.query(`insert into public.events (slug, name, sport, status) values ('hard-draft', 'Draft event', 'volleyball', 'draft'), ('hard-open', 'Open event', 'volleyball', 'open')`).catch(async () => {
  // column names differ: fall back to whatever the events table requires
  throw new Error('014 test needs updating for the events table');
});
await as('anon');
const seen = (await db.query(`select slug from public.events where slug like 'hard-%'`)).rows.map(r => r.slug);
ok(seen.length === 1 && seen[0] === 'hard-open', 'visitors can read published events, never drafts');
ok(Array.isArray((await db.query(`select id from public.event_categories`)).rows), 'visitors can read categories of published events');
await expectError(`select public.is_admin()`, [], /permission denied/, 'visitors cannot ask who is an organiser');
await expectError(`select * from public.blocked_email_domains`, [], /permission denied/, 'visitors cannot read the blocked email list');
await as(P1);
await expectError(`select * from public.blocked_email_domains`, [], /permission denied/, 'players cannot read the blocked email list');
await expectError(`select public.email_domain_blocked('a@mailinator.com')`, [], /permission denied/, 'players cannot probe the blocked email list');
ok((await db.query(`select public.is_admin() a`)).rows[0].a === false, 'players keep the functions they had');
await as(null);
await expectError(`insert into auth.users (email) values ('someone@mailinator.com')`, [], /email_domain_not_allowed/, 'a throwaway email address cannot sign up');
await expectError(`insert into auth.users (email) values ('Someone@Sub.YOPmail.com')`, [], /email_domain_not_allowed/, 'nor a sub-domain or capital letters of one');
const okUser = (await db.query(`insert into auth.users (email, email_confirmed_at) values ('fine@example.com', now()) returning id`)).rows[0].id;
ok(!!okUser, 'a normal email address signs up');
await expectError(`update auth.users set email = 'x@guerrillamail.com' where id = $1`, [okUser], /email_domain_not_allowed/, 'an account cannot switch to a throwaway address');
ok((await db.query(`update auth.users set email = 'fine2@example.com' where id = $1 returning id`, [okUser])).rows.length === 1, 'a normal email change still works');
await db.query(`delete from auth.users where id = $1`, [okUser]);
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/014_security_hardening.sql'), 'utf8'));   // re-run is safe
await db.exec('set role service_role');
ok((await db.query(`select * from public.due_account_deletions()`)).rows.length >= 0, 'the email job keeps its functions after 014');
await db.exec('reset role');

console.log('\nName at sign-up, unconfirmed clean-up (015)');
await as(null);
const named = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('named@example.com', '{"full_name":"  Rina   Akter "}') returning id`)).rows[0].id;
const np = (await db.query(`select legal_name, player_code from public.profiles where id = $1`, [named])).rows[0];
ok(np.legal_name === 'Rina Akter', 'the name typed at sign-up goes into the new profile, tidied');
ok(!!np.player_code, 'so the new player gets a player code straight away');
const g = (await db.query(`insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ('g@example.com', now(), '{"name":"Google Name"}') returning id`)).rows[0].id;
ok((await db.query(`select legal_name from public.profiles where id = $1`, [g])).rows[0].legal_name === 'Google Name', 'a Google sign-up brings its Google name');
const long = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('long@example.com', $1) returning id`, [JSON.stringify({ full_name: 'x'.repeat(300) })])).rows[0].id;
ok((await db.query(`select char_length(legal_name) n from public.profiles where id = $1`, [long])).rows[0].n === 120, 'an over-long name is cut to 120 characters, not refused');
const old1 = (await db.query(`insert into auth.users (email, created_at) values ('old-unconfirmed@example.com', now() - interval '8 days') returning id`)).rows[0].id;
const old2 = (await db.query(`insert into auth.users (email, email_confirmed_at, created_at) values ('old-confirmed@example.com', now() - interval '8 days', now() - interval '9 days') returning id`)).rows[0].id;
const fresh = (await db.query(`insert into auth.users (email, created_at) values ('fresh-unconfirmed@example.com', now() - interval '2 days') returning id`)).rows[0].id;
await as(P1);
await expectError(`select public.delete_unconfirmed_accounts(7)`, [], /permission denied/, 'players cannot run the clean-up');
await as('anon');
await expectError(`select public.delete_unconfirmed_accounts(7)`, [], /permission denied/, 'visitors cannot run the clean-up');
await as(null);
await expectError(`select public.delete_unconfirmed_accounts(1)`, [], /at least 2 days/, 'the clean-up refuses a window shorter than 2 days');
const gone = (await db.query(`select public.delete_unconfirmed_accounts(7) n`)).rows[0].n;
const left = (await db.query(`select id from auth.users where id = any($1)`, [[old1, old2, fresh]])).rows.map(r => r.id);
ok(!left.includes(old1) && gone >= 1, 'an unconfirmed sign-up older than 7 days is deleted');
ok(!(await db.query(`select 1 from public.profiles where id = $1`, [old1])).rows.length, 'and its empty profile with it');
ok(left.includes(old2), 'a confirmed account is never deleted by the clean-up, however old');
ok(left.includes(fresh), 'an unconfirmed sign-up younger than 7 days is kept (time to find the email)');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/015_signup_name_and_cleanup.sql'), 'utf8'));   // re-run is safe
ok((await db.query(`select count(*)::int n from public.profiles where id = $1`, [named])).rows[0].n === 1, '015 can be run again');

console.log('\nEmail fixes (016)');
await as(null);
await db.exec('reset role');
// a confirmed player whose welcome email expired without being sent
const stale = (await db.query(`insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ('stale@example.com', now(), '{"full_name":"Sara Tahmid"}') returning id`)).rows[0].id;
await db.query(`update public.email_queue set created_at = now() - interval '9 days', attempts = 5, last_error = 'skipped: older than 7 days' where to_email = 'stale@example.com'`);
await db.query(`update public.profiles set player_code = 'OC-ST777' where id = $1`, [stale]);
const st16 = (await db.query(`select template, data->>'player_code' c from public.email_queue where to_email = 'stale@example.com' and sent_at is null and attempts < 5`)).rows;
ok(st16.length === 1 && st16[0].template === 'code_changed' && st16[0].c === 'OC-ST777', 'a code change after an expired welcome sends a fresh code email');
await db.exec('set role service_role');
await db.query(`update public.email_queue set sent_at = now() where sent_at is null`);   // clear the earlier tests' queue
await db.query(`insert into public.email_queue (to_email, template, data) values
  ('alice@example.com', 'deletion_requested', '{"delete_on":"1 December 2026"}'),
  ('alice@example.com', 'deletion_cancelled', '{}'),
  ('gone@example.com', 'account_deleted', '{}'),
  ('stranger@nowhere.example', 'deletion_requested', '{}')`);
const got16 = (await db.query(`select * from public.email_claim(50)`)).rows.map(r => r.to_email + ':' + r.template);
ok(got16.includes('alice@example.com:deletion_requested') && got16.includes('alice@example.com:deletion_cancelled'), 'deletion emails to a confirmed account are sent');
ok(got16.includes('gone@example.com:account_deleted'), 'the goodbye email is sent although the account is already gone');
ok(!got16.includes('stranger@nowhere.example:deletion_requested'), 'a deletion email to an address that is not an account is still refused');
await db.exec('reset role');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/016_email_fixes.sql'), 'utf8'));   // re-run is safe
ok(true, '016 can be run again');

// ---------- 017: school, college or university, and clubs ----------
await db.exec('reset role');
const S17 = await mk('school17@example.com');
await as(S17);
await db.query(`update public.profiles set school = 'Viqarunnisa Noon School', college = 'Dhaka University', clubs = array['Mirpur Volleyball Club','Dhanmondi Sports Club'] where id = $1`, [S17]);
const st17 = (await db.query(`select school, college, clubs from public.profiles where id = $1`, [S17])).rows[0];
ok(st17.school === 'Viqarunnisa Noon School' && st17.college === 'Dhaka University' && st17.clubs.length === 2, 'a player saves school, college and two clubs');
await expectError(`update public.profiles set clubs = array['a','b','c','d','e','f'] where id = $1`, [S17], /profiles_clubs_ok|check constraint/, 'at most five clubs');
await expectError(`update public.profiles set clubs = array['  '] where id = $1`, [S17], /profiles_clubs_ok|check constraint/, 'an empty club name is refused');
await expectError(`update public.profiles set school = repeat('x', 121) where id = $1`, [S17], /check constraint|violates/, 'school is at most 120 letters');
const other17 = await db.query(`update public.profiles set school = 'Hacked' where id <> $1 returning id`, [S17]);
ok(other17.rows.length === 0, 'a player cannot change anyone else\'s school');
await as(KID);
await expectError(`update public.profiles set clubs = array['Kids Club'] where id = $1`, [KID], /guardian_required_under_13/, 'under-13 cannot add a club before guardian consent');
await expectError(`update public.profiles set school = 'Primary School' where id = $1`, [KID], /guardian_required_under_13/, 'under-13 cannot add a school before guardian consent');
await db.exec('reset role');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/017_school_college_clubs.sql'), 'utf8'));   // re-run is safe
ok(true, '017 can be run again');

// ---------- 018: start the email job straight away ----------
await db.exec('reset role');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/018_email_kick.sql'), 'utf8'));   // re-run is safe
ok((await db.query(`select public.kick_email_job(true) as k`)).rows[0].k === false, 'without the GitHub key the email start does nothing');
await db.query(`insert into public.email_queue (to_email, template, data) values ('kick@example.com', 'welcome', '{}')`);
ok(true, 'adding an email still works with the start trigger in place');
const Kc = await mk('kickconfirm@example.com', false);
await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [Kc]);
ok(true, 'confirming an email address still works with the start trigger in place');
await as(A);
await expectError(`select public.kick_email_job(true)`, [], /permission denied/, 'players cannot start the email job');
await expectError(`select * from public.email_kicks`, [], /permission denied/, 'players cannot see the email start log');
await db.exec('reset role');

// ---------- 019: levels, ID check, played before ----------
console.log('\nLevels, ID check and played before (019)');
await as(null);
const LV = await mk('lv@example.com');
await db.query(`update public.profiles set legal_name='Lina Vee', date_of_birth='2004-04-04', gender='female' where id=$1`, [LV]);
const ans = (who, o = {}) => db.query(`select public.answer_level_questions($1,$2,$3,$4,$5,$6,$7,$8) l`,
  [o.national ?? false, o.league ?? 'none', o.service ?? false, o.abroad ?? false, o.district ?? false, o.bksp ?? 'never', o.left ?? null, o.promise ?? true]);
await as(LV);
await expectError(`update public.profiles set lvl_answered_at = now() where id = $1`, [LV], /permission denied/, 'a player cannot write level answers directly');
await expectError(`select public.answer_level_questions(false,'none',false,false,false,'never',null,false)`, [], /promise_required/, 'the answers need the promise that they are true');
await expectError(`select public.answer_level_questions(false,'maybe',false,false,false,'never',null,true)`, [], /answers_incomplete/, 'every answer must be one of the choices');
ok((await ans(LV)).rows[0].l === 'amateur', 'school-level answers give Amateur');
await expectError(`select public.answer_level_questions(false,'none',false,false,true,'never',null,true)`, [], /level_locked/, 'answers lock after the first time');
ok((await db.query(`select public.my_level() l`)).rows[0].l === 'amateur', 'the player can see their own level');
const lvlOf = async (o) => { await as(null); const u = await mk('l' + Math.random().toString(36).slice(2) + '@example.com');
  await db.query(`update public.profiles set legal_name='Test Lev', date_of_birth='2000-01-01', gender='male' where id=$1`, [u]);
  await as(u); const l = (await ans(u, o)).rows[0].l; return [u, l]; };
ok((await lvlOf({ league: 'second' }))[1] === 'district', 'Second Division club player is district level');
ok((await lvlOf({ district: true }))[1] === 'district', 'district team player is district level');
ok((await lvlOf({ bksp: 'former' }))[1] === 'district', 'former BKSP student is district level');
ok((await lvlOf({ national: true }))[1] === 'not_allowed', 'current national team player is not allowed');
ok((await lvlOf({ league: 'premier' }))[1] === 'district', 'Premier Division player is district level (027)');
ok((await lvlOf({ league: 'first' }))[1] === 'district', 'First Division player is district level (027)');
ok((await lvlOf({ service: true }))[1] === 'not_allowed', 'service team player is not allowed');
ok((await lvlOf({ abroad: true }))[1] === 'district', 'player from a league abroad is district level (027)');
const recent = new Date(Date.now() - 300 * 864e5).toISOString().slice(0, 10);
const longAgo = new Date(Date.now() - 900 * 864e5).toISOString().slice(0, 10);
ok((await lvlOf({ left: recent }))[1] === 'not_allowed', 'left the main national team or a service team less than 2 years ago: still not allowed');
const [OLDPRO, oldLevel] = await lvlOf({ left: longAgo });
ok(oldLevel === 'district', 'left more than 2 years ago: district level');
const [BKSPNOW] = await lvlOf({ bksp: 'current' });
await as(null);
const KID19 = await mk('kid19@example.com');
await db.query(`update public.profiles set legal_name='Kid Nine', date_of_birth=$2, gender='female' where id=$1`, [KID19, new Date(Date.now() - 10 * 365 * 864e5).toISOString().slice(0, 10)]);
await as(KID19);
await expectError(`select public.answer_level_questions(false,'none',false,false,false,'never',null,true)`, [], /guardian_required_under_13/, 'under-13s answer only after guardian consent');
// organisers' level: only counts when higher
await as(ADM2, 'aal2');
await db.query(`select public.admin_set_level($1, 'district')`, [LV]);
ok((await db.query(`select public.level_on($1) l`, [LV])).rows[0].l === 'district', 'organisers can move a player up');
await db.query(`select public.admin_set_level($1, 'amateur')`, [OLDPRO]);
ok((await db.query(`select public.level_on($1) l`, [OLDPRO])).rows[0].l === 'district', 'an organisers\' lower level never moves a player down');
await expectError(`select public.admin_set_level($1, 'club')`, [LV], /bad_level/, 'old level names are refused');
await db.query(`select public.admin_set_level($1, null)`, [LV]);

// eligibility by level, BKSP and bans
await as(ADM2, 'aal2');
const EV6 = (await db.query(`insert into public.events (slug, name, sport, starts_on, status) values ('lvl-test', 'Level test', 'volleyball', '2027-03-01', 'open') returning id`)).rows[0].id;
const CGIRL = (await db.query(`insert into public.event_categories (event_id, name, gender) values ($1, 'Girls open', 'female') returning id`, [EV6])).rows[0].id;
const CBOY = (await db.query(`insert into public.event_categories (event_id, name, gender) values ($1, 'Boys open', 'male') returning id`, [EV6])).rows[0].id;
const CU19 = (await db.query(`insert into public.event_categories (event_id, name, gender, max_age) values ($1, 'U19 boys', 'male', 30) returning id`, [EV6])).rows[0].id;
await as(null);
const elig = async (p, c) => { await as(null); return (await db.query(`select public.eligibility($1, $2) e`, [p, c])).rows[0].e; };
const [GD] = await lvlOf({ district: true }); await as(null); await db.query(`update public.profiles set gender='female' where id=$1`, [GD]);
ok(await elig(LV, CGIRL) === null, 'amateur girl can play a girls category');
ok(await elig(GD, CGIRL) === 'level', 'district-level girl cannot play a girls category (amateur only)');
ok(await elig(OLDPRO, CBOY) === null, 'district-level boy can play a boys category');
ok(await elig(LV, CBOY) === null, 'a girl can play in a boys category under the same rules (021)');
ok(await elig(GD, CBOY) === null, 'a district-level girl can play in a boys category (021)');
const [NAT] = await lvlOf({ national: true });
ok(await elig(NAT, CBOY) === 'level_not_allowed', 'national team player cannot play any category');
ok(await elig(BKSPNOW, CBOY) === null, 'BKSP student can play an open-age boys category');
ok(await elig(BKSPNOW, CU19) === 'bksp', 'BKSP student cannot play a youth category');
const [NOANS] = [await mk('noans@example.com')]; await db.query(`update public.profiles set legal_name='No Ans', date_of_birth='2001-01-01', gender='male' where id=$1`, [NOANS]);
ok(await elig(NOANS, CBOY) === 'level_missing', 'a player who has not answered the level questions cannot join');
await as(ADM2, 'aal2');
await db.query(`update public.event_categories set allowed_levels = array['amateur','district'] where id = $1`, [CGIRL]);
await as(null);
ok(await elig(GD, CGIRL) === null, 'an event can open a girls category to district level');
await expectError(`update public.event_categories set allowed_levels = array['not_allowed'] where id = $1`, [CGIRL], /check constraint|levels_ok/, 'not-allowed can never be opened');
await as(ADM2, 'aal2'); await db.query(`select public.admin_ban($1, '2027-12-31', 'lied about level')`, [OLDPRO]);
await as(null);
ok(await elig(OLDPRO, CBOY) === 'banned', 'a banned player cannot join');
await as(ADM2, 'aal2'); await db.query(`select public.admin_ban($1, null, null)`, [OLDPRO]); await as(null);

// ID check
await as(LV);
await expectError(`insert into public.id_submissions (player_id, id_type, id_number) values ($1, 'nid', '1234567890')`, [LV], /permission denied/, 'no direct ID inserts');
await db.query(`select public.send_id_for_check('nid', '1990 1234 567 89', 1)`);
ok((await db.query(`select id_number from public.id_submissions`)).rows[0].id_number === null, 'an ID number is never stored, even if an old page sends one (032)');
await db.query(`insert into storage.objects (bucket_id, name) values ('id-docs', $1)`, [LV + '/id-1.webp']);
ok(true, 'a player uploads their own ID photo');
await expectError(`insert into storage.objects (bucket_id, name) values ('id-docs', $1)`, [B + '/id-1.webp'], /row-level security/, 'a player cannot put an ID photo in someone else\'s folder');
await as(P1);
ok((await db.query(`select * from public.id_submissions`)).rows.length === 0, 'players cannot see other players\' waiting IDs');
ok((await db.query(`select * from storage.objects where bucket_id = 'id-docs'`)).rows.length === 0, 'players cannot see other players\' ID photos');
await as(KID19);
await expectError(`select public.send_id_for_check('passport', 'A1234567', 1)`, [], /id_not_allowed/, 'under-18s send an ID only after guardian consent');
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_id_queue()`)).rows.some(r => r.player_id === LV), 'organisers see the waiting ID');
await expectError(`select public.admin_check_id($1, 'Lina Vee', '2004-04-04', 'female')`, [LV], /photo_required/, 'no ID check without a profile photo (faces are compared on match day)');
await as(null); await db.query(`update public.profiles set avatar_version = 1 where id = $1`, [LV]);
await as(ADM2, 'aal2');
await db.query(`select public.admin_check_id($1, 'Lina Vee', '2004-04-04', 'female')`, [LV]);
const lvp = (await db.query(`select verified_at, id_type, id_last4, id_hash, photo_ok from public.profiles where id = $1`, [LV])).rows[0];
ok(lvp.verified_at && lvp.id_type === 'nid' && lvp.id_last4 === null && lvp.id_hash === null && lvp.photo_ok, 'the ID check keeps only the type of ID, nothing of the number');
ok((await db.query(`select * from public.id_submissions where player_id = $1`, [LV])).rows.length === 0, 'the waiting ID is gone after the check');
// an ID that is turned down
await as(null); const DUP = await mk('dup@example.com');
await db.query(`update public.profiles set legal_name='Lina Two', date_of_birth='2004-04-04', gender='female', avatar_version=1 where id=$1`, [DUP]);
await as(DUP); await db.query(`select public.send_id_for_check('nid', '', 1)`);
await as(ADM2, 'aal2');
await db.query(`select public.admin_reject_id($1)`, [DUP]);
ok((await db.query(`select * from public.id_submissions where player_id = $1`, [DUP])).rows.length === 0, 'an ID can be turned down');
{ // 040: the reason
  const p = async () => (await db.query(`select id_redo_at, id_redo_why from public.profiles where id = $1`, [DUP])).rows[0];
  ok((await p()).id_redo_at && !(await p()).id_redo_why, 'a turned-down ID leaves a note in the account');
  await as(DUP); await expectError(`update public.profiles set id_redo_at = null where id = $1`, [DUP], /permission denied/, 'a player cannot clear it');
  await db.query(`select public.send_id_for_check('nid', '', 1)`); await as(ADM2, 'aal2');
  ok(!(await p()).id_redo_at, 'a new ID clears the note');
  await expectError(`select public.admin_reject_id($1, 'ugly')`, [DUP], /bad_reason/, 'only the known reasons');
  await db.query(`select public.admin_reject_id($1, 'cut_off')`, [DUP]);
  ok((await p()).id_redo_why === 'cut_off', 'the reason is kept for the player');
  await as(null); ok((await db.query(`select data->>'why' w from public.email_queue where template = 'id_again' order by id desc limit 1`)).rows[0].w === 'cut_off', 'and goes into the email');
}
// locks after the check
await as(LV);
await expectError(`update public.profiles set gender = 'male' where id = $1`, [LV], /locked_after_verification/, 'gender locks after the ID check');
await expectError(`update public.profiles set avatar_version = 2 where id = $1`, [LV], /photo_locked/, 'the photo locks after the ID check');
await expectError(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [LV + '/avatar.webp'], /row-level security/, 'a checked player cannot upload over the approved photo');
await expectError(`insert into storage.objects (bucket_id, name) values ('id-docs', $1)`, [LV + '/id-2.webp'], /row-level security/, 'a checked player cannot send another ID');
await expectError(`update public.profiles set photo_ok = true where id = $1`, [LV], /permission denied/, 'a player cannot approve their own photo');
await db.query(`select public.request_photo_change()`);
ok((await db.query(`select photo_ok from public.profiles where id = $1`, [LV])).rows[0].photo_ok === false, 'asking for a new photo takes the approval away');
await db.query(`update public.profiles set avatar_version = 2 where id = $1`, [LV]);
const pv = (await db.query(`select photo_ok, avatar_version from public.profiles where id = $1`, [LV])).rows[0];
ok(pv.avatar_version === 2 && pv.photo_ok === false, 'after asking, the player uploads a new photo, which waits for approval');
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_photo_queue()`)).rows.some(r => r.player_id === LV), 'the new photo waits for organisers');
await db.query(`select public.admin_approve_photo($1)`, [LV]);
ok((await db.query(`select photo_ok from public.profiles where id = $1`, [LV])).rows[0].photo_ok === true, 'organisers approve the new photo');
await as(LV);
ok((await db.query(`update public.profiles set phone = '+8801700000001' where id = $1 returning phone`, [LV])).rows.length === 1, 'a checked player still edits other details');

// a team is confirmed only when everyone is ready
await as(null);
const TEAMX = (await db.query(`insert into public.teams (category_id, event_id, name, captain_id, join_code) values ($1, $2, 'Ready Check', $3, 'T-RDYCHK') returning id`, [CGIRL, EV6, LV])).rows[0].id;
await db.query(`insert into public.team_members (team_id, player_id, event_id, status) values ($1, $2, $3, 'approved'), ($1, $4, $3, 'approved')`, [TEAMX, LV, EV6, GD]);
await as(ADM2, 'aal2');
const tc = (await db.query(`select * from public.admin_team_check($1)`, [TEAMX])).rows;
ok(tc.find(r => r.player_id === GD).problem === 'id_not_checked' && tc.find(r => r.player_id === LV).problem === null, 'organisers see who on a team is not ready and why');
await as(null);
await expectError(`update public.teams set status = 'confirmed' where id = $1`, [TEAMX], /team_not_ready/, 'a team with an unchecked player cannot be confirmed, not even by the server');
await db.query(`update public.team_members set status = 'removed' where team_id = $1 and player_id = $2`, [TEAMX, GD]);
await db.query(`update public.teams set status = 'confirmed', paid_at = now() where id = $1`, [TEAMX]);
ok(true, 'a team where everyone is ready can be confirmed');

// past seasons
await as('anon');
ok((await db.query(`select count(*)::int n from public.history_seasons`)).rows[0].n === 5, 'five past seasons are listed for everyone');
ok((await db.query(`select count(*)::int n from public.history_awards`)).rows[0].n === 32, 'the 32 individual awards from the site are listed');
ok((await db.query(`select name from public.history_teams where season_key = 'fs-s1' and result = 'champion'`)).rows[0].name === 'Thaelor', 'futsal Season 1 champions are Thaelor');
await expectError(`insert into public.history_seasons (key, sport, number, name, starts_on, ends_on) values ('vb-s9','volleyball',9,'x','2027-01-01','2027-01-01')`, [], /permission denied|row-level security/, 'the public cannot change past seasons');
await as(P1);
await expectError(`insert into public.player_history (player_id, season_key, category, team_name, status) values ($1, 'vb-s3', 'Girls, open age', 'Pythons', 'approved')`, [P1], /permission denied/, 'a player cannot approve their own season');
await expectError(`select public.claim_season('vb-s3', 'Martians', 'Pythons')`, [], /bad_category/, 'a season claim needs a real category');
await expectError(`select public.claim_award('vb-s3', 'Girls, open age', 'mvp')`, [], /season_first/, 'an award needs its season first');
const H1 = (await db.query(`select public.claim_season('vb-s3', 'Girls, open age', 'pythons') id`)).rows[0].id;
ok((await db.query(`select team_listed, status from public.player_history where id = $1`, [H1])).rows[0].team_listed === true, 'a team from the list is recognised (case ignored)');
const A1 = (await db.query(`select public.claim_award('vb-s3', 'Girls, open age', 'mvp') id`)).rows[0].id;
ok((await db.query(`select played_before from public.profiles where id = $1`, [P1])).rows[0].played_before === true, 'claiming a season marks the player as played before');
await db.query(`select public.claim_season('vb-s1', 'Girls, open age', 'My Own Team')`);
ok((await db.query(`select team_listed from public.player_history where season_key = 'vb-s1' and player_id = $1`, [P1])).rows[0].team_listed === false, 'a team not on the list is marked for organisers');
await as(P2);
ok((await db.query(`select * from public.player_history`)).rows.length === 0, 'players cannot see other players\' claims');
await db.query(`select public.claim_season('vb-s3', 'Girls, open age', 'Pythons')`);
const A2 = (await db.query(`select public.claim_award('vb-s3', 'Girls, open age', 'mvp') id`)).rows[0].id;
await as(ADM2, 'aal2');
const cq = (await db.query(`select * from public.admin_claim_queue()`)).rows;
ok(cq.some(r => r.kind === 'award' && r.winner_name === 'Subah Tasfia'), 'organisers see the winner\'s name from the site next to each award claim');
await db.query(`select public.admin_decide_claim('award', $1, true, 'matches Instagram')`, [A1]);
ok((await db.query(`select status from public.player_history where id = $1`, [H1])).rows[0].status === 'approved', 'approving an award also approves its season');
await expectError(`select public.admin_decide_claim('award', $1, true)`, [A2], /award_taken/, 'only one player can hold each award');
await db.query(`select public.admin_decide_claim('award', $1, false, 'not on the list')`, [A2]);
await as(P1);
await expectError(`select public.claim_season('vb-s3', 'Girls, open age', 'Ravens')`, [], /claim_decided/, 'a decided season cannot be changed by the player');
const H3 = (await db.query(`select id from public.player_history where season_key = 'vb-s1' and player_id = $1`, [P1])).rows[0].id;
await db.query(`select public.withdraw_claim('season', $1)`, [H3]);
ok((await db.query(`select * from public.player_history where id = $1`, [H3])).rows.length === 0, 'a player takes back a waiting season');
await as(ADM2, 'aal2');
await db.query(`select public.admin_give_history($1, 'vb-s4', 'Girls, open age', 'Pythons', 'setter')`, [P2]);
await expectError(`select public.admin_give_history($1, 'vb-s4', 'Girls, open age', 'Pythons', 'setter')`, [P1], /award_taken/, 'organisers cannot give an award that someone already holds');
ok((await db.query(`select status from public.player_awards where player_id = $1 and season_key = 'vb-s4'`, [P2])).rows[0].status === 'approved', 'organisers give a season and award directly');
await db.exec('reset role');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/019_levels_id_check_history.sql'), 'utf8'));   // re-run is safe
ok((await db.query(`select count(*)::int n from public.player_awards where status = 'approved'`)).rows[0].n === 2, '019 can be run again without losing claims');

// ---------- 025: two categories in one event, one team per category ----------
await as(null);
{
  const PC = await mk('twocat@example.com');
  await db.query(`update public.profiles set legal_name='Two Cats', date_of_birth='2008-03-03', gender='male' where id=$1`, [PC]);
  const ta = (await db.query(`insert into public.teams (category_id, event_id, name, captain_id, join_code) values ($1, $2, 'Cat A', $3, 'T-CATAAA') returning id`, [CU19, EV6, PC])).rows[0].id;
  const tb = (await db.query(`insert into public.teams (category_id, event_id, name, captain_id, join_code) values ($1, $2, 'Cat B', $3, 'T-CATBBB') returning id`, [CBOY, EV6, PC])).rows[0].id;
  const tc = (await db.query(`insert into public.teams (category_id, event_id, name, captain_id, join_code) values ($1, $2, 'Cat C', $3, 'T-CATCCC') returning id`, [CBOY, EV6, PC])).rows[0].id;
  await db.query(`insert into public.team_members (team_id, player_id, event_id, status) values ($1, $2, $3, 'approved')`, [ta, PC, EV6]);
  await db.query(`insert into public.team_members (team_id, player_id, event_id, status) values ($1, $2, $3, 'approved')`, [tb, PC, EV6]);
  ok(true, 'a player can be in two categories of the same event (025)');
  await expectError(`insert into public.team_members (team_id, player_id, event_id, status) values ($1, $2, $3, 'requested')`, [tc, PC, EV6], /unique|duplicate/, 'but only one team per category');
  ok((await db.query(`select category_id from public.team_members where team_id = $1`, [ta])).rows[0].category_id === CU19, 'the category is filled in from the team');
}
ok((await db.query(`select count(*)::int n from public.history_teams where name = 'Silhoutte'`)).rows[0].n === 0, 'the old Silhoutte spelling is gone from the lists');

// ---------- 026: team registration and payments ----------
console.log('\nTeam registration and payments (026)');
await as(ADM2, 'aal2');
const EV7 = (await db.query(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, price_early, early_until, price_late, late_from, payment_number)
  values ('pay-test', 'Pay test', 'volleyball', current_date + 30, 'open', 3800, 3500, now() + interval '1 day', 4000, now() + interval '20 days', '01700000000') returning id`)).rows[0].id;
const CPAY = (await db.query(`insert into public.event_categories (event_id, name, gender, min_players, max_players, team_slots) values ($1, 'Boys open', 'male', 1, 12, 1) returning id`, [EV7])).rows[0].id;
await as(P1);
const oc = (await db.query(`select * from public.open_categories()`)).rows.find(r => r.category_id === CPAY);
ok(oc && oc.price === 3500 && oc.payment_number === null && oc.places_left === 1, 'logged-in players see open categories with today\'s price and places left, no bKash number (045)');
await as(null);
ok((await db.query(`select public.event_price($1, now() + interval '5 days') p`, [EV7])).rows[0].p === 3800, 'after the early date the regular price applies');
ok((await db.query(`select public.event_price($1, now() + interval '25 days') p`, [EV7])).rows[0].p === 4000, 'late registrations pay the late price');
// captain (checked, ready) starts a team without a code
const CAPT = await mkp('capt26@example.com', 'Kabir Cap', '2003-03-03', 'male');
await db.query(`update public.profiles set avatar_version = 1, photo_ok = true, verified_at = now() where id = $1`, [CAPT]);
await as(CAPT);
await expectError(`select public.start_team($1, 'x')`, [CPAY], /team_name_required/, 'a team needs a name');
const T26 = (await db.query(`select public.start_team($1, 'Storm') t`, [CPAY])).rows[0].t;
const mt = (await db.query(`select * from public.my_teams()`)).rows[0];
ok(mt.team_name === 'Storm' && mt.is_captain && /^T-/.test(mt.join_code) && mt.status === 'forming' && mt.price === 3500, 'any player starts a team; the captain sees the join link and the price');
await expectError(`select public.start_team($1, 'Storm Two')`, [CPAY], /already_in_team/, 'one team per category');
await as(null);
const W26 = await mkp('wait26@example.com', 'Wasi Wait', '2002-02-02', 'male');
// payment
await as(W26);
await expectError(`select public.submit_payment($1, 'ABC12345XY')`, [T26], /not_captain/, 'only the captain enters the payment');
await as(CAPT);
await expectError(`select public.submit_payment($1, 'bad id!')`, [T26], /txid_invalid/, 'a transaction ID must look like a bKash one');
const PAY1 = (await db.query(`select public.submit_payment($1, ' 9ab3kd82lq ', '1234') p`, [T26])).rows[0].p;
const pr = (await db.query(`select txid, amount, status from public.team_payments where id = $1`, [PAY1])).rows[0];
ok(pr.txid === '9AB3KD82LQ' && pr.amount === 3500 && pr.status === 'waiting', 'the payment waits with the right amount and a tidy transaction ID');
await expectError(`select public.submit_payment($1, 'ZZZ12345XY')`, [T26], /payment_waiting/, 'one payment at a time');
// a second team, when the only place is taken, goes on the waitlist (042: taken = payment sent)
await as(W26);
const TW = (await db.query(`select public.start_team($1, 'Late Owls') t`, [CPAY])).rows[0].t;
ok((await db.query(`select status from public.my_teams()`)).rows[0].status === 'waitlist', 'when the category is full a new team goes on the waitlist');
await expectError(`select public.submit_payment($1, 'ABC12345XY')`, [TW], /team_not_payable/, 'a waitlist team cannot pay before it is offered a place');
await as(P1);
ok((await db.query(`select * from public.team_payments`)).rows.length === 0, 'other players cannot see a team\'s payment');
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_payment_queue()`)).rows.some(r => r.payment_id === PAY1), 'organisers see the waiting payment');
ok((await db.query(`select public.admin_decide_payment($1, true) s`, [PAY1])).rows[0].s === 'confirmed', 'payment received and every player ready: the team is confirmed');
// the same transaction ID cannot be used again
await as(null); await db.query(`update public.teams set status = 'forming', slot_held_until = now() + interval '1 day', place_held_until = now() + interval '1 day' where id = $1`, [TW]);
await as(W26);
await expectError(`select public.submit_payment($1, '9AB3KD82LQ')`, [TW], /txid_used/, 'a transaction ID can only be used once');
// unpaid slot released, waitlist moves up
await as(null);
const W2 = await mkp('wait27@example.com', 'Nabil Next', '2001-01-01', 'male');
await db.query(`update public.event_categories set team_slots = 2 where id = $1`, [CPAY]);
await db.query(`update public.teams set place_held_until = now() + interval '1 day' where id = $1`, [TW]);   // offered from the waitlist
await as(W2); const TN = (await db.query(`select public.start_team($1, 'Next Up') t`, [CPAY])).rows[0].t;
ok((await db.query(`select status from public.teams where id = $1`, [TN])).rows[0].status === 'waitlist', 'with 2 places taken the next team waits');
await as(null);
await db.query(`update public.teams set slot_held_until = now() - interval '1 minute', place_held_until = null where id = $1`, [TW]);
ok((await db.query(`select public.release_unpaid_teams() n`)).rows[0].n === 1, 'an unpaid team loses its place when its time runs out');
const after = (await db.query(`select id, status, slot_held_until from public.teams where id in ($1, $2)`, [TW, TN])).rows;
ok(after.find(r => r.id === TW).status === 'withdrawn' && after.find(r => r.id === TN).status === 'forming' && after.find(r => r.id === TN).slot_held_until, 'the oldest waitlist team is offered the place, with 24 hours to pay');
await expectError(`update public.teams set status = 'confirmed' where id = $1`, [TN], /team_not_paid|team_not_ready/, 'no team is confirmed without payment');
// public lists only from 5 days before
await as(P1);
ok((await db.query(`select * from public.public_team_lists($1)`, [EV7])).rows.length === 0, 'team lists stay private until 5 days before the tournament');
await as(null); await db.query(`update public.events set starts_on = current_date + 4 where id = $1`, [EV7]);
await as(P1);
const pl = (await db.query(`select * from public.public_team_lists($1)`, [EV7])).rows;
ok(pl.length === 1 && pl[0].team_name === 'Storm' && pl[0].players.length === 1, 'from 5 days before, confirmed teams and player names are public');
await db.exec('reset role');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/026_team_registration_and_payments.sql'), 'utf8'));
ok(true, '026 can be run again');

// --- 029: "my parent or guardian agrees" tick ---
await as(null);
const TEEN = await mkp('teen29@example.com', 'Sami Teen', '2011-06-06', 'male');
await as(TEEN);
await db.query(`update public.profiles set parent_ok_at = '2000-01-01' where id = $1`, [TEEN]);
const pok = (await db.query(`select parent_ok_at from public.profiles where id = $1`, [TEEN])).rows[0].parent_ok_at;
ok(pok && new Date(pok).getFullYear() >= 2026, 'the parent tick stores the real time, not a chosen date');
await db.query(`update public.profiles set parent_ok_at = null where id = $1`, [TEEN]);
ok((await db.query(`select parent_ok_at from public.profiles where id = $1`, [TEEN])).rows[0].parent_ok_at !== null, 'the parent tick cannot be taken back');
await as(null);
ok((await db.query(`select guardian_consent_at from public.profiles where id = $1`, [TEEN])).rows[0].guardian_consent_at === null, 'the parent tick does not count as guardian consent');
await db.exec('reset role');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/029_parent_ok_tick.sql'), 'utf8'));
ok(true, '029 can be run again');

console.log('\nEvery profile photo is checked (030)');
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/030_every_photo_checked.sql'), 'utf8'));
ok(true, '030 can be run again');
await as(null); const PH = await mk('photo030@example.com');
await db.query(`update public.profiles set legal_name='Pho Too', date_of_birth='2003-03-03', gender='female' where id=$1`, [PH]);
await as(PH);
await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [PH + '/avatar.webp']);
await db.query(`update public.profiles set avatar_version = 1 where id = $1`, [PH]);
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_photo_queue()`)).rows.some(r => r.player_id === PH), 'a photo added before the ID check waits for organisers');
await db.query(`select public.admin_approve_photo($1)`, [PH]);
ok(!(await db.query(`select * from public.admin_photo_queue()`)).rows.some(r => r.player_id === PH), 'an approved photo leaves the list');
await as(PH);
await db.query(`update public.profiles set avatar_version = 2 where id = $1`, [PH]);
ok((await db.query(`select photo_ok from public.profiles where id = $1`, [PH])).rows[0].photo_ok === false, 'a changed photo needs approval again');
await expectError(`select public.admin_ask_new_photo($1)`, [PH], /not_admin/, 'only organisers can ask for a new photo');
await expectError(`update public.profiles set photo_redo_at = null where id = $1`, [PH], /permission denied/, 'a player cannot clear the organisers\' note');
await as(ADM2, 'aal2');
await db.query(`select public.admin_ask_new_photo($1)`, [PH]);
await db.query(`delete from storage.objects where bucket_id = 'avatars' and name = $1`, [PH + '/avatar.webp']);
const ph = (await db.query(`select avatar_version, photo_ok, photo_redo_at from public.profiles where id = $1`, [PH])).rows[0];
ok(ph.avatar_version === 0 && !ph.photo_ok && ph.photo_redo_at, 'asking for a new photo removes it and leaves a note for the player');
ok((await db.query(`select count(*)::int n from storage.objects where name = $1`, [PH + '/avatar.webp'])).rows[0].n === 0, 'organisers can delete the photo file');
await as(PH);
await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [PH + '/avatar.webp']);
await db.query(`update public.profiles set avatar_version = 3 where id = $1`, [PH]);
ok((await db.query(`select photo_redo_at from public.profiles where id = $1`, [PH])).rows[0].photo_redo_at === null, 'a new photo clears the note');
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_photo_queue()`)).rows.some(r => r.player_id === PH), 'the new photo waits for organisers');
// a checked player with an approved photo
await db.query(`select public.admin_ask_new_photo($1)`, [LV]);
await db.query(`delete from storage.objects where bucket_id = 'avatars' and name = $1`, [LV + '/avatar.webp']);
await as(LV);
await db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [LV + '/avatar.webp']);
await db.query(`update public.profiles set avatar_version = 5 where id = $1`, [LV]);
ok(true, 'after organisers ask, a checked player can add a new photo');
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_photo_queue()`)).rows.some(r => r.player_id === LV), 'which waits for organisers');
await db.query(`select public.admin_approve_photo($1)`, [LV]);
// a player whose ID check is waiting: the photo is checked there
await as(PH); await db.query(`select public.send_id_for_check('passport', 'B7654321', 1)`);
await as(ADM2, 'aal2');
ok(!(await db.query(`select * from public.admin_photo_queue()`)).rows.some(r => r.player_id === PH), 'a photo with an ID check waiting is checked there, not listed twice');
await as('anon');
await expectError(`select public.admin_photo_queue()`, [], /permission denied/, 'logged out: no photo list');
await as(null);

console.log('\nUnder 18: a tick and an email to the parent (032)');
{
await as(null);
for (const f of ['031_team_list_shows_real_state.sql', '032_under18_and_photo_id.sql']) await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));   // the tests above re-ran older files
const born = y => new Date(Date.now() - y * 365.25 * 864e5).toISOString().slice(0, 10);
const T = await mk('teen32@example.com'), Y = await mk('young32@example.com'), G = await mk('grown32@example.com');
await db.query(`update public.profiles set legal_name='Sami Rahman http://x.co/9', date_of_birth=$2, gender='male', avatar_version=1 where id=$1`, [T, born(15)]);
await db.query(`update public.profiles set legal_name='Tuli Akter', date_of_birth=$2, gender='female' where id=$1`, [Y, born(11)]);
await db.query(`update public.profiles set legal_name='Grown Up', date_of_birth=$2, gender='female' where id=$1`, [G, born(25)]);
const maySend = async () => (await db.query(`select public.may_send_id() m`)).rows[0].m;
const setP = `select public.parent_agrees($1)`;
await as(T);
ok(await maySend() === false, 'under 18 without the tick: no ID can be sent');
for (const x of ['abc', 'a@b.com, c@d.com', 'a@b.com\nx@y.com', '']) await expectError(setP, [x], /parent_email_invalid/, `refused as the parent's email: ${JSON.stringify(x)}`);
await expectError(setP, ['Teen32@example.com'], /parent_email_own/, 'and not the player\'s own');
await db.query(setP, ['Parent@Example.com']); await db.query(setP, ['parent@example.com ']);
ok(await maySend() === true, 'with the tick and email, the ID can be sent');
await db.query(`select public.send_id_for_check('passport', 'T7654321', 1)`);
await expectError(`update public.parent_notices set emailed_at = now()`, [], /permission denied/, 'a player cannot change the record');
await expectError(`insert into public.parent_notices (player_name, parent_email) values ('x', 'x@example.com')`, [], /permission denied/, 'nor add one directly');
await expectError(`update public.profiles set guardian_consent_at = now() where id = $1`, [T], /permission denied/, 'nor set the yes on the profile');
await expectError(`select public.admin_parent_answer($1, true)`, [T], /not_admin/, 'nor answer for the parent');
await as(G);
ok((await db.query(`select * from public.parent_notices`)).rows.length === 0, 'other players cannot see the parent');
await expectError(setP, ['p@example.com'], /parent_not_needed/, 'an adult needs no parent');
await as(Y);
await expectError(setP, ['p@example.com'], /parent_not_needed/, 'under 13 stays closed');
await as('anon');
await expectError(`select * from public.parent_notices`, [], /permission denied/, 'logged out: nothing to see');
await expectError(setP, ['p@example.com'], /permission denied/, 'and no email can be sent');
await as(null);
const mails = (await db.query(`select * from public.email_queue where template='parent_notice'`)).rows;
ok(mails.length === 1 && mails[0].to_email === 'parent@example.com', 'one email, even when the same address is sent twice');
ok(!/[0-9:/]/.test(mails[0].data.name) && /^Sami Rahman/.test(mails[0].data.name), 'a link in the name does not reach the parent');
await db.query(`insert into public.email_queue (to_email, template, data) values ('stranger@example.com', 'parent_notice', '{"notice": 999999}')`);
const claimed = (await db.query(`select * from public.email_claim(500, 100000)`)).rows.filter(r => r.template === 'parent_notice');
ok(claimed.length === 1 && claimed[0].to_email === 'parent@example.com', 'the email job sends only to a parent a player really named');
await db.query(`select public.email_done($1, true)`, [claimed[0].id]);
const rec = (await db.query(`select * from public.parent_notices where player_id=$1`, [T])).rows[0];
ok(rec.ticked_at && rec.emailed_at, 'the times of the tick and of the email are kept');
await as(T);
await db.query(setP, ['two@example.com']); await db.query(setP, ['three@example.com']);
await expectError(setP, ['four@example.com'], /parent_email_limit/, 'three addresses at most');
await as(ADM2, 'aal2');
await db.query(`select public.admin_check_id($1, 'Sami Rahman', $2, 'male')`, [T, born(15)]);
ok((await db.query(`select verified_at v from public.profiles where id=$1`, [T])).rows[0].v, 'the organiser can approve the ID straight away');
await as(null);
await expectError(`update public.profiles set verified_at = now(), date_of_birth = $2 where id = $1`, [G, born(16)], /parent_first/, 'an ID that shows under 18 is not approved without the parent step');
const E32 = (await db.query(`insert into public.events (slug, name, sport, starts_on, ends_on, status) values ('parent-test', 'Parent test', 'volleyball', current_date + 30, current_date + 31, 'draft') returning id`)).rows[0].id;
const C32 = (await db.query(`insert into public.event_categories (event_id, name, gender) values ($1, 'U19', 'any') returning id`, [E32])).rows[0].id;
const why = async p => (await db.query(`select public.final_list_problem($1, $2) w`, [p, C32])).rows[0].w;
ok(!['guardian_required', 'id_not_checked'].includes(await why(T)), 'the team no longer waits for the under-18 player');
await as(ADM2, 'aal2'); await db.query(`select public.admin_parent_answer($1, false)`, [T]);
await as(null); ok(await why(T) === 'guardian_required', 'a parent\'s no takes the player off the ready list');
await as(T); await expectError(setP, ['parent@example.com'], /parent_refused/, 'and the player cannot tick again');
await as(ADM2, 'aal2'); await db.query(`select public.admin_parent_answer($1, true)`, [T]);
await as(null); ok(await why(T) !== 'guardian_required', 'until an organiser changes it back');
await db.query(`update public.profiles set date_of_birth = $2 where id = $1`, [T, born(12)]);
ok((await db.query(`select guardian_consent_at c from public.profiles where id=$1`, [T])).rows[0].c === null, 'a date of birth changed to under 13 loses the yes');
// tournament details for the emails
await db.query(`update public.events set status='open', venue='  ' where id=$1`, [E32]);
await db.query(`insert into public.events (slug, name, sport, starts_on, ends_on, status) values ('mail-draft', 'Mail draft', 'volleyball', current_date + 9, null, 'draft'), ('mail-old', 'Mail old', 'volleyball', current_date - 9, current_date - 8, 'closed')`);
const et = (await db.query(`select * from public.email_tournaments()`)).rows;
ok(et.some(e => e.id === E32 && e.venue === null) && !et.some(e => /^Mail/.test(e.name)), 'emails get open tournaments only, an empty venue counts as not set');
await as(T); await expectError(`select * from public.email_tournaments()`, [], /permission denied/, 'only the email job reads them'); await as(null);
await db.query(`delete from auth.users where id = $1`, [T]);
ok((await db.query(`select player_name n from public.parent_notices where id = $1`, [rec.id])).rows[0].n.startsWith('Sami Rahman'), 'the record stays when the account is deleted');
}

console.log('\nOld ID numbers erased (033)');
{
await as(null);
const O = await mk('old33@example.com'), W = await mk('wait33@example.com');
for (const [p, n] of [[O, 'Old Checked'], [W, 'Old Waiting']]) await db.query(`update public.profiles set legal_name=$2, date_of_birth='2001-01-01', gender='female', avatar_version=1 where id=$1`, [p, n]);
await db.query(`update public.profiles set verified_at=now(), photo_ok=true, id_type='nid', id_last4='6789', id_hash='abc33' where id=$1`, [O]);
await db.query(`insert into public.id_submissions (player_id, id_type, id_number) values ($1, 'nid', '1990123456789')`, [W]);
const others = async () => JSON.stringify((await db.query(`select to_jsonb(p) - 'id_last4' - 'id_hash' - 'updated_at' j from public.profiles p order by id`)).rows);
const before = await others();
const res = await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/033_erase_old_id_numbers.sql'), 'utf8'));
ok(Object.values(res.at(-1).rows[0]).every(n => Number(n) === 0), 'no number, last digits or fingerprint is left');
ok(await others() === before, 'nothing else on any profile changed: checked players stay checked');
const w = (await db.query(`select id_type, id_number from public.id_submissions where player_id=$1`, [W])).rows[0];
ok(w && w.id_type === 'nid' && w.id_number === null, 'a waiting ID stays in the list, without its number');
}

console.log('\nEmails to captains and released teams (034)');
{
await as(null);
const m34 = fs.readFileSync(path.join(root, 'supabase/migrations/034_captain_emails_and_released_teams.sql'), 'utf8');
const m35 = fs.readFileSync(path.join(root, 'supabase/migrations/035_registration_last_gaps.sql'), 'utf8');
await db.exec(m34); await db.exec(m35); await db.exec(m35);   // older files were run again above
const ev = (await db.query(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, payment_number) values ('mail34', 'Mail Cup', 'volleyball', current_date + 30, 'open', 3000, '01700000000') returning id`)).rows[0].id;
const cat = (await db.query(`insert into public.event_categories (event_id, name, gender, min_players, max_players, team_slots) values ($1, 'Boys', 'male', 1, 12, 1) returning id`, [ev])).rows[0].id;
const X = await mkp('x34@example.com', 'Xavi One', '2003-03-03', 'male'), Y = await mkp('y34@example.com', 'Yusuf Two', '2003-03-03', 'male'), Z = await mkp('z34@example.com', 'Zaid Three', '2003-03-03', 'male');
await db.query(`update public.profiles set avatar_version = 1, photo_ok = true, verified_at = now() where id = any($1)`, [[X, Y, Z]]);
const mails = async (tpl) => { await as(null); return (await db.query(`select to_email, data from public.email_queue where template = $1 and data->>'event' = $2`, [tpl, ev])).rows; };
await as(X); const TX = (await db.query(`select public.start_team($1, 'Falcons') t`, [cat])).rows[0].t;
const jc = (await db.query(`select join_code c from public.my_teams() where team_id = $1`, [TX])).rows[0].c;
await as(Z); await db.query(`select public.request_join($1)`, [jc]);
await as(Y); const TY = (await db.query(`select public.start_team($1, 'Hawks') t`, [cat])).rows[0].t;
// a payment that is not found, after the time ran out
await as(X); const p1 = (await db.query(`select public.submit_payment($1, 'WRONG12345') p`, [TX])).rows[0].p;
await as(null); await db.query(`update public.teams set slot_held_until = now() - interval '1 hour' where id = $1`, [TX]);
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, false)`, [p1]); await db.query(`select public.admin_decide_payment($1, false)`, [p1]);
const nf = await mails('team_payment_not_found');
ok(nf.length === 1 && nf[0].to_email === 'x34@example.com' && nf[0].data.team === 'Falcons' && nf[0].data.until, 'payment not found: one email to the captain, even after two presses');
// released, and the waitlist moves up
await db.query(`update public.teams set slot_held_until = now() - interval '1 minute', recheck_until = now() - interval '1 minute' where id = $1`, [TX]);
await db.query(`select public.release_unpaid_teams()`);
ok((await mails('team_released')).length === 1 && (await mails('team_place_offered')).map(r => r.to_email).join() === 'y34@example.com', 'released: the captain is told, and the next captain gets the offer');
await as(X); ok((await db.query(`select status from public.my_teams() where team_id = $1`, [TX])).rows[0]?.status === 'withdrawn', 'the captain still sees the released team');
await as(Z); ok((await db.query(`select * from public.my_teams() where team_id = $1`, [TX])).rows.length === 0, 'its other players do not');
ok((await db.query(`select public.start_team($1, 'Free Again') t`, [cat])).rows[0].t, 'its players are free to start or join another team');
await as(X); const T2 = (await db.query(`select public.start_team($1, 'falcons') t`, [cat])).rows[0].t;
ok(!!T2 && !(await db.query(`select team_id from public.my_teams()`)).rows.some(r => r.team_id === TX), 'the captain can start again with the same name, and the old team leaves the view');
// paid and confirmed
await as(Y); const p2 = (await db.query(`select public.submit_payment($1, 'RIGHT12345') p`, [TY])).rows[0].p;
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, true)`, [p2]); await db.query(`select public.admin_decide_payment($1, false)`, [p2]);
ok((await mails('team_confirmed')).length === 1, 'confirmed: one email to the captain');
ok((await db.query(`select status from public.team_payments where id = $1`, [p2])).rows[0].status === 'received' && (await mails('team_payment_not_found')).length === 1, 'a payment already accepted cannot be turned down by an old page');
const cl = (await db.query(`select template from public.email_claim(500, 100000)`)).rows.map(r => r.template);
ok(['team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed'].every(k => cl.includes(k)), 'the email job picks all four up');
await as(X); await expectError(`select public.queue_team_email($1, 'team_confirmed')`, [T2], /permission denied/, 'players cannot send these emails'); await as(null);
}

console.log('\nPayment deadline, late charge, vice captain (034)');
{
await as(null);
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/037_late_payments_until_3_days_before.sql'), 'utf8'));   // older files were run again above
const ev = (await db.query(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, payment_number, pay_by, late_fee_per_day, late_days)
  values ('late34', 'Late Cup', 'volleyball', current_date + 11, 'open', 3000, '01700000000', now() + interval '3 days', 100, 5) returning id`)).rows[0].id;
const cat = (await db.query(`insert into public.event_categories (event_id, name, gender, min_players, max_players) values ($1, 'Boys', 'male', 1, 12) returning id`, [ev])).rows[0].id;
const [A, B, C, D] = [await mkp('a35@example.com', 'Abir', '2003-03-03', 'male'), await mkp('b35@example.com', 'Babul', '2003-03-03', 'male'), await mkp('c35@example.com', 'Chayan', '2003-03-03', 'male'), await mkp('d35@example.com', 'Dipu', '2003-03-03', 'male')];
// the last day to pay (3 days before the start) moves along: 5 days after the deadline
const due = async (x) => { await as(null); await db.query(`update public.events set pay_by = now() + $2::interval, starts_on = ((now() + $2::interval) at time zone 'Asia/Dhaka')::date + 8 where id = $1`, [ev, x]); };
const run = async () => { await as(null); return (await db.query(`select public.release_unpaid_teams() n`)).rows[0].n; };
const mails = async (tpl) => { await as(null); return (await db.query(`select to_email, data from public.email_queue where template = $1 and data->>'event' = $2 order by to_email`, [tpl, ev])).rows; };
const mine = async (who, id) => { await as(who); return (await db.query(`select * from public.my_teams() left join public.my_team_terms() using (team_id) where team_id = $1`, [id])).rows[0]; };
const st = async (id) => { await as(null); return (await db.query(`select status from public.teams where id = $1`, [id])).rows[0].status; };
const setDue = (id, x) => db.query(`select public.admin_set_team_deadline($1, ${x === null ? 'null' : `now() + interval '${x}'`})`, [id]);
const start = async (who, name) => { await as(who); return (await db.query(`select public.start_team($1, $2) t`, [cat, name])).rows[0].t; };
const TA = await start(A, 'Alpha'), TD = await start(D, 'Delta');
let m = await mine(A, TA);
ok(m.status === 'forming' && m.price === 3000 && m.late_charge === 0 && Math.round((m.slot_held_until - Date.now()) / 864e5) === 3 && m.pay_until - m.slot_held_until > 4 * 864e5 && /T17:59:59/.test(m.pay_until.toISOString()), 'every team gets the one deadline; the last day to pay ends at midnight in Dhaka', m);
for (const w of [B, C]) { await as(w); await db.query(`select public.request_join($1)`, [m.join_code]); }
await as(A);
await expectError(`select public.captain_set_vice($1, $2)`, [TA, B], /not_in_team/, 'a vice captain must be an accepted player');
await db.query(`select public.captain_decide($1, $2, true)`, [TA, B]);
await expectError(`select public.captain_set_vice($1, $2)`, [TA, A], /not_in_team/, 'the captain cannot be the vice captain too');
await db.query(`select public.captain_set_vice($1, $2)`, [TA, B]);
await as(B); await expectError(`select public.captain_set_vice($1, $2)`, [TA, B], /not_captain/, 'only the captain chooses the vice captain');
ok((await mine(B, TA)).vice_id === B, 'the team sees who the vice captain is');
// reminder
await run(); ok((await mails('team_pay_reminder')).length === 0, 'no reminder three days before');
await due('20 hours'); await run(); await run();
let rm = await mails('team_pay_reminder');
ok(rm.map(r => r.to_email).join() === 'a35@example.com,b35@example.com,d35@example.com', 'one day before: one reminder each to captain and vice captain', rm);
ok(rm[0].data.late_fee === 100 && rm[0].data.until && rm[0].data.last, 'the reminder knows the late charge and both dates');
// one team gets its own deadline
await as(A); await expectError(`select public.admin_set_team_deadline($1, now() + interval '9 days')`, [TA], /not_admin/, 'a captain cannot move the deadline');
await as(ADM2, 'aal2'); await expectError(`select public.admin_set_team_deadline($1, now() - interval '1 hour')`, [TA], /deadline_past/, 'a new deadline must be in the future');
await setDue(TD, '4 days');
await due('-1 hour'); ok(await run() === 0 && await st(TA) === 'forming', 'an hour late: the team keeps its place');
m = await mine(A, TA); ok(m.late_charge === 100 && m.price === 3100, 'and pays 100 taka more', m);
await due('-25 hours'); m = await mine(A, TA); ok(m.price === 3200, 'the second day adds another 100', m.price);
await as(C); ok((await db.query(`select price from public.open_categories() where category_id = $1`, [cat])).rows[0].price === 3200, 'a new team sees the late price too');
ok((await mine(D, TD)).price === 3000, 'the team with its own deadline pays no late charge');
await as(ADM2, 'aal2'); const rows = (await db.query(`select * from public.admin_event_teams($1) join public.admin_team_terms($1) using (team_id)`, [ev])).rows;
ok(rows.find(r => r.team_id === TD).own_deadline && !rows.find(r => r.team_id === TA).own_deadline && rows.find(r => r.team_id === TA).late_charge === 200, 'organisers see own deadlines and late charges');
await as(A); const pay = (await db.query(`select public.submit_payment($1, 'LATE123456') p`, [TA])).rows[0].p;
ok((await db.query(`select amount from public.team_payments where id = $1`, [pay])).rows[0].amount === 3200, 'the payment is recorded with the late charge');
await due('-6 days'); await db.query(`update public.team_payments set submitted_at = now() - interval '6 days' + interval '25 hours' where id = $1`, [pay]); ok(await run() === 1 && await st(TA) === 'submitted', 'a payment still being checked keeps the place');
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, false)`, [pay]);
m = await mine(A, TA); ok(m.price === 3200 && m.late_charge === 200 && Math.round((m.pay_until - Date.now()) / 36e5) === 24, 'not found after the last day: 24 more hours, at the price of the day it was sent (035)', m);
ok(await run() === 0, 'and the place is kept meanwhile');
await as(null); await db.query(`update public.teams set recheck_until = now() - interval '1 minute' where id = $1`, [TA]);
await as(A); await expectError(`select public.submit_payment($1, 'LATE123457')`, [TA], /pay_time_over/, 'after the last day nobody can pay');
await as(C); await expectError(`select public.start_team($1, 'Too Late')`, [cat], /registration_closed/, 'or start a team');
ok(await run() === 1 && await st(TA) === 'withdrawn' && await st(TD) === 'withdrawn', 'after the last day the place is gone, also for the team with its own later deadline (037)');
ok((await mails('team_released')).map(r => r.to_email).join() === 'a35@example.com,b35@example.com,d35@example.com', 'captain and vice captain are told');
// the organiser gives the released team more time: only when the tournament moves
await as(ADM2, 'aal2'); await expectError(`select public.admin_set_team_deadline($1, now() + interval '2 days')`, [TA], /deadline_after_last_day/, 'no deadline after the last day to pay (037)');
await as(null); await db.query(`update public.events set starts_on = current_date + 12 where id = $1`, [ev]);
await as(ADM2, 'aal2'); await setDue(TA, '2 days');
m = await mine(A, TA); ok(m.status === 'forming' && m.players === 2 && m.price === 3000 && (await mine(B, TA)).vice_id === B && !(await mine(C, TA)), 'more time brings the released team back with its accepted players and vice captain', m);
await as(ADM2, 'aal2'); await setDue(TA, null); await due('-6 days'); ok(await run() === 1, 'back to the general deadline: the place is released again');
await start(B, 'Bravo').then(() => ok(false, 'start after the last day'), () => ok(true, 'still closed for new teams'));
await due('2 days'); await start(B, 'Alpha');
await as(ADM2, 'aal2'); await expectError(`select public.admin_set_team_deadline($1, now() + interval '2 days')`, [TA], /team_name_taken/, 'a released team cannot come back when its name is taken');
await as(null); await db.query(`update public.teams set name = 'Bravo' where captain_id = $1 and status = 'forming'`, [B]);
await as(ADM2, 'aal2'); await setDue(TA, '2 days');
ok((await mine(A, TA)).players === 1, 'a player who moved to another team stays there');
await as(null); await db.query(`update public.events set late_fee_per_day = 0 where id = $1`, [ev]); await due('-1 minute');
ok(await run() === 1, 'without a late charge the place goes at the deadline');
await db.query(`update public.events set pay_by = null where id = $1`, [ev]); ok(await run() === 0, 'without a deadline nobody loses a place');
await as(A); for (const f of [`team_deadline('${TA}')`, `team_late_charge('${TA}')`]) await expectError(`select public.${f}`, [], /permission denied/, 'the inside functions are closed'); await as(null);
}

console.log('\nLast gaps in registration (035)');
{
await as(null);
const ev = (await db.query(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, payment_number, pay_by) values ('gap35', 'Gap Cup', 'volleyball', current_date + 30, 'open', 3000, '01700000000', now() + interval '3 days') returning id`)).rows[0].id;
const cat = (await db.query(`insert into public.event_categories (event_id, name, gender, min_players, max_players) values ($1, 'Boys', 'male', 2, 3) returning id`, [ev])).rows[0].id;
const [A, B, C, D] = [await mkp('a36@example.com', 'Arif', '2003-03-03', 'male'), await mkp('b36@example.com', 'Bappi', '2003-03-03', 'male'), await mkp('c36@example.com', 'Chanchal', '2003-03-03', 'male'), await mkp('d36@example.com', 'Dulal', '2003-03-03', 'male')];
const ready = async (ids) => { await as(null); await db.query(`update public.profiles set avatar_version = 1, photo_ok = true, verified_at = now() where id = any($1)`, [ids]); };
const start = async (who, name) => { await as(who); return (await db.query(`select public.start_team($1, $2) t`, [cat, name])).rows[0].t; };
const st = async (id) => { await as(null); return (await db.query(`select status from public.teams where id = $1`, [id])).rows[0].status; };
// started by mistake
const T0 = await start(A, 'Oops');
await as(B); await expectError(`select public.withdraw_team($1)`, [T0], /not_captain/, 'only the captain can withdraw a team');
await as(A); await db.query(`select public.withdraw_team($1)`, [T0]);
ok(await st(T0) === 'withdrawn' && (await db.query(`select count(*)::int n from public.email_queue where data->>'event' = $1`, [ev])).rows[0].n === 0, 'a captain withdraws an unpaid team, without an email');
await as(A); ok((await db.query(`select * from public.my_teams()`)).rows.every(r => r.team_id !== T0), 'and it leaves the Team tab');
const T1 = await start(A, 'Oops'); ok(!!T1, 'the captain is free to start again with the same name');
await as(ADM2, 'aal2'); ok((await db.query(`select pay_until from public.admin_team_terms($1) where team_id = $2`, [ev, T0])).rows[0].pay_until === null, 'a withdrawn team is not offered more time');
await expectError(`delete from public.event_categories where id = $1`, [cat], /category_has_teams/, 'a category with a team cannot be removed');
const empty = (await db.query(`insert into public.event_categories (event_id, name) values ($1, 'Empty') returning id`, [ev])).rows[0].id;
await db.query(`delete from public.event_categories where id = $1`, [empty]); ok(true, 'an empty category can');
// squad and payment
await as(A); const code = (await db.query(`select join_code c from public.my_teams() where team_id = $1`, [T1])).rows[0].c;
await as(B); await db.query(`select public.request_join($1)`, [code]);
await as(A); await db.query(`select public.captain_decide($1, $2, true)`, [T1, B]);
const p1 = (await db.query(`select public.submit_payment($1, 'WRONG35001') p`, [T1])).rows[0].p;
await expectError(`select public.withdraw_team($1)`, [T1], /payment_waiting/, 'no withdrawing while a payment is being checked');
// not found, deadline over meanwhile
await as(null); await db.query(`update public.events set pay_by = now() - interval '2 days', late_fee_per_day = 100, late_days = 1 where id = $1`, [ev]);
await db.query(`update public.team_payments set submitted_at = now() - interval '3 days' where id = $1`, [p1]);
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, false)`, [p1]);
await as(null); ok((await db.query(`select public.release_unpaid_teams() n`)).rows[0].n === 0 && await st(T1) === 'forming', 'paid on time but not found: the place is not lost at once');
await as(A); let m = (await db.query(`select * from public.my_teams() join public.my_team_terms() using (team_id) where team_id = $1`, [T1])).rows[0];
ok(m.price === 3000 && m.late_charge === 0 && m.slot_held_until > new Date(), 'and the second try costs no late charge', m);
const p2 = (await db.query(`select public.submit_payment($1, 'WRONG35002') p`, [T1])).rows[0].p;
await as(null); await db.query(`update public.teams set recheck_until = now() - interval '1 minute' where id = $1`, [T1]);
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, false)`, [p2]);
await as(null); ok((await db.query(`select recheck_until < now() y from public.teams where id = $1`, [T1])).rows[0].y, 'the extra 24 hours are given once');
await db.query(`update public.events set pay_by = now() + interval '3 days' where id = $1`, [ev]); await ready([A, B]);
await as(A); const p3 = (await db.query(`select public.submit_payment($1, 'RIGHT35003') p`, [T1])).rows[0].p;
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, true)`, [p3]);
await as(null); const inv = (await db.query(`select data from public.email_queue where template = 'team_invoice' and data->>'event' = $1`, [ev])).rows;
ok(inv.length === 1 && inv[0].data.amount === 3000 && inv[0].data.txid === 'RIGHT35003' && inv[0].data.invoice.length === 8, 'payment received: one invoice with amount and transaction ID', inv);
ok((await db.query(`select template from public.email_claim(500, 100000)`)).rows.some(r => r.template === 'team_invoice'), 'the email job sends it');
ok(await st(T1) === 'confirmed', 'and the team is confirmed');
// a confirmed squad can change until the lists lock
await as(A); await expectError(`select public.withdraw_team($1)`, [T1], /withdraw_paid/, 'a paid team is withdrawn by an organiser');
await expectError(`select public.captain_remove($1, $2)`, [T1, B], /squad_at_minimum/, 'a confirmed team cannot drop below the minimum');
await as(null); await db.query(`update public.events set status = 'closed' where id = $1`, [ev]);
await as(C); await db.query(`select public.request_join($1)`, [code]);
await as(A); await expectError(`select public.captain_decide($1, $2, true)`, [T1, C], /player_not_ready/, 'a new player in a confirmed team must be ready first');
await ready([C]); await as(A); await db.query(`select public.captain_decide($1, $2, true)`, [T1, C]); await db.query(`select public.captain_remove($1, $2)`, [T1, B]);
ok((await db.query(`select count(*)::int n from public.team_members where team_id = $1 and status = 'approved'`, [T1])).rows[0].n === 2 && await st(T1) === 'confirmed', 'a player is swapped and the team stays confirmed');
await as(null); await db.query(`update public.events set starts_on = current_date + 5 where id = $1`, [ev]);
await as(A); await expectError(`select public.captain_remove($1, $2)`, [T1, C], /team_locked/, 'five days before, the squad is locked');
await as(D); await expectError(`select public.request_join($1)`, [code], /team_locked/, 'and nobody can join');
await as(ADM2, 'aal2'); await db.query(`select public.withdraw_team($1)`, [T1]); ok(await st(T1) === 'withdrawn', 'an organiser can withdraw a paid team');
await as(ADM2, 'aal2'); await expectError(`delete from public.event_categories where id = $1`, [cat], /category_has_teams/, 'a category with payments stays, even when its teams are gone');
await as(null);
}

console.log('\nA fee for each category, and a coach (036)');
{
await as(null);
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/036_category_fees_and_coach.sql'), 'utf8')); await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/037_late_payments_until_3_days_before.sql'), 'utf8'));   // older files were run again above
const ev = (await db.query(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, payment_number, pay_by, late_fee_per_day, late_days) values ('fee36', 'Fee Cup', 'volleyball', current_date + 30, 'open', 2000, '01700000000', now() - interval '1 hour', 100, 3) returning id`)).rows[0].id;
const [own, gen] = (await db.query(`insert into public.event_categories (event_id, name, gender, min_players, max_players, fee_bdt) values ($1, 'Own', 'male', 1, 2, 1500), ($1, 'General', 'male', 1, 2, null) returning id`, [ev])).rows.map(r => r.id);
const [A, B, C] = [await mkp('a37@example.com', 'Anik', '2003-03-03', 'male'), await mkp('b37@example.com', 'Badhon', '2003-03-03', 'male'), await mkp('c37@example.com', 'Chisty', '2003-03-03', 'male')];
await as(A); const oc = (await db.query(`select category_id, price from public.open_categories()`)).rows;
ok(oc.find(r => r.category_id === own).price === 1600 && oc.find(r => r.category_id === gen).price === 2100, 'a category shows its own fee, or the tournament fee, with the late charge', oc);
const T = (await db.query(`select public.start_team($1, 'Fee Own') t`, [own])).rows[0].t, G = (await db.query(`select public.start_team($1, 'Fee General') t`, [gen])).rows[0].t;
const mine = (await db.query(`select team_id, price, join_code from public.my_teams()`)).rows;
ok(mine.find(r => r.team_id === T).price === 1600 && mine.find(r => r.team_id === G).price === 2100, 'the Team tab shows the same');
const p = (await db.query(`select public.submit_payment($1, 'FEE3600001') p`, [T])).rows[0].p;
ok((await db.query(`select amount from public.team_payments where id = $1`, [p])).rows[0].amount === 1600, 'and the payment is recorded with it');
const code = mine.find(r => r.team_id === T).join_code;
for (const w of [B, C]) { await as(w); await db.query(`select public.request_join($1)`, [code]); }
await as(A); await db.query(`select public.captain_decide($1, $2, true)`, [T, B]);
await expectError(`select public.captain_decide($1, $2, true)`, [T, C], /squad_full/, 'the captain counts in the squad limit');
await db.query(`select public.captain_set_coach($1, '  Coach   Kamal ')`, [T]);
const coach = async (who, id) => { await as(who); return (await db.query(`select coach_name c from public.teams where id = $1`, [id])).rows[0]?.c; };
ok(await coach(B, T) === 'Coach Kamal' && !await coach(P1, T), 'a full team can still name a coach; the team sees the name, other players do not');
await as(A); ok((await db.query(`select players from public.my_teams() where team_id = $1`, [T])).rows[0].players === 2, 'the coach is not counted as a player');
await as(B); await expectError(`select public.captain_set_coach($1, 'Me')`, [T], /not_captain/, 'only the captain names the coach');
await as(A); await expectError(`select public.captain_set_coach($1, 'x')`, [T], /coach_name/, 'one letter is not a name');
await db.query(`select public.captain_set_coach($1, 'Someone')`, [G]); await db.query(`select public.captain_set_coach($1, '')`, [G]); ok(await coach(A, G) === null, 'an empty name removes the coach');
await as(null); await db.query(`update public.events set status = 'done' where id = $1`, [ev]); ok(await coach(A, T) === null, 'coach names are erased when the tournament is finished');
await as(null);
}

console.log('\nLate payments until 3 days before the tournament (037)');
{
await as(null);
const one = async (q, a = []) => (await db.query(q, a)).rows[0];
let x = await one(`select public.event_last_pay('2027-02-20') = '2027-02-17 23:59:59+06' last, public.late_charge('2027-02-10 23:59:59+06', 100, 10000, '2027-02-17 15:00+06') c7, public.late_charge('2027-02-10 23:59:59+06', 100, 10000, '2027-02-17 23:59:59+06') c7end, public.late_charge('2027-02-10 23:59:59+06', 100, 10000, '2027-02-11 00:05+06') c1`);
ok(x.last && x.c7 === 700 && x.c7end === 700 && x.c1 === 100, 'deadline on the 10th, start on the 20th: pay through the 17th, with 700 taka that day', x);
const ev = (await one(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, payment_number, pay_by, late_fee_per_day) values ('last37', 'Last Cup', 'volleyball', current_date + 20, 'open', 3000, '01700000000', now() - interval '8 days 20 hours', 100) returning id`)).id;
const cat = (await one(`insert into public.event_categories (event_id, name, gender, min_players, max_players) values ($1, 'Boys', 'male', 1, 3) returning id`, [ev])).id;
const [A, B] = [await mkp('a38@example.com', 'Asif', '2003-03-03', 'male'), await mkp('b38@example.com', 'Bijoy', '2003-03-03', 'male')];
await as(A); const TA = (await one(`select public.start_team($1, 'Last One') t`, [cat])).t;
const mine = async () => { await as(A); return one(`select * from public.my_teams() join public.my_team_terms() using (team_id) where team_id = $1`, [TA]); };
ok((await mine()).price === 3900, 'nine days late: still open, 900 taka more');
const p = (await one(`select public.submit_payment($1, 'LAST370001') p`, [TA])).p;
// turned down after the last day, one day before the start: time to correct the ID, but not into the tournament
await as(null); await db.query(`update public.events set starts_on = (now() at time zone 'Asia/Dhaka')::date + 1 where id = $1`, [ev]);
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, false)`, [p]);
const m = await mine();
await as(null); x = await one(`select $1::timestamptz = least($1::timestamptz, (starts_on::timestamp at time zone 'Asia/Dhaka')) and $1::timestamptz > now() y from public.events where id = $2`, [m.pay_until, ev]);
ok(x.y && m.status === 'forming' && m.pay_until - Date.now() <= 24 * 36e5, 'a wrong transaction ID can be corrected after the last day, until the first day', m);
await as(B); await expectError(`select public.start_team($1, 'New One')`, [cat], /registration_closed/, 'no new team after the last day');
await as(A); ok(!!(await one(`select public.submit_payment($1, 'LAST370002') p`, [TA])).p, 'and the corrected ID is accepted');
// received by mistake
await as(ADM2, 'aal2'); const q = (await one(`select payment_id from public.admin_payment_queue() where team_id = $1`, [TA])).payment_id; await db.query(`select public.admin_decide_payment($1, true)`, [q]);
await as(A); await expectError(`select public.admin_undo_payment($1)`, [TA], /not_admin/, 'a captain cannot take a payment back');
await as(ADM2, 'aal2'); await db.query(`select public.admin_undo_payment($1)`, [TA]);
ok((await one(`select count(*)::int n from public.admin_payment_queue() where payment_id = $1`, [q])).n === 1 && (await mine()).status === 'submitted' && !(await mine()).paid_at, 'a payment marked as received by mistake waits to be checked again');
await as(null); ok((await one(`select count(*)::int n from public.email_queue where template = 'team_invoice' and data->>'event' = $1`, [ev])).n === 0, 'and the invoice that was not sent yet is gone');
await as(ADM2, 'aal2'); await expectError(`select public.admin_undo_payment($1)`, [TA], /not_paid/, 'it can be taken back once'); await as(null);
// one deadline for a team, too late when the tournament moves forward
await as(null); await db.query(`update public.events set starts_on = current_date + 20, pay_by = now() + interval '30 days' where id = $1`, [ev]);
ok((await one(`select public.team_deadline($1) = public.event_last_pay(starts_on) y from public.events where id = $2`, [TA, ev])).y, 'a deadline after the last day counts as the last day');
await db.query(`delete from public.team_payments where team_id = $1`, [TA]);
await db.query(`update public.events set starts_on = null, pay_by = now() - interval '40 days' where id = $1`, [ev]); await db.query(`update public.teams set recheck_until = null where id = $1`, [TA]);
ok((await one(`select public.release_unpaid_teams() n`)).n === 0, 'without a first day nobody loses a place');
ok((await one(`select count(*)::int n from public.legal_documents where key = 'payment' and version = '1.3'`)).n === 1 && fs.readFileSync(path.join(root, 'supabase/migrations/037_late_payments_until_3_days_before.sql'), 'utf8').includes(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'legal/en/payment-1.3.md'))).digest('hex')), 'Payment Policy 1.3 is registered with the text on the site');
x = await one(`select bool_or(has_function_privilege(r, p.oid, 'execute')) y from pg_proc p, unnest(array['anon', 'authenticated']) r where p.pronamespace = 'public'::regnamespace and p.proname in ('auth_confirmed_kick', 'email_queue_kick', 'team_members_category', 'teams_confirm_guard', 'teams_waitlist_guard', 'event_last_pay')`);
ok(!x.y, 'the inside functions and triggers are closed to everybody');
await db.query(`update public.events set status = 'done' where id = $1`, [ev]);
}

console.log('\nID already seen by an organiser (038)');
{
await as(null);
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/038_id_already_seen.sql'), 'utf8'));   // older files were run again above
const born = y => { const d = new Date(); d.setFullYear(d.getFullYear() - y); d.setDate(d.getDate() - 40); return d.toISOString().slice(0, 10); };
const [A, Y, Q, K] = [await mk('seen-a@example.com'), await mk('seen-y@example.com'), await mk('seen-q@example.com'), await mk('seen-k@example.com')];
for (const [p, n, b] of [[A, 'Aniq Hasan', born(22)], [Y, 'Yusuf Ali', born(16)], [Q, 'Qadir Khan', born(20)], [K, 'Kabir Das', born(12)]]) await db.query(`update public.profiles set legal_name = $2, date_of_birth = $3, gender = 'male' where id = $1`, [p, n, b]);
await db.query(`update public.profiles set avatar_version = 1 where id = $1`, [A]);
await db.query(`insert into public.id_submissions (player_id, id_type) values ($1, 'nid')`, [Q]);
const seen = `select public.admin_id_seen($1, $2, $3, 'male', $4) r`;
const pr = async p => { await as(null); return (await db.query(`select * from public.profiles where id = $1`, [p])).rows[0]; };
const mails = async p => { await as(null); return (await db.query(`select data from public.email_queue where template = 'id_seen' and to_email = (select email from public.profiles where id = $1)`, [p])).rows; };
await as(A); await expectError(seen, [A, 'Aniq Hasan', born(22), null], /not_admin/, 'a player cannot mark an ID as seen');
await expectError(`update public.profiles set id_seen_at = now() where id = $1`, [A], /permission denied/, 'or set it directly');
await as(ADM2, 'aal2');
await expectError(seen, [A, ' ', born(22), null], /details_required/, 'the name on the ID is needed');
await expectError(seen, [Q, 'Qadir Khan', born(20), null], /id_waiting/, 'a photo that was sent is checked the normal way');
await expectError(seen, [K, 'Kabir Das', born(12), null], /guardian_required_under_13/, 'under 13 stays closed');
ok((await db.query(seen, [A, 'Aniq Hasan Khan', born(22), 'nid'])).rows[0].r === 'verified', 'a known player is verified without a photo of the ID');
let p = await pr(A);
ok(p.verified_at && p.verified_by === ADM2 && p.id_seen_at && p.id_seen_by === ADM2 && p.legal_name === 'Aniq Hasan Khan' && p.id_type === 'nid', 'who, when and which ID are kept');
ok(!p.photo_ok, 'the profile photo still waits for its own approval');
let m = await mails(A); ok(m.length === 1 && m[0].data.parent === false && m[0].data.photo === false, 'one email to the player', m);
await as(A); await expectError(`update public.profiles set legal_name = 'Other' where id = $1`, [A], /locked_after_verification/, 'the name is locked');
await as(ADM2, 'aal2'); await expectError(seen, [A, 'Aniq', born(22), null], /already_checked/, 'a verified player is not marked twice');
// 13 to 17: the parent step comes first
ok((await db.query(seen, [Y, 'Yusuf Ali', born(16), null])).rows[0].r === 'parent', 'under 18: waits for the parent step');
await db.query(seen, [Y, 'Yusuf Ali', born(16), null]);
p = await pr(Y); m = await mails(Y); ok(!p.verified_at && p.id_seen_at && m.length === 1 && m[0].data.parent && m[0].data.photo, 'not verified yet, and one email even when pressed twice', m);
await as(Y); await expectError(`update public.profiles set date_of_birth = $2 where id = $1`, [Y, born(19)], /locked_after_verification/, 'the date of birth cannot be changed meanwhile');
await db.query(`select public.parent_agrees('seen-parent@example.com')`);
p = await pr(Y); ok(p.verified_at && p.verified_by === ADM2 && p.guardian_consent_at, 'the parent step verifies the player');
ok((await db.query(`select template from public.email_claim(500, 100000)`)).rows.some(r => r.template === 'id_seen'), 'the email job sends it');
await as(ADM2, 'aal2'); await db.query(`select public.admin_set_verified($1, false)`, [Y]);
p = await pr(Y); ok(!p.verified_at && !p.id_seen_at && !p.id_seen_by, 'Undo forgets that the ID was seen');
}

console.log('\nAutomatic reminders (039)');
{
await as(null);
await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations/039_automatic_reminders.sql'), 'utf8'));   // older files were run again above
const one = async (q, a = []) => (await db.query(q, a)).rows[0];
const run = async (h = 10) => { await as(null); await db.query(`select public.team_reminders($1)`, [h]); };
const count = async (k, t) => (await one(`select count(*)::int n from public.email_queue where template = $1 and ($2::text is null or data->>'team' = $2)`, [k, t ?? null])).n;
const dhaka = `(now() at time zone 'Asia/Dhaka')::date`;
await run(); await db.query(`delete from public.email_queue`); await db.query(`delete from public.auto_notices`);   // left over from the tests above
await db.query(`update public.events set status = 'done', starts_on = null, ends_on = null where status <> 'draft'`);
await db.query(`delete from public.team_payments where status = 'waiting'`);
const ev = (await one(`insert into public.events (slug, name, sport, starts_on, ends_on, venue, status, fee_bdt, payment_number, pay_by) values ('auto39', 'Auto Cup', 'volleyball', ${dhaka} + 30, ${dhaka} + 31, 'Old Gym', 'open', 3000, '01700000000', now() + interval '10 days') returning id`)).id;
const cat = (await one(`insert into public.event_categories (event_id, name, gender, min_players, max_players) values ($1, 'Boys', 'male', 2, 4) returning id`, [ev])).id;
const [C, V, W] = [await mkp('c39@example.com', 'Cap Auto', '2003-03-03', 'male'), await mkp('v39@example.com', 'Vic Auto', '2003-03-03', 'male'), await mkp('w39@example.com', 'Wai Auto', '2003-03-03', 'male')];
await as(C); const T = (await one(`select public.start_team($1, 'Auto Team') t`, [cat])).t;
const code = (await one(`select join_code c from public.my_teams() where team_id = $1`, [T])).c;
await as(V); await db.query(`select public.request_join($1)`, [code]);
await as(C); await db.query(`select public.captain_decide($1, $2, true)`, [T, V]);
await as(null); await db.query(`update public.teams set vice_id = $2 where id = $1`, [T, V]);
await as(W); await db.query(`select public.request_join($1)`, [code]);

await run(); ok(await count('team_requests') === 0, 'a new join request: no email yet');
await as(null); await db.query(`update public.team_members set requested_at = now() - interval '25 hours' where player_id = $1`, [W]);
await run(3); await run(22); ok(await count('team_requests') === 0, 'nothing is sent at night');
await run(); await run(11);
ok(await count('team_requests') === 2 && (await one(`select data->>'n' n from public.email_queue where template = 'team_requests' limit 1`)).n === '1', 'after a day: captain and vice captain get one email each');
await db.query(`update public.auto_notices set sent_at = now() - interval '4 days', key = key || 'x' where kind = 'team_requests'`);
await run(); ok(await count('team_requests') === 4, 'still waiting after 3 days: one more');
ok(!(await one(`select string_agg(data::text, '') d from public.email_queue where template = 'team_requests'`)).d.includes('Wai'), 'the waiting player is not named in the email');

await run(); ok(await count('team_not_ready') === 0, 'not paid: no email about missing players');
await db.query(`update public.teams set paid_at = now() - interval '2 days', status = 'submitted' where id = $1`, [T]);
await db.query(`update public.events set starts_on = ${dhaka} + 11, ends_on = ${dhaka} + 12, details_changed_at = null where id = $1`, [ev]);
await run(); await run(); ok(await count('team_not_ready') === 2, 'paid, not complete, 11 days before: one email each');
await db.query(`update public.events set starts_on = ${dhaka} + 7, details_changed_at = null where id = $1`, [ev]); await run(); ok(await count('team_not_ready') === 4, 'and once more 7 days before');
await db.query(`update public.events set starts_on = ${dhaka} + 5, details_changed_at = null where id = $1`, [ev]); await run(); ok(await count('team_not_ready') === 4, 'not after the lists lock');

await db.query(`update public.teams set created_at = now() - interval '3 days' where id = $1`, [T]);
await db.query(`update public.events set starts_on = ${dhaka} + 20, ends_on = ${dhaka} + 21, details_changed_at = null, details_told = null where id = $1`, [ev]);
await db.query(`update public.events set details_changed_at = null, details_told = null where id = $1`, [ev]);
await db.query(`update public.events set venue = 'New Gym' where id = $1`, [ev]);
await run(); ok(await count('team_details') === 0, 'a new venue waits an hour first');
const older = () => db.query(`update public.events set details_changed_at = now() - interval '2 hours' where id = $1`, [ev]);
await older(); await run(); await run(); ok(await count('team_details') === 2, 'then every team is told once');
await db.query(`update public.events set venue = 'Typo' where id = $1`, [ev]); await db.query(`update public.events set venue = 'New Gym' where id = $1`, [ev]);
await older(); await run(); ok(await count('team_details') === 2, 'changed and changed back: no email');
await db.query(`update public.events set fee_bdt = 3100 where id = $1`, [ev]); ok(!(await one(`select details_changed_at d from public.events where id = $1`, [ev])).d, 'other settings do not count as a change');

await db.query(`alter table public.teams disable trigger user`); await db.query(`update public.teams set status = 'confirmed' where id = $1`, [T]); await db.query(`alter table public.teams enable trigger user`);
await db.query(`update public.events set starts_on = ${dhaka} + 2, ends_on = ${dhaka} + 3, venue = null where id = $1`, [ev]); await db.query(`update public.events set details_changed_at = null where id = $1`, [ev]);
await run(); ok(await count('team_match_day') === 0, 'no venue: no match day email');
await db.query(`update public.events set venue = 'New Gym' where id = $1`, [ev]); await db.query(`update public.events set details_changed_at = null where id = $1`, [ev]);
await run(); await run(); ok(await count('team_match_day') === 2, 'match day email two days before, once');
await db.query(`update public.events set starts_on = ${dhaka} - 2, ends_on = ${dhaka} - 1 where id = $1`, [ev]); await db.query(`update public.events set details_changed_at = null where id = $1`, [ev]);
await run(); await run(); ok(await count('team_thanks') === 2, 'thank you the day after, once');

await db.query(`delete from public.email_queue where template = 'organiser_waiting'`); await db.query(`delete from public.auto_notices where kind = 'organiser_waiting'`);
await db.query(`delete from public.id_submissions`); await db.query(`update public.player_history set status = 'approved' where status = 'waiting'`); await db.query(`update public.player_awards set status = 'rejected' where status = 'waiting'`); await db.query(`update public.profiles set avatar_version = 0`);
await run(); ok(await count('organiser_waiting') === 0, 'nothing waits: no email to the organisers');
await db.query(`insert into public.id_submissions (player_id, id_type) values ($1, 'nid')`, [W]);
await run(); await run(12); await run(19);
const admins = (await one(`select count(*)::int n from public.admins`)).n;
ok(admins > 0 && await count('organiser_waiting') === admins, 'an ID waits: one email a day to each organiser');
await db.query(`insert into public.team_payments (team_id, txid, amount) values ($1, 'AUTO390001', 3000)`, [T]);
await run(19); await run(20); const w = await one(`select data from public.email_queue where template = 'organiser_waiting' order by id desc limit 1`);
ok(await count('organiser_waiting') === admins * 2 && Object.values(w.data).every(v => typeof v === 'number'), 'a payment waits: also in the evening, and only numbers', w);

await as(W); await expectError(`select public.admin_reject_id($1)`, [W], /not_admin/, 'a player cannot turn down an ID');
await as(ADM2, 'aal2'); await db.query(`select public.admin_reject_id($1)`, [W]); await db.query(`select public.admin_reject_id($1)`, [W]);
await as(null); ok(await count('id_again') === 1, 'an ID that is turned down: one email to the player');
await db.query(`update public.profiles set avatar_version = 1 where id = $1`, [W]);
await as(ADM2, 'aal2'); await db.query(`select public.admin_ask_new_photo($1)`, [W]); await db.query(`select public.admin_ask_new_photo($1)`, [W]);
await as(null); ok(await count('photo_again') === 1, 'a new photo is asked for: one email');

const got = new Set((await db.query(`select template from public.email_claim(500, 100000)`)).rows.map(r => r.template));
ok(['team_requests', 'team_not_ready', 'team_details', 'team_match_day', 'team_thanks', 'organiser_waiting', 'id_again', 'photo_again'].every(k => got.has(k)), 'the email job sends them all', [...got]);
for (const who of [C, 'anon']) { await as(who); await expectError(`select * from public.auto_notices`, [], /permission denied/, 'the list of sent reminders is closed'); await expectError(`select public.team_reminders()`, [], /permission denied/, 'and nobody can start the reminders'); }
await as(null);
const open = await one(`select bool_or(has_function_privilege(r, p.oid, 'execute')) y from pg_proc p, unnest(array['anon', 'authenticated']) r where p.pronamespace = 'public'::regnamespace and p.proname in ('notice_once', 'queue_team_note', 'team_reminders', 'event_details', 'events_details_changed')`);
ok(!open.y, 'the inside functions are closed to everybody');
}

console.log('\nPlaces go to the teams that pay (042)');
{
await as(null);
const m42 = fs.readFileSync(path.join(root, 'supabase/migrations/042_places_go_to_teams_that_pay.sql'), 'utf8');
await db.exec(m42); await db.exec(m42);   // older files were run again above
const one = async (q, a) => (await db.query(q, a)).rows[0];
const ev = (await one(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, pay_by, late_fee_per_day, payment_number) values ('six42', 'Six Cup', 'volleyball', current_date + 30, 'open', 3000, now() + interval '15 days', 100, '01700000000') returning id`)).id;
const cat = (await one(`insert into public.event_categories (event_id, name, gender, min_players, max_players, team_slots) values ($1, 'Boys', 'male', 1, 12, 2) returning id`, [ev])).id;
const cap = [], team = [];
for (const n of [0, 1, 2, 3, 4]) { cap[n] = await mkp(`six${n}@example.com`, `Captain Six ${'ABCDE'[n]}`, '2003-03-03', 'male'); await db.query(`update public.profiles set avatar_version = 1, photo_ok = true, verified_at = now() where id = $1`, [cap[n]]); }
const start = async n => { await as(cap[n]); team[n] = (await one(`select public.start_team($1, $2) t`, [cat, `Six ${n}`])).t; await as(null); };
const pay = async n => { await as(cap[n]); try { return (await one(`select public.submit_payment($1, $2) p`, [team[n], `SIX4200${n}${Math.floor(Math.random() * 900 + 100)}`])).p; } finally { await as(null); } };
const st = async n => (await one(`select status s from public.teams where id = $1`, [team[n]])).s;
const left = async () => { await as(cap[0]); const r = (await db.query(`select * from public.open_categories()`)).rows.find(r => r.category_id === cat).places_left; await as(null); return r; };
const mails = async (t, n) => (await one(`select count(*)::int c from public.email_queue where template = $1 and to_email = $2`, [t, `six${n}@example.com`])).c;
const timer = async () => { await as(null); await db.query(`select public.release_unpaid_teams()`); };
for (const n of [0, 1, 2, 3]) await start(n);
ok((await Promise.all([0, 1, 2, 3].map(st))).every(s => s === 'forming') && await left() === 2, 'four teams register for two places: nobody holds one yet');
const p3 = await pay(3); ok(await left() === 1 && await st(0) === 'forming', 'the first payment takes a place, whoever registered first');
const p2 = await pay(2);
ok(await left() === 0 && await st(0) === 'waitlist' && await st(1) === 'waitlist' && await mails('team_waitlisted', 0) === 1, 'the last place goes: teams that have not paid wait, and are told');
await as(cap[0]); await expectError(`select public.submit_payment($1, 'SIX4299999')`, [team[0]], /team_not_payable/, 'a waiting team cannot send a payment'); await as(null);
await start(4); ok(await st(4) === 'waitlist', 'a new team joins the waitlist');
await timer(); ok(await st(0) === 'waitlist' && await st(4) === 'waitlist', 'the timer changes nothing while all places are taken');
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, true)`, [p3]); await db.query(`select public.admin_decide_payment($1, false)`, [p2]); await as(null);
await timer(); ok(await st(2) === 'forming' && await st(0) === 'waitlist' && await left() === 0, 'a payment that is not found keeps its place for 24 hours');
await db.query(`update public.teams set recheck_until = now() - interval '1 minute' where id = $1`, [team[2]]); await timer();
const off = await one(`select status, place_held_until, slot_held_until from public.teams where id = $1`, [team[0]]);
ok(off.status === 'forming' && off.place_held_until > new Date(Date.now() + 23 * 36e5) && await st(2) === 'waitlist' && await st(1) === 'waitlist', 'then the oldest waiting team is offered the place for 24 hours');
const em = await one(`select data from public.email_queue where template = 'team_place_offered' and to_email = 'six0@example.com'`);
ok(Math.abs(new Date(em.data.until) - off.place_held_until) < 1000, 'the offer email says until when the place is held', em);
await db.query(`update public.teams set place_held_until = now() - interval '1 minute' where id = $1`, [team[0]]); await timer();
ok(await st(0) === 'waitlist' && await st(1) === 'forming' && await left() === 0, 'an offer that ran out goes to the next team, not to the same one again');
await pay(1); ok(await st(1) === 'submitted' && await left() === 0, 'the offered team pays and has the place');
await db.query(`update public.event_categories set team_slots = null where id = $1`, [cat]); await timer();
ok(await st(0) === 'forming' && await st(4) === 'forming', 'without a limit everybody can pay');
// a race: the category fills between opening the page and sending the payment
await db.query(`update public.teams set place_held_until = null, waitlisted_at = null where id = any($1)`, [[team[0], team[4]]]); await db.query(`update public.event_categories set team_slots = 2 where id = $1`, [cat]);
await as(cap[4]); await expectError(`select public.submit_payment($1, 'SIX4288888')`, [team[4]], /category_full/, 'the page was old and the last place is gone: the payment is not taken');
// 043: the last day to pay is 5 days before the start
const m43 = fs.readFileSync(path.join(root, 'supabase/migrations/043_last_day_to_pay_5_days_before.sql'), 'utf8');
await as(null); await db.query(`update public.events set starts_on = current_date + 30, pay_by = now() + interval '26 days 12 hours' where id = $1`, [ev]);
await db.exec(m43); await db.exec(m43);
ok((await one(`select public.event_last_pay('2027-02-20') = '2027-02-15 23:59:59+06' y`)).y && (await one(`select pay_by = public.event_last_pay(starts_on) y from public.events where id = $1`, [ev])).y, 'payments close at the end of the day 5 days before, and a later deadline moves back to it');
for (const who of [cap[0], 'anon']) { await as(who); await expectError(`select public.settle_places($1)`, [cat], /permission denied/, 'players and visitors cannot move the queue'); }
await as(null); ok((await db.query(`select template from public.email_claim(500, 100000)`)).rows.some(r => r.template === 'team_waitlisted'), 'the email job sends the waitlist letter');
}

console.log('\nEverybody ready first, then the payment (044)');
{
await as(null);
const m44 = fs.readFileSync(path.join(root, 'supabase/migrations/044_ready_first_then_pay.sql'), 'utf8');
const m45 = fs.readFileSync(path.join(root, 'supabase/migrations/045_first_bug_hunt.sql'), 'utf8');
await db.exec(m44); await db.exec(m45); await db.exec(m45);   // also puts team_pay_problem back
const one = async (q, a) => (await db.query(q, a)).rows[0];
const ev = (await one(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, pay_by, late_fee_per_day, payment_number) values ('ids44', 'ID Cup', 'volleyball', current_date + 30, 'open', 3000, now() + interval '15 days', 100, '01700000000') returning id`)).id;
const cat = (await one(`insert into public.event_categories (event_id, name, gender, min_players, max_players, team_slots) values ($1, 'Boys', 'male', 2, 12, 1) returning id`, [ev])).id;
const P = {}; for (const k of ['capA', 'matA', 'capB', 'matB', 'capC', 'newA']) P[k] = await mkp(`${k.toLowerCase()}44@example.com`, `Player ${k}`, '2003-03-03', 'male');
const sendId = async k => { await as(null); await db.query(`insert into public.id_submissions (player_id, id_type) values ($1, 'nid') on conflict do nothing`, [P[k]]); };
const check = async (k, photo = true) => { await as(null); await db.query(`delete from public.id_submissions where player_id = $1`, [P[k]]); await db.query(`update public.profiles set verified_at = now(), photo_ok = $2 where id = $1`, [P[k], photo]); };
const again = async (k, ago) => { await as(null); await db.query(`update public.profiles set verified_at = null, id_redo_at = now() - $2::interval where id = $1`, [P[k], ago]); };
const team = async (c, name) => { await as(P[c]); const t = (await one(`select public.start_team($1, $2) t`, [cat, name])).t; return [t, (await one(`select join_code c from public.my_teams() where team_id = $1`, [t])).c]; };
const ask = async (k, code) => { await as(P[k]); await db.query(`select public.request_join($1)`, [code]); };
const join = async (k, c, t, code) => { await ask(k, code); await as(P[c]); await db.query(`select public.captain_decide($1, $2, true)`, [t, P[k]]); };
const st = async t => { await as(null); return one(`select status, release_why, place_held_until > now() held from public.teams where id = $1`, [t]); };
const mail = async (t, to) => { await as(null); return (await one(`select count(*)::int c from public.email_queue where template = $1 and to_email = $2`, [t, to + '44@example.com'])).c; };
const timer = async () => { await as(null); await db.query(`select public.release_unpaid_teams()`); };
const mine = async (k, t) => { await as(P[k]); return one(`select m.price, m.slot_held_until, x.late_charge from public.my_teams() m join public.my_team_terms() x on x.team_id = m.team_id where m.team_id = $1`, [t]); };
const [TC] = await team('capC', 'Gamma'), [TA, ca] = await team('capA', 'Alpha'), [TB, cb] = await team('capB', 'Beta');
const pay = (t, tx) => [`select public.submit_payment($1, '${tx}') p`, [t]];
await as(P.capA); await expectError(...pay(TA, 'IDS4400001'), /pay_too_few/, 'a team without its minimum of players cannot pay');
await join('matA', 'capA', TA, ca); await join('matB', 'capB', TB, cb);
await as(P.capA); await expectError(...pay(TA, 'IDS4400001'), /pay_not_ready/, 'no IDs: no payment');
await sendId('capA'); await as(P.capA); ok((await db.query(`select * from public.team_ids_missing($1)`, [TA])).rows.map(r => r.player_id).join() === P.matA, 'the captain sees who has not sent an ID');
await as(P.capB); ok((await db.query(`select * from public.team_ids_missing($1)`, [TA])).rows.length === 0, 'another team does not');
await as('anon'); await expectError(`select * from public.team_ids_missing($1)`, [TA], /permission denied/, 'nor does a visitor');
 await sendId('matA'); await as(P.capA);
await expectError(...pay(TA, 'IDS4400001'), /pay_not_ready/, 'IDs sent but not checked yet: still no payment');
// the deadline passes while the organisers have not checked
const due = async i => { await as(null); await db.query(`update public.events set pay_by = now() + $2::interval where id = $1`, [ev, i]); };
await as(null); await db.query(`update public.profiles set id_sent_at = now() - interval '3 days' where id = any($1)`, [[P.capA, P.matA]]);
await due('-2 days');
let a = await mine('capA', TA), b = await mine('capB', TB);
ok(a.late_charge === 0 && a.price === 3000 && a.slot_held_until > new Date() && b.late_charge > 0, 'every ID sent in time: no late charge while they wait for us; a team that sent none pays it', [a, b]);
await due('5 hours'); await timer(); ok(await mail('team_pay_reminder', 'capa') === 0 && await mail('team_pay_reminder', 'capb') === 1, 'a team that waits for us gets no reminder to pay');
await due('-2 days'); await check('capA'); await check('matA', false); await as(P.capA);
await expectError(...pay(TA, 'IDS4400001'), /pay_not_ready/, 'a photo that is not approved: no payment yet');
await check('matA'); a = await mine('capA', TA); ok(a.late_charge === 0 && a.slot_held_until > new Date(Date.now() + 23 * 3600e3), 'after the check: 24 hours to pay without a late charge', a);
await as(P.capA); const pa = (await one(...pay(TA, 'IDS4400001'))).p; ok(!!pa, 'everybody ready: the captain can pay');
await ask('newA', ca); await sendId('newA'); await as(P.capA);
await expectError(`select public.captain_decide($1, $2, true)`, [TA, P.newA], /player_not_ready/, 'after the payment is sent, only a ready player is taken in');
ok((await st(TB)).status === 'waitlist' && (await st(TC)).status === 'waitlist', 'the place is taken, the others wait');
await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, true)`, [pa]);
await as(null); await db.query(`select public.confirm_ready_teams()`); ok((await st(TA)).status === 'confirmed', 'the payment is found: the team is confirmed at once');
await check('newA'); await as(P.capA); await db.query(`select public.captain_decide($1, $2, true)`, [TA, P.newA]);
// the lists lock
await as(null); await db.query(`update public.events set starts_on = (now() at time zone 'Asia/Dhaka')::date + 4, pay_by = now() - interval '3 days' where id = $1`, [ev]);
const mem = async () => { await as(null); return (await one(`select status s from public.team_members where team_id = $1 and player_id = $2`, [TA, P.newA])).s; };
await again('newA', '1 hour'); await timer(); ok(await mem() === 'approved', 'an ID to send again: 24 hours for that');
await again('newA', '25 hours'); await sendId('newA'); await timer(); ok(await mem() === 'approved', 'an ID that only waits for our check costs nothing');
await db.query(`delete from public.id_submissions where player_id = $1`, [P.newA]); await timer(); await timer();
ok(await mem() === 'removed' && (await st(TA)).status === 'confirmed' && await mail('team_ids_off', 'capa') === 1, 'a player without an ID comes off the list, the others play, the captain is told once');
await check('capB'); await check('matB'); await again('matA', '25 hours'); await timer();
a = await st(TA); b = await st(TB);
ok(a.status === 'withdrawn' && a.release_why === 'ids' && await mail('team_lost_ids', 'capa') === 1 && await mail('team_released', 'capa') === 0, 'too few players left: the team loses its place and is told why', a);
ok(b.status === 'forming' && b.held && (await st(TC)).status === 'waitlist', 'the place goes to the team that is ready, not to the one that waited longer', b);
ok((await mine('capB', TB)).price === 3000, 'without a late charge'); await as(P.capB); ok(!!(await one(...pay(TB, 'IDS4400002'))).p, 'and it can pay after the last day, while the place is held');
await as(null); ok((await db.query(`select template from public.email_claim(500, 100000)`)).rows.filter(r => /team_lost_ids|team_ids_off/.test(r.template)).length === 2, 'the email job sends those letters');
for (const f of ['player_id_sent', 'team_pay_problem', 'team_waits_for_us', 'team_deadline']) { await as(P.capB); await expectError(`select public.${f}($1)`, [TA], /permission denied/, `${f} is closed to players`); }
await as(null);
}

console.log('\nWhat the bug hunt found (045)');
{
await as(null);
const one = async (q, a) => (await db.query(q, a)).rows[0];
const ev = (await one(`insert into public.events (slug, name, sport, starts_on, status, fee_bdt, pay_by, late_fee_per_day, payment_number) values ('bugs45', 'Bug Cup', 'volleyball', (now() at time zone 'Asia/Dhaka')::date + 20, 'open', 3000, now() + interval '2 days', 100, '01700000000') returning id`)).id;
const cat = (await one(`insert into public.event_categories (event_id, name, gender, min_players, max_players, team_slots) values ($1, 'Boys', 'male', 2, 12, 1) returning id`, [ev])).id;
const P = {}; for (const k of ['cap', 'vice', 'mat', 'kid', 'wait', 'seen']) P[k] = await mkp(`${k}45@example.com`, `Player ${k}`, k === 'kid' || k === 'seen' ? '2011-03-03' : '2003-03-03', 'male');
const ready = async k => { await as(null); await db.query(`update public.profiles set guardian_consent_at = case when date_of_birth > '2009-06-01' then now() end where id = $1`, [P[k]]); await db.query(`update public.profiles set verified_at = now(), photo_ok = true where id = $1`, [P[k]]); };
const mails = async (t, k) => { await as(null); return (await one(`select count(*)::int c from public.email_queue where template = $1 and to_email = $2`, [t, k + '45@example.com'])).c; };
const start = async (k, name) => { await as(P[k]); const t = (await one(`select public.start_team($1, $2) t`, [cat, name])).t; return [t, (await one(`select join_code c from public.my_teams() where team_id = $1`, [t])).c]; };
const [T, code] = await start('cap', 'Bug Team');
const join = async k => { await as(P[k]); await db.query(`select public.request_join($1)`, [code]); await as(P.cap); await db.query(`select public.captain_decide($1, $2, true)`, [T, P[k]]); };
await join('vice'); await join('mat'); await join('kid');
await as(P.cap); await db.query(`select public.captain_set_vice($1, $2)`, [T, P.vice]);
const why = async k => (await one(`select problem w from public.team_roster($1) where player_id = $2`, [T, P[k]])).w;
await as(P.cap); ok(await why('kid') === 'guardian_required' && await why('mat') === 'id_not_checked', 'under 18 without a parent\'s yes: that is named first');
await as(null); await db.query(`update public.profiles set id_seen_at = now() where id = $1`, [P.kid]); await as(P.cap);
ok(!(await db.query(`select * from public.team_ids_missing($1)`, [T])).rows.some(r => r.player_id === P.kid), 'an ID an organiser saw in person is never "not sent"');
await as(null); await db.query(`update public.profiles set id_seen_at = null where id = $1`, [P.kid]);
// three days before the deadline
await db.query(`select public.team_reminders(10)`); await db.query(`select public.team_reminders(10)`);
ok(await mails('team_finish', 'cap') === 1 && await mails('team_finish', 'vice') === 1 && await mails('player_finish', 'mat') === 1 && await mails('player_finish', 'kid') === 1, 'a letter to the captain and to each player with something left to do, once');
// somebody who only asked to join
await as(P.seen); await db.query(`select public.request_join($1)`, [code]);
ok((await db.query(`select * from public.team_roster($1)`, [T])).rows.length === 0 && (await db.query(`select * from public.team_ids_missing($1)`, [T])).rows.length === 0, 'asking to join does not show the players');
await as(P.mat); { const r = (await db.query(`select * from public.team_roster($1)`, [T])).rows; ok(r.length === 4 && r.every(x => x.player_id === P.mat ? x.player_code : x.player_code === null && x.guardian_needed === null), 'team mates see names, not codes or who needs a parent', r); }
const num45 = async t => (await one(`select payment_number n from public.my_teams() where team_id = $1`, [t])).n;
await as(P.cap); ok(await num45(T) === null && (await db.query(`select payment_number n from public.open_categories()`)).rows.every(r => r.n === null), 'no bKash number before the team is ready');
await as(null); await db.query(`insert into public.id_submissions (player_id, id_type, photo_count, submitted_at) values ($1, 'nid', 1, now() - interval '3 days'), ($2, 'nid', 1, now())`, [P.seen, P.mat]);
await as(ADM2, 'aal2'); { const q = (await db.query(`select player_id from public.admin_id_queue()`)).rows.map(r => r.player_id); ok(q.indexOf(P.mat) >= 0 && q.indexOf(P.mat) < q.indexOf(P.seen), 'IDs of a team with a deadline come before older ones without'); }
await as(null); await db.query(`delete from public.id_submissions where player_id = any($1)`, [[P.seen, P.mat]]);
for (const k of ['cap', 'vice', 'mat', 'kid']) await ready(k);
await as(P.cap); ok(!!(await num45(T)), 'the captain gets it once everybody is ready'); await as(P.vice); ok(await num45(T) === null, 'nobody else does');
await as('anon'); await expectError(`select payment_number from public.events`, [], /permission denied/, 'a visitor cannot read it either');
const [W] = await start('wait', 'Waiting Team');
await as(P.cap); const pay = (await one(`select public.submit_payment($1, 'BUG4500001') p`, [T])).p;
await as(P.seen); ok((await db.query(`select * from public.team_payments`)).rows.length === 0, 'nor the payment'); await as(P.vice); ok((await db.query(`select * from public.team_payments`)).rows.length === 1, 'the team does see it'); await as(P.cap);
await db.query(`select public.captain_remove($1, $2)`, [T, P.mat]); await as(P.kid); await db.query(`select public.leave_team($1)`, [T]);
await as(P.cap); await expectError(`select public.captain_remove($1, $2)`, [T, P.vice], /squad_at_minimum/, 'after a payment is sent the squad never drops below its minimum');
await as(P.vice); await expectError(`select public.leave_team($1)`, [T], /team_needs_you/, 'nor by leaving');
await asLogin(P.vice, 1); await expectError(`select public.request_account_deletion('DELETE')`, [], /on_team_after_deadline/, 'nor by deleting an account');
await as(P.mat); await db.query(`select public.request_join($1)`, [code]); await as(P.cap); await db.query(`select public.captain_decide($1, $2, true)`, [T, P.mat]);
await as(null); await db.query(`update public.events set starts_on = (now() at time zone 'Asia/Dhaka')::date + 5, pay_by = now() - interval '9 days' where id = $1`, [ev]);
await as(P.cap); await expectError(`select public.captain_remove($1, $2)`, [T, P.mat], /team_locked/, 'its list locks 5 days before, also while the payment waits for a check');
// the lists are locked
const timer = async () => { await as(null); await db.query(`select public.release_unpaid_teams()`); };
await as(null); await db.query(`update public.events set starts_on = starts_on - 1 where id = $1`, [ev]);
const gone = async (k, ago) => { await as(null); await db.query(`update public.profiles set verified_at = null, photo_ok = false, id_redo_at = now() - $2::interval where id = $1`, [P[k], ago]); };
await gone('cap', '25 hours'); await gone('mat', '25 hours'); await timer(); const st = async t => { await as(null); return one(`select status, release_why, captain_id, vice_id from public.teams where id = $1`, [t]); };
ok((await st(T)).status === 'submitted', 'a payment that waits for our check is decided first');
await ready('mat'); await as(ADM2, 'aal2'); await db.query(`select public.admin_decide_payment($1, true)`, [pay]); await timer();
let t = await st(T); ok(t.status !== 'withdrawn' && t.captain_id === P.vice && t.vice_id === null && await mails('team_new_captain', 'vice') === 1 && await mails('team_ids_off', 'cap') === 1, 'the captain has no ID: the vice captain leads the team, both are told', t);
await as(null); await db.query(`select public.confirm_ready_teams()`); ok((await st(T)).status === 'confirmed', 'and the team plays');
await as(P.vice); ok((await one(`select is_captain c from public.my_teams() where team_id = $1`, [T])).c === true, 'the new captain sees the team as captain');
await gone('mat', '1 hour'); await timer(); ok((await st(T)).status === 'confirmed', 'while somebody still has time to send an ID again, nothing is decided');
await gone('mat', '25 hours'); await timer(); t = await st(T); ok(t.status === 'withdrawn' && t.release_why === 'ids', 'after that, too few players: the place is gone');
await as(P.vice); await expectError(`select public.admin_restore_team($1)`, [T], /not_admin/, 'only an organiser gives a place back');
await as(ADM2, 'aal2'); await db.query(`select public.admin_restore_team($1)`, [T]); await timer(); ok((await st(T)).status === 'submitted' && (await one(`select count(*)::int c from public.team_members where team_id = $1 and status = 'approved'`, [T])).c === 2, 'after a mistake the organiser gives the place back, with 24 hours for the ID');
await ready('mat'); await as(null); await db.query(`select public.confirm_ready_teams()`); ok((await st(T)).status === 'confirmed', 'and the team is in again');
await as(null); await db.query(`update public.events set starts_on = starts_on - 1 where id = $1`, [ev]); await timer(); ok((await st(W)).status === 'waitlist', 'the waitlist stays while a place can still open');
await as(null); await db.query(`update public.events set starts_on = starts_on - 1 where id = $1`, [ev]); await timer(); t = await st(W); ok(t.status === 'withdrawn' && t.release_why === 'full' && await mails('team_no_place', 'wait') === 1 && await mails('team_released', 'wait') === 0, 'after the last offers, waiting teams are told that no place opened', t);
await as(P.wait); for (const f of ['player_off_list($1, $1)', 'player_id_sent($1)']) await expectError(`select public.${f}`, [P.cap], /permission denied/, `${f.split('(')[0]} is closed to players`);
await as(null);
}

// ===== 046: matches and courtside scoring =====
{ console.log('\nMatches and scoring (046)');
await as(null);
const U = {}; for (const k of ['capA', 'viceA', 'capB', 'plA', 'help', 'none', 'org2']) U[k] = await mk(`s-${k.toLowerCase()}@example.com`);
await db.query(`insert into public.admins values ('s-org2@example.com') on conflict do nothing`);
const one = async (q, a = []) => (await db.query(q, a)).rows[0];
const ev = (await one(`insert into public.events (slug, name, sport, status, starts_on, ends_on) values ('score-cup', 'Score cup', 'volleyball', 'draft', current_date + 10, current_date + 11) returning id`)).id;
const cat = (await one(`insert into public.event_categories (event_id, name, special_role, max_special) values ($1, 'Boys', 'libero', 2) returning id`, [ev])).id;
const team = async (name, cap, vice, code) => (await one(`insert into public.teams (category_id, event_id, name, captain_id, vice_id, join_code, status, paid_at) values ($1, $2, $3, $4, $5, $6, 'confirmed', now()) returning id`, [cat, ev, name, cap, vice, code])).id;
const TA = await team('Score Ants', U.capA, U.viceA, 'T-SCREAA'), TB = await team('Score Bees', U.capB, null, 'T-SCREBB');
const extra = []; for (let i = 0; i < 14; i++) extra.push(await mk(`s-x${i}@example.com`));
await db.query(`update public.profiles set legal_name = 'Player ' || left(email, 6) where email like 's-%'`);
const put = (t, u, n, l = false) => db.query(`insert into public.team_members (team_id, player_id, event_id, status, jersey_number, special) values ($1, $2, $3, 'approved', $4, $5)`, [t, u, ev, n, l]);
await put(TA, U.capA, 1); await put(TA, U.viceA, 2); await put(TA, U.plA, null); for (let i = 0; i < 6; i++) await put(TA, extra[i], 3 + i, i === 5);
await put(TB, U.capB, 1); for (let i = 6; i < 13; i++) await put(TB, extra[i], 4 + i, i === 12);
const org = () => as(U.org2, 'aal2'), rules = { best: 3, goal: 25, last: 15, cap: 0 };
const call = async (f, ...a) => (await one(`select public.${f}(${a.map((_, i) => '$' + (i + 1)).join(',')}) x`, a.map(x => x !== null && typeof x === 'object' ? JSON.stringify(x) : x))).x;
let at = Date.now(), id = 0; const note = (k, x) => ({ id: 'n-' + id++, k, n: 1, r: 0, at: at++, ...x });
const sync = (M, phone, since, notes = [], res = null, role = 'all', rev = 0) => call('score_sync', M, phone, since, rev, JSON.stringify(notes), 'Tester', role, res);
await as(U.capA); await expectError(`select public.score_save('{"practice": true, "best": 3, "goal": 25, "last": 15, "cap": 0}')`, [], /not_admin/, 'a captain cannot make a match');
await as(U.org2); await expectError(`select public.score_save('{"practice": true, "best": 3, "goal": 25, "last": 15, "cap": 0}')`, [], /not_admin/, 'nor an organiser without the two-step code');
await org(); await expectError(`select public.score_save($1)`, [JSON.stringify({ team_a: TA, team_b: TA, ...rules })], /match_teams/, 'a team cannot play itself');
const M = await call('score_save', { team_a: TA, team_b: TB, label: 'Group A', court: 'Court 1', at: new Date(Date.now() + 864e6).toISOString(), ...rules });
let L = (await call('score_list')).matches; let c = L.find(x => x.id === M);
ok(c.teams[0].count === 8 && c.teams[0].lib === 1 && c.teams[0].nonum.length === 1 && c.teams[1].count === 8, 'team lists come from the website, a player without a number is named', c.teams);
await as(U.plA); ok((await call('score_list')).matches.length === 0, 'a player who is not the captain sees no match'); await expectError(`select public.score_sync($1, 'phonex')`, [M], /not_allowed/, 'and cannot open one by its address');
await as('anon'); await expectError(`select public.score_list()`, [], /permission denied/, 'visitors get nothing'); await expectError(`select * from public.matches`, [], /permission denied/, 'not from the tables either');
await as(U.capA); for (const t of ['matches', 'match_players', 'match_notes', 'match_phones', 'match_helpers', 'match_codes']) ok((await db.query(`select * from public.${t}`)).rows.length === 0, `a captain reads nothing straight from ${t}`);
await expectError(`insert into public.match_notes (match_id, id, phone, k, n, body) values ($1, 'hack', 'x', 'P', 1, '{}')`, [M], /permission denied/, 'and writes nothing straight into the history');
let r = await sync(M, 'phonea', 0);
ok(r.lvl === 'cap0' && r.match.teams[0].p.length === 8 && r.match.teams[1].hidden === true && r.phones.length === 0, 'a captain sees the own list, not the other team', r.match.teams[1]);
const SA = [1, 2, 3, 4, 5, 6], SB = [1, 10, 11, 12, 13, 14];
r = await sync(M, 'phonea', 0, [note('P', { s: 0 }), note('Q', { s: 1, six: SB }), note('Q', { s: 0, six: [1, 2, 3, 4, 5, 8] }), note('Q', { s: 0, six: [1, 1, 3, 4, 5, 6] }), note('Q', { s: 0, six: [1, 2, 3, 4, 5, 77] }), note('L', { s: 0, six: SA })]);
ok(r.no.length === 6 && r.notes.length === 0, 'a captain cannot give points, set the other line-up, use the libero, a number twice or a stranger, or lock', r.no);
r = await sync(M, 'phonea', 0, [note('Q', { s: 0, six: SA })]); ok(r.no.length === 0 && r.notes.length === 1, 'the own line-up goes in');
await as(U.viceA); r = await sync(M, 'phonev', 0); ok(r.lvl === 'cap0' && r.notes.length === 1, 'the vice captain sees it too');
await as(U.capB); r = await sync(M, 'phoneb', 0); ok(r.lvl === 'cap1' && r.notes.length === 0, 'the other captain does not'); ok((await call('score_list')).matches[0].teams[0].q === undefined, 'nor that it is in');
await sync(M, 'phoneb', 0, [note('Q', { s: 1, w: 'org' })]);
await org(); const code = await call('score_code', ev, true); ok(/^S-/.test(code.code), 'the organiser makes a code for helpers');
await as(U.none); await expectError(`select public.score_join('S-WRNGCODE')`, [], /score_code_invalid/, 'a wrong code is refused');
await as(U.help); ok((await call('score_join', code.code.toLowerCase())) === 'Score cup' && (await call('score_list')).matches.length === 1, 'a helper joins with the code and sees the match');
await expectError(`select public.score_code($1)`, [ev], /not_admin/, 'a helper cannot read or make codes');
r = await sync(M, 'phoneh', 0); ok(r.lvl === 'help' && r.notes.length === 2 && r.match.teams[1].p.length === 8 && r.match.teams[1].p.every(x => x.id === null), 'a helper sees both teams, no account ids');
const la = note('L', { s: 0, six: SA }); await sync(M, 'phoneh', 0, [la]);
await as(U.capB); r = await sync(M, 'phoneb', 0); ok(!JSON.stringify(r.notes).includes('"six"') && r.match.teams[0].hidden, 'one locked line-up stays hidden from the other captain'); const before = r;
await as(U.help); await sync(M, 'phoneh', 0, [note('L', { s: 1, six: SB }), note('V', { s: 0 })]);
await as(U.capB); r = await sync(M, 'phoneb', before.seq, [], null, 'all', before.rev); ok(r.notes.some(x => x.id === la.id) && r.match.teams[0].p.length === 8, 'both locked: now the captain sees it');
await as(U.help); await sync(M, 'phoneh', 0, [note('Q', { s: 0, n: 2, six: SA }), note('L', { s: 0, n: 2, six: SA })]);
await as(U.capB); r = await sync(M, 'phoneb', 0); ok(!r.notes.some(x => x.n === 2), 'the line-up of the next set is hidden again');
await as(U.help); const p1 = note('P', { s: 0 }); r = await sync(M, 'phoneh', 0, [p1], '1–0'); const n1 = r.notes.length; r = await sync(M, 'phoneh', 0, [p1]); ok(r.notes.length === n1, 'a note sent twice counts once');
ok((await sync(M, 'phoneh', r.seq)).notes.length === 0, 'only news is sent');
await as(null); await expectError(`update public.match_notes set body = '{}' where match_id = $1`, [M], /history_is_kept/, 'nobody can rewrite the history'); await expectError(`delete from public.match_notes where match_id = $1`, [M], /history_is_kept/, 'or erase it');
await db.query(`update public.team_members set jersey_number = 99 where team_id = $1 and player_id = $2`, [TA, U.capA]);
await as(U.help); r = await sync(M, 'phoneh', 0); ok(!r.match.teams[0].p.some(x => x.n === 99), 'a number changed on the website later does not touch a started match');
await org(); await expectError(`select public.score_save($1)`, [JSON.stringify({ id: M, team_a: TA, team_b: TB, ...rules, goal: 15 })], /match_started/, 'the rules of a started match are not changed from outside');
r = await sync(M, 'phoneo', 0); const list = r.match.teams[0].p.map(x => ({ n: x.n, l: x.l, id: x.id, name: x.name }));
await expectError(`select public.score_roster($1, 0, $2)`, [M, JSON.stringify(list.slice(1))], /match_started/, 'a player cannot be taken off a started match');
await call('score_roster', M, 0, JSON.stringify([...list, { n: 40, name: 'Late guest', l: false }])); r = await sync(M, 'phoneo', 0); ok(r.match.teams[0].p.length === 9 && r.match.teams[0].p.at(-1).name === 'Late guest', 'but one can be added');
await call('score_helper_remove', ev, U.help); await as(U.help); await expectError(`select public.score_sync($1, 'phoneh')`, [M], /not_allowed/, 'a removed helper is out at once');
await as(null); await db.query(`delete from auth.users where id = $1`, [U.help]); ok((await one(`select count(*)::int n, count(user_id)::int u from public.match_notes where match_id = $1 and phone = 'phoneh'`, [M])).n > 4, 'deleting the helper\'s account keeps the history');
await org(); await call('score_remove', M); ok((await call('score_list')).matches.length === 0, 'a removed match is gone from the page'); await as(null); ok((await one(`select count(*)::int n from public.match_notes where match_id = $1`, [M])).n > 5, 'its history stays in the database');
await org(); const PR = await call('score_save', { practice: true, ...rules }); r = await sync(PR, 'phoneo', 0); ok(r.match.practice && r.match.teams[1].p.length === 12 && r.match.teams[0].name === 'Practice A', 'a practice match comes with made-up teams');
await call('score_remove', PR); await as(null); ok(!(await one(`select 1 from public.matches where id = $1`, [PR])), 'and is deleted for good');
await as(U.capA); for (const f of [`match_card(null, 'org', true)`, `match_fill('${M}')`, `match_both_locked('${M}', 1)`]) await expectError(`select public.${f}`, [], /permission denied/, `${f.split('(')[0]} is closed`);
await as(null); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
