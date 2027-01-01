// The health check (048) with a pretend pg_cron and pg_net.
// Usage (from a folder with @electric-sql/pglite installed):  node health_test.mjs <repo-root>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2] || '.', read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + name); };
const db = new PGlite();
await db.exec(read('supabase/tests/rls_test.mjs').match(/await db\.exec\(`\n(  create role anon[\s\S]*?)`\);/)[1] + `
  create schema cron; create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
  create table cron.job_run_details (jobid bigint, status text, start_time timestamptz, end_time timestamptz);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as 'insert into cron.job (jobname, schedule, command) values (n, s, c) on conflict (jobname) do update set schedule = s, command = c returning jobid';`);
for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) await db.exec(read('supabase/migrations/' + f));
// These three are only made when the real pg_cron extension is there, which this pretend database cannot have.
await db.exec(`select cron.schedule(n, '* * * * *', 'x') from unnest(array['oc-release-unpaid', 'oc-confirm-ready', 'oc-delete-unconfirmed']) n`);
const look = async () => Object.values((await db.query('select public.system_health()')).rows[0])[0];
const q = (s, p) => db.query(s, p);

ok((await q('select count(*)::int n from cron.job')).rows[0].n === 7, 'the database files make seven timers, all known here');
ok((await look()).timers.length === 6 && (await look()).timers.every((t) => t.why === 'never ran'), 'timers that never ran are noticed');
await q(`insert into cron.job_run_details select jobid, 'succeeded', now() - interval '2 hours', now() - interval '2 hours' from cron.job`);
let h = await look();
ok(!h.timers.length && h.emails_failed === 0 && h.emails_stuck === 0, 'all well: nothing to tell');
await q(`update cron.job_run_details set start_time = now() - interval '5 hours' where jobid = (select jobid from cron.job where jobname = 'oc-team-reminders')`);
await q(`insert into cron.job_run_details select jobid, 'failed', now(), now() from cron.job where jobname = 'oc-team-reminders'`);
h = await look(); ok(h.timers.length === 1 && h.timers[0].timer === 'oc-team-reminders' && /failing/.test(h.timers[0].why), 'captain reminders that fail every hour are noticed');
await q(`update cron.job set active = false where jobname = 'oc-confirm-ready'`); await q(`delete from cron.job where jobname = 'oc-release-unpaid'`);
h = await look(); ok(h.timers.length === 3 && h.timers.some((t) => t.why === 'missing') && h.timers.some((t) => t.why === 'switched off'), 'so are a missing one and one that is switched off');

const mk = (m, c, ago) => q(`insert into auth.users (email, email_confirmed_at, created_at) values ($1, ${c ? 'now()' : 'null'}, now() - $2::interval)`, [m, ago]);
await mk('a@example.com', true, '3 days'); await mk('b@example.com', false, '5 hours'); await mk('c@example.com', false, '5 hours');
const mail = (to, t, ago, tries = 0, err = null) => q(`insert into public.email_queue (to_email, template, lang, data, created_at, attempts, last_error) values ($1, $2, 'en', '{}', now() - $3::interval, $4, $5)`, [to, t, ago, tries, err]);
await mail('a@example.com', 'team_invoice', '8 hours'); await mail('a@example.com', 'team_invoice', '1 hour'); await mail('b@example.com', 'welcome', '8 hours'); await mail('b@example.com', 'id_again', '8 hours');
await mail('a@example.com', 'team_invoice', '9 hours', 5, 'refused'); await mail('a@example.com', 'x', '9 hours', 5, 'skipped: unknown template');
h = await look();
ok(h.emails_stuck === 1, 'only an email that could go and waits for hours counts as stuck');
ok(h.emails_failed === 1, 'an email given up counts, one skipped on purpose does not');
ok(h.signups === 2 && h.signups_confirmed === 0, 'sign-ups that nobody could confirm are counted');
ok(!JSON.stringify(h).includes('@'), 'no address in the answer');
await db.exec(`create schema net; create table net._http_response (status_code int, created timestamptz); insert into net._http_response values (401, now()), (204, now())`);
ok((await look()).email_start_refused === 1, 'a key that GitHub refuses is noticed');
for (const who of ['anon', 'authenticated']) { await db.exec('set role ' + who); let no = false; try { await look(); } catch (e) { no = /permission denied/.test(e.message); } await db.exec('reset role'); ok(no, who + ' may not ask'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
