// Once a day: is the website up, does the database answer, are emails going out?
// When something is wrong, one email goes to the organisers' own Gmail (the sending address).
// Nothing goes to players. Nothing personal is logged: this repository and its logs are public.
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';

const PAGES = [['/', 'Obsidian Cup'], ['/pages/account.html', 'authForm'], ['/pages/register.html', 'Obsidian Cup'],
  ['/pages/legal.html', 'legalBody'], ['/js/config.js', 'SITE_CONFIG']];

export async function check({ fetchImpl = fetch, site, dbUrl, key, repo, token, texts = [], log = console.log, now = Date.now(), wait = 20000, pause = 15000 }) {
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
  // Is the newest nightly copy fresh? (047; before that file is run the question does not exist: no alarm)
  try {
    const r = await fetchImpl(`${dbUrl}/rest/v1/rpc/backup_age`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(wait) });
    const hours = r.ok ? await r.json() : null;
    if (typeof hours === 'number') {
      log(`Newest backup: ${hours} hours old.`);
      if (hours > 50) wrong.push(`There has been no new backup for ${Math.floor(hours / 24)} days.`);
    } else log('Backup is not switched on yet.');
  } catch { log('Could not ask about the backup.'); }   // a database that is down is reported above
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
    for (const q of ['events?select=payment_number', 'profiles?select=id', 'team_payments?select=id', 'id_submissions?select=player_id']) {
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
  const user = saved.replace(/\s/g, '');   // a space in it would send the alarm to somebody else
  const site = JSON.parse(readFileSync(new URL('../../site.json', import.meta.url), 'utf8')).url;
  const seed = readFileSync(new URL('../../supabase/seed/legal_documents.sql', import.meta.url), 'utf8');
  const texts = [...seed.matchAll(/\('(\w+)', '([\d.]+)', 'en', '(?:[^']|'')*', '([0-9a-f]{64})'/g)].map(m => ({ key: m[1], version: m[2], sha256: m[3] }));
  const wrong = await check({ site, dbUrl, key, repo, token, texts, log, ...opts });
  if (!wrong.length) { log('All good.'); return wrong; }
  wrong.forEach(w => log(w));
  const mailer = transport || nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } });
  await mailer.sendMail({
    from: { name: 'Obsidian Cup website', address: user }, to: { name: '', address: user },
    subject: 'The website needs a look',
    text: `The daily check found:\n\n- ${wrong.join('\n- ')}\n\nSite: ${site}\nSend this email to Claude to get it fixed.`,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return wrong;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then(w => { if (w.length) process.exitCode = 1; }).catch(e => { console.log(`Site check stopped: ${e.message}`); process.exitCode = 1; });
}
