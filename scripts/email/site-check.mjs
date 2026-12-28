// Once a day: is the website up, does the database answer, are emails going out?
// When something is wrong, one email goes to the organisers' own Gmail (the sending address).
// Nothing goes to players. Nothing personal is logged: this repository and its logs are public.
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';

const PAGES = [['/', 'Obsidian Cup'], ['/pages/account.html', 'authForm'], ['/pages/register.html', 'Obsidian Cup'],
  ['/pages/legal.html', 'legalBody'], ['/js/config.js', 'SITE_CONFIG']];

export async function check({ fetchImpl = fetch, site, dbUrl, key, now = Date.now(), wait = 20000, pause = 15000 }) {
  const wrong = [];
  const get = async (url, headers) => {
    let last;
    for (let i = 0; i < 3; i++) {   // three tries: a hiccup is not an alarm
      try {
        const r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(wait) });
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
  try {
    const before = new Date(now - 6 * 36e5).toISOString();
    const r = await get(`${dbUrl}/rest/v1/email_queue?select=id&sent_at=is.null&attempts=lt.5&created_at=lt.${before}&limit=1000`, headers);
    const n = (await r.json()).length;
    if (n) wrong.push(`${n} email(s) to players have waited more than 6 hours.`);
  } catch (e) { wrong.push(`The database does not answer (${e.message}).`); }
  return wrong;
}

export async function run({ transport, log = console.log, ...opts } = {}) {
  const { SUPABASE_URL: dbUrl, SUPABASE_SECRET_KEY: key, GMAIL_USER: user, GMAIL_APP_PASSWORD: pass } = process.env;
  if (!dbUrl || !key || !user || !pass) throw new Error('missing secrets');
  const site = JSON.parse(readFileSync(new URL('../../site.json', import.meta.url), 'utf8')).url;
  const wrong = await check({ site, dbUrl, key, ...opts });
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
