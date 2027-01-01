// Nightly backup (047) and supabase/restore/restore.sql: a full round trip between two in-memory databases.
// Usage (from a folder with @electric-sql/pglite installed):  node backup_test.mjs <repo-root>
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.argv[2] || '.', read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + name); };
// the same pretend Supabase as rls_test.mjs, plus Vault and the columns a restore touches
const fake = read('supabase/tests/rls_test.mjs').match(/await db\.exec\(`\n(  create role anon[\s\S]*?)`\);/)[1];
async function fresh() {
  const notices = [], db = new PGlite({ extensions: { pgcrypto }, onnotice: (n) => notices.push(n.message) });
  await db.exec(fake + `
    alter table auth.users add column encrypted_password text, add column confirmation_token text, add column recovery_token text;
    create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
      provider text, identity_data jsonb, email text generated always as (lower(identity_data ->> 'email')) stored);
    create schema extensions; create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
    create function vault.create_secret(s text, n text) returns void language sql as 'insert into vault.decrypted_secrets values (n, s)';`);
  for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) await db.exec(read('supabase/migrations/' + f));
  db.notices = notices; return db;
}
const one = async (db, sql, p) => Object.values((await db.query(sql, p)).rows[0])[0];
const refused = async (db, sql, re) => { try { await db.query(sql); return false; } catch (e) { return re.test(e.message); } };

const a = await fresh();
const last = (await a.exec(read('supabase/migrations/047_nightly_backup.sql'))).at(-1).rows[0];
const pw = Object.values(last)[0];
ok(/^([a-km-np-z2-9]{6}-){3}[a-km-np-z2-9]{6}$/.test(pw) && await one(a, 'select count(*)::int from vault.decrypted_secrets') === 1, 'one password, shown, and the same when run again');

// life: players, a tournament, a team, a payment, a match with notes, names in Bangla
const mk = (m) => one(a, `insert into auth.users (email, email_confirmed_at, encrypted_password) values ($1, now(), 'HASH-SECRET') returning id`, [m]);
const cap = await mk('cap@example.com'), two = await mk('two@example.com');
await a.query(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'email', '{"email": "Cap@example.com"}')`, [cap]);
await a.query(`update public.profiles set legal_name = 'রিনা আক্তার', date_of_birth = '2000-05-01' where id = $1`, [cap]);
const ev = await one(a, `insert into public.events (slug, name, sport, starts_on) values ('test-cup', 'Test Cup', 'volleyball', current_date + 40) returning id`);
const m = await one(a, `insert into public.matches (practice, event_id, name_a, name_b) values (true, $1, 'One', 'Two') returning id`, [ev]);
for (const i of [1, 2, 3]) await a.query(`insert into public.match_notes (match_id, id, phone, user_id, k, n, s, body) values ($1, $2, 'abcd', $3, 'P', 1, 0, '{"at": 1}')`, [m, 'note-' + i, cap]);
await a.query(`insert into public.player_stories (name, tournament, message) values ('R', 'Test Cup', $1)`, [`Quotes ' and \ and "double", a new
line and ৫ points`]);

const file = await one(a, 'select public.backup_locked()');
ok(/^-----BEGIN PGP MESSAGE-----/.test(file) && !/cap@example|HASH/.test(file), 'the copy is locked');
for (const who of ['anon', 'authenticated']) {
  await a.exec(`set role ${who}`);
  ok(await refused(a, 'select public.backup_locked()', /permission denied/) && await refused(a, 'select public.backup_age()', /permission denied/)
    && await refused(a, 'select * from public.backup_state', /permission denied/), `${who}: nothing of it can be reached`);
  await a.exec('reset role');
}
await a.exec('set role service_role');
ok(/PGP/.test(await one(a, 'select public.backup_locked()')), 'the nightly job may fetch the locked copy');
await a.exec('select public.backup_done(5)');
ok(await one(a, 'select public.backup_age()') === 0, 'and say that it arrived');
await a.exec('reset role');

// any OpenPGP program opens it
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-')); fs.writeFileSync(path.join(dir, 'f.asc'), file);
const gpg = (p) => execFileSync('gpg', ['--homedir', dir, '--batch', '--pinentry-mode', 'loopback', '--passphrase', p, '--decrypt', path.join(dir, 'f.asc')], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 }).toString();
const open = JSON.parse(gpg(pw));
ok(open.tables.profiles.some((p) => p.legal_name === 'রিনা আক্তার') && open.users.length === 2, 'gpg opens it with the password, Bangla intact');
ok(!JSON.stringify(open).includes('HASH-SECRET') && !('email_queue' in open.tables), 'no player passwords and no emails in it');
let no = false; try { gpg('wrong'); } catch { no = true; } ok(no, 'a wrong password opens nothing');

const names = Object.keys(open.tables), sql = read('supabase/restore/restore.sql').replace('PASTE THE WHOLE TEXT OF THE BACKUP FILE HERE', () => file).replace('PUT THE BACKUP PASSWORD HERE', pw);
const state = async (db) => { const o = {}; for (const t of [...names.map((n) => 'public.' + n), 'auth.identities'])
  o[t] = await one(db, `select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]')::text from ${t} x`); return o; };
const before = await state(a);

// 1. rows deleted by accident
await a.exec(`set session_replication_role = replica; delete from public.match_notes; delete from public.matches; delete from public.profiles; set session_replication_role = origin;`);
await a.query(`update public.events set name = 'Changed since' where id = $1`, [ev]);
const queue = await one(a, 'select count(*)::int from public.email_queue');
await a.exec(sql);
const after = await state(a);
ok(names.every((n) => n === 'events' || before['public.' + n] === after['public.' + n]), 'deleted rows come back exactly as they were');
ok(await one(a, 'select name from public.events where id = $1', [ev]) === 'Changed since', 'a row that is there is not touched');
ok(await one(a, 'select count(*)::int from public.email_queue') === queue, 'nobody gets an email because of it');

// 2. a new, empty project
const b = await fresh();
await b.exec(sql);
const there = await state(b), diff = Object.keys(before).filter((t) => before[t] !== there[t]);
// The lists that the database files fill in themselves have their own dates in a new project.
const own = diff.filter((t) => !/public\.(admins|site_settings|private_settings|legal_documents|blocked_email_domains|history_\w+|reserved_player_codes)$/.test(t));
ok(!own.length, 'an empty project gets everything back' + (own.length ? ': not ' + own : ''));
console.log('       (own dates in the new project: ' + (diff.join(', ') || 'none') + ')');
ok(await one(b, 'select recovery_token from auth.users where id = $1', [cap]) === '', 'accounts can be used again after "Forgot password"');
await b.query(`insert into public.match_notes (match_id, id, phone, k, n, s, body) values ($1, 'note-9', 'abcd', 'P', 1, 0, '{"at": 2}')`, [m]);
ok(Number(await one(b, `select seq from public.match_notes where id = 'note-9'`)) === 4, 'counters go on after the highest number');
ok(await refused(b, sql.replace(pw, 'wrong-password'), /./), 'a wrong password changes nothing');

await a.exec('delete from vault.decrypted_secrets');
ok(await refused(a, 'select public.backup_locked()', /no_backup_password/), 'without a password there is no copy at all, never an open one');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
