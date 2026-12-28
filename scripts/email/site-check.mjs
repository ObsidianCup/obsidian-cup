// Once a day: is the website up, does the database answer, are emails going out?
// When something is wrong, one email goes to the organisers' own Gmail (the sending address).
// Nothing goes to players. Nothing personal is logged: this repository and its logs are public.
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';

const PAGES = [['/', 'Obsidian Cup'], ['/pages/account.html', 'authForm'], ['/pages/register.html', 'Obsidian Cup'],
  ['/pages/legal.html', 'legalBody'], ['/js/config.js', 'SITE_CONFIG']];

export async function check({ fetchImpl = fetch, site, dbUrl, key, repo, token, log = console.log, now = Date.now(), wait = 20000, pause = 15000 }) {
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
  const { SUPABASE_URL: dbUrl, SUPABASE_SECRET_KEY: key, GMAIL_USER: user, GMAIL_APP_PASSWORD: pass, GITHUB_REPOSITORY: repo, GH_TOKEN: token } = process.env;
  if (!dbUrl || !key || !user || !pass) throw new Error('missing secrets');
  const site = JSON.parse(readFileSync(new URL('../../site.json', import.meta.url), 'utf8')).url;
  const wrong = await check({ site, dbUrl, key, repo, token, log, ...opts });
  if (!wrong.length) { log('All good.'); return wrong; }
  wrong.forEach(w => log(w));
  const mailer = transport || nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } });
  await mailer.sendMail({
    from: { name: 'Obsidian Cup website', address: user }, to: user,
    subject: 'The website needs a look',
    text: `The daily check found:\n\n- ${wrong.join('\n- ')}\n\nSite: ${site}\nSend this email to Claude to get it fixed.`,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return wrong;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then(w => { if (w.length) process.exitCode = 1; }).catch(e => { console.log(`Site check stopped: ${e.message}`); process.exitCode = 1; });
}
