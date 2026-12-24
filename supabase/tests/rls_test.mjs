// Security tests for the Supabase setup, run against an in-memory Postgres
// with Supabase's auth pieces simulated. Usage (from a folder with
// @electric-sql/pglite installed):  node rls_test.mjs <repo-root>
import { PGlite } from '@electric-sql/pglite';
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
// Only the parent's page (032): each needs the secret from the player's link.
const parentFns = open.filter(f => /^(public\.)?guardian_(link_info|sign|decline)\(/.test(f));
ok(parentFns.length === 3, 'visitors can run the three functions of the parent page');
parentFns.forEach(f => open.splice(open.indexOf(f), 1));
ok(open.length === 0, 'visitors who are not logged in can run no other database function' + (open.length ? ' — open: ' + open.join(', ') : ''));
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
await expectError(`select public.send_id_for_check('birth_certificate', '12345', 1)`, [], /brn_17_digits/, 'a birth registration number must have 17 digits');
await expectError(`select public.send_id_for_check('nid', '12345678', 1)`, [], /nid_digits/, 'a national ID number must have 10, 13 or 17 digits');
await db.query(`select public.send_id_for_check('nid', '1990 1234 567 89', 1)`);
ok((await db.query(`select id_number from public.id_submissions`)).rows[0].id_number === '1990123456789', 'a player sends their ID number (spaces removed)');
await db.query(`insert into storage.objects (bucket_id, name) values ('id-docs', $1)`, [LV + '/id-1.webp']);
ok(true, 'a player uploads their own ID photo');
await expectError(`insert into storage.objects (bucket_id, name) values ('id-docs', $1)`, [B + '/id-1.webp'], /row-level security/, 'a player cannot put an ID photo in someone else\'s folder');
await as(P1);
ok((await db.query(`select * from public.id_submissions`)).rows.length === 0, 'players cannot see other players\' ID numbers');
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
ok(lvp.verified_at && lvp.id_type === 'nid' && lvp.id_last4 === '6789' && lvp.id_hash && lvp.photo_ok, 'ID check keeps only the type, last 4 digits and a fingerprint');
ok((await db.query(`select * from public.id_submissions where player_id = $1`, [LV])).rows.length === 0, 'the ID number is deleted after the check');
ok(!/1990/.test(lvp.id_hash), 'the fingerprint does not contain the number');
// same ID on a second account
await as(null); const DUP = await mk('dup@example.com');
await db.query(`update public.profiles set legal_name='Lina Two', date_of_birth='2004-04-04', gender='female', avatar_version=1 where id=$1`, [DUP]);
await as(DUP); await db.query(`select public.send_id_for_check('nid', '1990-1234-56789', 1)`);
await as(ADM2, 'aal2');
await expectError(`select public.admin_check_id($1, 'Lina Two', '2004-04-04', 'female')`, [DUP], /id_already_used/, 'the same ID cannot be checked on a second account');
await db.query(`select public.admin_reject_id($1)`, [DUP]);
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
ok(oc && oc.price === 3500 && oc.payment_number === '01700000000' && oc.places_left === 1, 'logged-in players see open categories with today\'s price, the bKash number and places left');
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
// second team when the one place is taken goes on the waitlist
await as(null);
const W26 = await mkp('wait26@example.com', 'Wasi Wait', '2002-02-02', 'male');
await as(W26);
const TW = (await db.query(`select public.start_team($1, 'Late Owls') t`, [CPAY])).rows[0].t;
ok((await db.query(`select status from public.my_teams()`)).rows[0].status === 'waitlist', 'when the category is full a new team goes on the waitlist');
await expectError(`select public.submit_payment($1, 'ABC12345XY')`, [TW], /team_not_payable/, 'a waitlist team cannot pay before it is offered a place');
// payment
await as(W26);
await expectError(`select public.submit_payment($1, 'ABC12345XY')`, [T26], /not_captain/, 'only the captain enters the payment');
await as(CAPT);
await expectError(`select public.submit_payment($1, 'bad id!')`, [T26], /txid_invalid/, 'a transaction ID must look like a bKash one');
const PAY1 = (await db.query(`select public.submit_payment($1, ' 9ab3kd82lq ', '1234') p`, [T26])).rows[0].p;
const pr = (await db.query(`select txid, amount, status from public.team_payments where id = $1`, [PAY1])).rows[0];
ok(pr.txid === '9AB3KD82LQ' && pr.amount === 3500 && pr.status === 'waiting', 'the payment waits with the right amount and a tidy transaction ID');
await expectError(`select public.submit_payment($1, 'ZZZ12345XY')`, [T26], /payment_waiting/, 'one payment at a time');
await as(P1);
ok((await db.query(`select * from public.team_payments`)).rows.length === 0, 'other players cannot see a team\'s payment');
await as(ADM2, 'aal2');
ok((await db.query(`select * from public.admin_payment_queue()`)).rows.some(r => r.payment_id === PAY1), 'organisers see the waiting payment');
ok((await db.query(`select public.admin_decide_payment($1, true) s`, [PAY1])).rows[0].s === 'confirmed', 'payment received and every player ready: the team is confirmed');
// the same transaction ID cannot be used again
await as(null); await db.query(`update public.teams set status = 'forming', slot_held_until = now() + interval '1 day' where id = $1`, [TW]);
await as(W26);
await expectError(`select public.submit_payment($1, '9AB3KD82LQ')`, [TW], /txid_used/, 'a transaction ID can only be used once');
// unpaid slot released, waitlist moves up
await as(null);
const W2 = await mkp('wait27@example.com', 'Nabil Next', '2001-01-01', 'male');
await db.query(`update public.event_categories set team_slots = 2 where id = $1`, [CPAY]);
await as(W2); const TN = (await db.query(`select public.start_team($1, 'Next Up') t`, [CPAY])).rows[0].t;
ok((await db.query(`select status from public.teams where id = $1`, [TN])).rows[0].status === 'waitlist', 'with 2 places taken the next team waits');
await as(null);
await db.query(`update public.teams set slot_held_until = now() - interval '1 minute' where id = $1`, [TW]);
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

{
console.log('\nParent consent (032)');
await as(null);
for (const f of ['031_team_list_shows_real_state.sql', '032_parent_consent.sql']) await db.exec(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));   // the tests above re-ran older files
const day = y => new Date(Date.now() - y * 365.25 * 864e5).toISOString().slice(0, 10);
const KID32 = await mk('teen32@example.com'), YOUNG32 = await mk('u13-32@example.com'), GROWN32 = await mk('adult32@example.com');
await db.query(`update public.profiles set legal_name='Md. Sami Rahman', date_of_birth=$2, gender='male', phone='+8801711222333' where id=$1`, [KID32, day(15)]);
await db.query(`update public.profiles set legal_name='Tuli Akter', date_of_birth=$2, gender='female' where id=$1`, [YOUNG32, day(11)]);
await db.query(`update public.profiles set legal_name='Grown Up', date_of_birth=$2, gender='female' where id=$1`, [GROWN32, day(25)]);
const status = async who => { await as(who); return (await db.query(`select public.my_guardian_status() s`)).rows[0].s; };
const link = async who => { await as(who); return (await db.query(`select public.make_guardian_link() s`)).rows[0].s.token; };
const info = async tk => (await db.query(`select public.guardian_link_info($1) i`, [tk])).rows[0].i;
const ALL = ['account', 'taking_part', 'health', 'emergency', 'coverage', 'contact', 'authority'];
const sign = async (tk, year, o = {}) => (await db.query(`select public.guardian_sign($1,$2,$3,$4,$5,$6,$7,$8,$9,'test phone') r`,
  [tk, year, o.name ?? 'Rahima Begum', o.rel ?? 'mother', o.phone ?? '+8801999888777', o.boxes ?? ALL, o.media ?? false, o.version ?? '1.1', o.lang ?? 'bn'])).rows[0].r;
const tYear = +day(15).slice(0, 4), uYear = +day(11).slice(0, 4);

for (const lang of ['en', 'bn']) {
  const rows = (await db.query(`select sha256, url from public.legal_documents where key='guardian' and version='1.1' and lang=$1`, [lang])).rows;
  const { createHash } = await import('node:crypto');
  ok(rows.length === 1 && createHash('sha256').update(fs.readFileSync(path.join(root, rows[0].url))).digest('hex') === rows[0].sha256, `the ${lang} consent text matches its fingerprint`);
}
ok((await status(KID32)).state === 'none', 'a new under-18 player has no link yet');
await expectError(`update public.profiles set guardian_consent_at = now() where id = $1`, [KID32], /permission denied/, 'a player cannot give the consent themselves');
await expectError(`select * from public.guardian_links`, [], /permission denied/, 'players cannot read the links table');
ok((await db.query(`select public.may_send_id() m`)).rows[0].m === false, 'without consent an under-18 player cannot send an ID');
await as(GROWN32);
await expectError(`select public.make_guardian_link()`, [], /guardian_not_needed/, 'an adult gets no link');
const t1 = await link(KID32), t2 = await link(KID32);
ok(/^[0-9a-f]{32}$/.test(t2) && t1 !== t2, 'a new link replaces the old one');
ok((await status(KID32)).token === t2, 'the player can see the link again');
ok((await status(GROWN32)).token === undefined, 'nobody else gets the link');

await as('anon');
await expectError(`select public.make_guardian_link()`, [], /permission denied/, 'logged out: cannot make a link');
await expectError(`select * from public.guardian_consents`, [], /permission denied/, 'logged out: cannot read consents');
await expectError(`select public.guardian_first_name('A B')`, [], /permission denied/, 'logged out: helper functions stay closed');
ok((await info(t1)).state === 'closed' && (await info('x')).state === 'closed' && (await info(null)).state === 'closed', 'an old, wrong or empty link shows nothing');
const seen = await info(t2);
ok(seen.name === 'Sami' && Object.keys(seen).sort().join() === 'name,state', 'the parent sees the first name and nothing else');
ok(await sign(t2, tYear + 1) === 'wrong_year', 'a wrong year of birth is refused');
ok(await sign(t2, tYear, { boxes: ALL.slice(1) }) === 'boxes_missing', 'every required box is needed');
ok(await sign(t2, tYear, { phone: '01711-222333' }) === 'own_phone', "the player's own phone number is refused");
ok(await sign(t2, tYear, { phone: 'abc' }) === 'bad_phone' && await sign(t2, tYear, { name: ' ' }) === 'bad_name' && await sign(t2, tYear, { rel: 'friend' }) === 'bad_relationship', 'phone, name and relationship are checked');
ok(await sign(t2, tYear, { version: '9.9' }) === 'bad_document', 'an unknown document version is refused');
ok(await sign(t2, tYear) === 'ok', 'the parent signs');
ok(await sign(t2, tYear) === 'closed' && (await info(t2)).state === 'closed', 'the link works once');

const st = await status(KID32);
ok(st.state === 'signed' && st.guardian_name === 'Rahima Begum', 'the player sees that the parent agreed');
ok((await db.query(`select public.may_send_id() m`)).rows[0].m === true, 'now the player can send an ID');
ok((await db.query(`select * from public.guardian_consents`)).rows.length === 0, 'a player cannot read the consent records');
await expectError(`update public.profiles set media_feature = true where id = $1`, [KID32], /media_parent_only/, "under 18: the player cannot switch on what the parent did not allow");
await expectError(`select public.admin_withdraw_guardian($1)`, [KID32], /not_admin/, 'a player cannot use the organiser functions');
await expectError(`select public.admin_guardian_called(1)`, [], /not_admin/, 'nor mark a phone call');

const tl = await link(YOUNG32);
await as('anon');
for (let i = 0; i < 4; i++) await sign(tl, 1990);
ok(await sign(tl, 1990) === 'closed' && await sign(tl, uYear) === 'closed', 'after 5 wrong years the link is closed');
ok((await status(YOUNG32)).state === 'locked', 'and the player is told');
const td = await link(YOUNG32);
await as('anon');
ok((await db.query(`select public.guardian_decline($1, true) r`, [td])).rows[0].r === 'ok', '"this is not my child" closes the link');
ok(await sign(td, uYear) === 'closed' && (await status(YOUNG32)).state === 'not_mine', 'a refused link cannot be signed, and the player is told');
const te = await link(YOUNG32);
await as(null); await db.query(`update public.guardian_links set expires_at = now() - interval '1 minute' where player_id = $1`, [YOUNG32]);
await as('anon');
ok(await sign(te, uYear) === 'closed' && (await status(YOUNG32)).state === 'expired', 'after 7 days the link stops');
const tu = await link(YOUNG32);
await as('anon');
ok(await sign(tu, uYear, { media: true, lang: 'en' }) === 'ok', 'under 13: a parent signs, with the optional box');
await as(YOUNG32);
await db.query(`update public.profiles set phone = '+8801711444555', school = 'Primary School', height_cm = 140 where id = $1`, [YOUNG32]);
ok((await db.query(`select media_feature m from public.profiles where id = $1`, [YOUNG32])).rows[0].m === true, 'under 13: details open up, and the media choice is the parent\'s');

await as(ADM2, 'aal2');
const gc = (await db.query(`select * from public.guardian_consents where player_id = any($1) order by id`, [[KID32, YOUNG32]])).rows;
ok(gc.length === 2 && gc[0].doc_lang === 'bn' && gc[0].doc_sha256.length === 64 && gc[0].boxes.length === 7 && gc[1].boxes.length === 8, 'organisers see who signed, which boxes and which text');
await db.query(`select public.admin_guardian_called($1)`, [gc[0].id]);
ok((await db.query(`select called_at from public.guardian_consents where id = $1`, [gc[0].id])).rows[0].called_at, 'organisers can note the phone call');
await db.query(`select public.admin_withdraw_guardian($1)`, [KID32]);
await db.query(`select public.admin_withdraw_guardian($1)`, [YOUNG32]);
const wd = (await db.query(`select guardian_consent_at g, phone, school, media_feature m from public.profiles where id = any($1) order by date_of_birth`, [[KID32, YOUNG32]])).rows;
ok(wd.every(x => x.g === null && !x.m) && wd[0].phone && !wd[1].phone && !wd[1].school, 'withdrawn: not cleared any more; under 13 the details go too');
ok((await status(KID32)).state === 'withdrawn', 'the player is told');
ok((await db.query(`select public.may_send_id() m`)).rows[0].m === false, 'and cannot send an ID');
// the team check
await as(null);
const EV32 = (await db.query(`insert into public.events (slug, name, sport, starts_on, ends_on, status) values ('consent-test', 'Consent test', 'volleyball', current_date + 30, current_date + 31, 'draft') returning id`)).rows[0].id;
const CAT32 = (await db.query(`insert into public.event_categories (event_id, name, gender) values ($1, 'U19', 'any') returning id`, [EV32])).rows[0].id;
const why32 = async p => (await db.query(`select public.final_list_problem($1, $2) w`, [p, CAT32])).rows[0].w;
ok(await why32(KID32) === 'guardian_required' && await why32(GROWN32) === 'id_not_checked', 'the team list names the missing consent, only for under-18s');
await db.query(`update public.profiles set verified_at = now(), photo_ok = true where id = $1`, [KID32]);
ok(await why32(KID32) === 'guardian_required', 'a checked ID does not replace the consent');
await db.query(`delete from auth.users where id = $1`, [KID32]);
ok((await db.query(`select player_id, player_name from public.guardian_consents where id = $1`, [gc[0].id])).rows[0].player_id === null, 'the signed record stays when the account is deleted');

}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
