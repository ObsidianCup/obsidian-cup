// Once a day: is the website up, does the database answer, are emails going out?
// When something is wrong, one email goes to the organisers' own Gmail (the sending address).
// Nothing goes to players. Nothing personal is logged: this repository and its logs are public.
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { ownAddress } from './own-address.mjs';

const PAGES = [['/', 'Obsidian Cup'], ['/pages/account.html', 'authForm'], ['/pages/register.html', 'Obsidian Cup'],
  ['/pages/legal.html', 'legalBody'], ['/js/config.js', 'SITE_CONFIG']];

const TIMERS = { 'oc-team-reminders': 'The automatic emails to captains and organisers', 'oc-release-unpaid': 'The timer that frees places of teams that did not pay',
  'oc-confirm-ready': 'The timer that confirms teams', 'oc-email-kick': 'The timer that starts the email job',
  'oc-delete-unconfirmed': 'The clean-up of unconfirmed accounts', 'oc-delete-old-emails': 'The clean-up of old emails', all: 'Every timer in the database' };

export async function check({ fetchImpl = fetch, site, dbUrl, key, repo, token, texts = [], files = [], changedAt = 0, log = console.log, now = Date.now(), wait = 20000, pause = 15000 }) {
  const wrong = [];
  const get = async (url, headers, method = 'GET') => {
    let last;
    for (let i = 0; i < 3; i++) {   // three tries: a hiccup is not an alarm
      try {
        const r = await fetchImpl(url, { method, headers, body: method === 'POST' ? '{}' : undefined, signal: AbortSignal.timeout(wait) });
        if (r.ok) return r;
        last = `answered ${r.status}`;
      } catch { last = 'no answer'; }
      if (i < 2) await new Promise(r => setTimeout(r, pause));
    }
    throw new Error(last);
  };
  for (const [path, must] of PAGES) {
    try { if (!(await (await get(site + path)).text()).includes(must)) wrong.push(`${path} opens but looks empty or wrong.`); }
    catch (e) { wrong.push(`${path} does not open (${e.message}).`); }
  }
  const headers = { apikey: key };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  try { await get(`${dbUrl}/auth/v1/health`, headers); }
  catch (e) { wrong.push(`Logging in does not work: Supabase ${e.message}. Open supabase.com and see if the project is paused.`); }
  // A read-only question the email job may ask: the tables themselves are closed to its key.
  try { await get(`${dbUrl}/rest/v1/rpc/email_tournaments`, { ...headers, 'Content-Type': 'application/json' }, 'POST'); }
  catch (e) { wrong.push(`The database does not answer (${e.message}).`); }
  // Questions that came with a later database file: before that file is run there is no answer, and no alarm.
  const ask = async (fn) => {
    try {
      const r = await fetchImpl(`${dbUrl}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(wait) });
      if (r.ok) return await r.json();
      log(`${fn}: no answer (${r.status}).`);
    } catch { log(`${fn}: no answer.`); }   // a database that is down is reported above
    return null;
  };
  // Is the newest nightly copy fresh? (047)
  const hours = await ask('backup_age');
  if (typeof hours === 'number') {
    log(`Newest backup: ${hours} hours old.`);
    if (hours > 50) wrong.push(`There has been no new backup for ${Math.floor(hours / 24)} days.`);
  }
  // Do the timers in the database and the emails still work? (048) Only names of timers and numbers.
  const h = await ask('system_health');
  if (h && Array.isArray(h.timers)) {
    for (const t of h.timers) wrong.push(`${TIMERS[t.timer] || `A timer in the database (${t.timer})`} stopped working (${t.why}).`);
    if (h.emails_failed) wrong.push(`${h.emails_failed} email(s) could not be sent, even after five tries.`);
    if (h.emails_stuck) wrong.push(`${h.emails_stuck} email(s) have been waiting for more than 6 hours.`);
    if (h.signups >= 4 && !h.signups_confirmed) wrong.push(`${h.signups} people signed up and nobody could confirm their email address. Maybe that email does not arrive.`);
    if (h.email_start_refused) wrong.push('GitHub refuses the key that starts the email job, so emails arrive hours late. The key in Supabase Vault (github_email_job_token) has to be renewed.');
    log(`Timers with trouble: ${h.timers.length}. Emails failed ${h.emails_failed}, waiting ${h.emails_stuck}. Sign-ups ${h.signups}, confirmed ${h.signups_confirmed}.`);
  }
  // Is the live site the newest one? Vercel takes at most 100 updates a day and then silently stops.
  if (files.length && now - changedAt > 2 * 36e5 && !wrong.some(w => /^\//.test(w))) {
    const old = [];
    for (const [path, text] of files) {
      try { if ((await (await get(site + path)).text()).replace(/\r/g, '') !== text.replace(/\r/g, '')) old.push(path); } catch { old.push(path); }
    }
    log(`Live files that differ from the newest version: ${old.length} of ${files.length}.`);
    if (old.length) wrong.push(`The website does not show the newest version (${old.slice(0, 3).join(', ')}). The last update may not have gone through.`);
  }
  // Sign-up saves which version of each text was agreed to, and the database refuses a version it does
  // not know. Asked with the public key, as a visitor: these texts are open to everyone.
  if (!wrong.some(w => /Supabase|database/.test(w))) try {   // one alarm is enough when the database is down
    const src = await (await get(site + '/js/oc-accounts.js')).text(), cfg = await (await get(site + '/js/config.js')).text();
    const pub = (cfg.match(/sb_publishable_[\w-]+/) || [])[0];
    const inUse = [...((src.match(/const OC_LEGAL = \{([\s\S]*?)\};/) || [])[1] || '').matchAll(/(\w+):\s*'([\d.]+)'/g)].map(m => `${m[1]} ${m[2]}`);
    if (!pub || !inUse.length) throw new Error('versions not found on the site');
    const rows = await (await get(`${dbUrl}/rest/v1/legal_documents?select=key,version,sha256&lang=eq.en`, { apikey: pub })).json();
    const known = new Set(rows.map(r => `${r.key} ${r.version}`));
    const lost = inUse.filter(v => !known.has(v));
    if (lost.length) wrong.push(`Signing up does not work: the database does not know ${lost.join(', ')}. A database file still has to be run.`);
    // Not an alarm: texts written but not registered yet. Look here before switching the site to a new version.
    const waiting = texts.filter(x => !rows.some(r => r.key === x.key && r.version === x.version && r.sha256 === x.sha256));
    // What a stranger with the public key must never be able to read.
    const shut = [], see = async (q) => (await fetchImpl(`${dbUrl}/rest/v1/${q}&limit=1`, { method: 'GET', headers: { apikey: pub }, signal: AbortSignal.timeout(wait) })).status;
    for (const q of ['events?select=payment_number', 'profiles?select=id', 'team_payments?select=id', 'id_submissions?select=player_id',
      ...['matches', 'match_players', 'match_notes', 'match_phones', 'match_helpers', 'match_codes', 'parent_notices', 'consent_records'].map(t => `${t}?select=*`)]) {
      const n = await see(q);
      if (n >= 200 && n < 300) wrong.push(`Strangers may read something private in the database: ${q.replace('?select=', ', ')}.`);
      else shut.push(`${q.replace('?select=', '.')} ${n}`);
    }
    log(`Tournaments readable: ${await see('events?select=slug')}. Closed to strangers: ${shut.join(', ')}.`);
    log(`Texts in use: ${inUse.join(', ')}. Not registered yet: ${waiting.map(x => `${x.key} ${x.version}`).join(', ') || 'none'}.`);
  } catch (e) { wrong.push(`The terms and privacy versions could not be checked (${e.message}).`); }
  if (repo) {
    try {
      const r = await get(`https://api.github.com/repos/${repo}/actions/workflows/send-emails.yml/runs?status=success&per_page=1`, { Authorization: `Bearer ${token}` });
      const last = ((await r.json()).workflow_runs || [])[0];
      if (!last || now - Date.parse(last.created_at) > 36 * 36e5) wrong.push('The email job has not run properly for more than 36 hours, so players may be waiting for emails.');
    } catch (e) { log(`Could not look up the email job (${e.message}).`); }   // GitHub's own hiccup: not an alarm
  }
  return wrong;
}

export async function run({ transport, log = console.log, ...opts } = {}) {
  const { SUPABASE_URL: dbUrl, SUPABASE_SECRET_KEY: key, GMAIL_USER: saved, GMAIL_APP_PASSWORD: pass, GITHUB_REPOSITORY: repo, GH_TOKEN: token } = process.env;
  if (!dbUrl || !key || !saved || !pass) throw new Error('missing secrets');
  const user = ownAddress(saved);
  const site = JSON.parse(readFileSync(new URL('../../site.json', import.meta.url), 'utf8')).url;
  const seed = readFileSync(new URL('../../supabase/seed/legal_documents.sql', import.meta.url), 'utf8');
  const texts = [...seed.matchAll(/\('(\w+)', '([\d.]+)', 'en', '(?:[^']|'')*', '([0-9a-f]{64})'/g)].map(m => ({ key: m[1], version: m[2], sha256: m[3] }));
  // The extra rounds during the day are only for days when a tournament is open for registration or being played.
  if (process.env.ONLY_IF_OPEN === 'true') {
    let open = true;   // no answer is a reason to look, not to skip
    try {
      const pub = (readFileSync(new URL('../../js/config.js', import.meta.url), 'utf8').match(/sb_publishable_[\w-]+/) || [])[0];
      const r = await (opts.fetchImpl || fetch)(`${dbUrl}/rest/v1/events?select=status&status=in.(open,closed)&limit=1`, { headers: { apikey: pub }, signal: AbortSignal.timeout(20000) });
      if (r.ok) open = (await r.json()).length > 0;
    } catch { /* look */ }
    if (!open) { log('No tournament is open: the daily check is enough.'); return []; }
  }
  const files = ['/js/config.js', '/js/oc-accounts.js', '/js/account-team.js', '/js/score.js', '/css/glass.css', '/pages/rules.html']
    .map(f => [f, readFileSync(new URL('../..' + f, import.meta.url), 'utf8')]);
  const changedAt = Number(process.env.CHANGED_AT || 0) * 1000 || Date.now();   // just changed: the new version may still be on its way
  const wrong = await check({ site, dbUrl, key, repo, token, texts, files, changedAt, log, ...opts });
  if (!wrong.length) { log('All good.'); return wrong; }
  wrong.forEach(w => log(w));
  const mailer = transport || nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } });
  try {
    await mailer.sendMail({
      from: { name: 'Obsidian Cup website', address: user }, to: { name: '', address: user },
      subject: 'The website needs a look',
      text: `The ${process.env.ONLY_IF_OPEN === 'true' ? 'extra' : 'daily'} check found:\n\n- ${wrong.join('\n- ')}\n\nSite: ${site}\nSend this email to Claude to get it fixed.`,
      disableFileAccess: true, disableUrlAccess: true,
    });
  } catch (e) {
    // Our Gmail does not let us send, so the alarm itself would be lost (and so are all emails to players). GitHub has its own
    // way to reach the organiser: a note in the repository, which it emails to the owner. One open note at a time, and nothing private: it is public.
    log(`The alarm email could not be sent (${e.responseCode || e.code || 'error'}).`);
    const api = opts.fetchImpl || fetch, h = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, title = 'The website cannot send emails';
    const open = await api(`https://api.github.com/repos/${repo}/issues?state=open&per_page=50`, { headers: h }).then(r => r.json()).catch(() => []);
    if (!(Array.isArray(open) && open.some(i => i.title === title))) {
      const owner = repo.split('/')[0];
      await api(`https://api.github.com/repos/${repo}/issues`, { method: 'POST', headers: h, body: JSON.stringify({ title, assignees: [owner],
        body: `@${owner} The daily check could not send an email through the Obsidian Cup Gmail. Players get no emails either. Show this to Claude; the app password in GitHub may have to be renewed.` }) });
    }
  }
  return wrong;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then(w => { if (w.length) process.exitCode = 1; }).catch(e => { console.log(`Site check stopped: ${e.message}`); process.exitCode = 1; });
}
