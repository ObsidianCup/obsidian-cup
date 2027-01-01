// Sends queued emails (public.email_queue) through Gmail.
// Run every 15 minutes by .github/workflows/send-emails.yml.
// Never logs email addresses or names: the repository and its logs are public.
import nodemailer from 'nodemailer';
import { render } from './templates.mjs';
import { ownAddress } from './own-address.mjs';

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;
const GMAIL_USER = ownAddress(process.env.GMAIL_USER);
const GMAIL_PASS = process.env.GMAIL_APP_PASSWORD;
const BATCH = Number(process.env.EMAIL_BATCH || 50);
// Gmail takes 500 emails a day, and the confirm-email and reset-password emails go through the same
// Gmail. The queue stops at 300 so that on a busy sign-up day those can still go out.
const DAILY_CAP = Number(process.env.EMAIL_DAILY_CAP || 300);
// EMAIL_MODE: 'off' sends nothing; 'test' (the default) sends only to the
// addresses in EMAIL_TEST_TO and leaves everything else waiting; 'live'
// sends to players. Set it in GitHub: Settings > Secrets and variables >
// Actions > Variables.
const MODE = (process.env.EMAIL_MODE || 'test').toLowerCase();
const TEST_TO = (process.env.EMAIL_TEST_TO || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);

export const plainAddress = (a) => typeof a === 'string' && a.length <= 254
  && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(a);

// The daily limit (5.4.5), "slow down" answers, a wrong app password, or no connection.
export const gmailSaysWait = (e) => /5\.4\.5|sending limit|quota/i.test(String(e && (e.response || e.message)))
  || [421, 450, 451, 454, 535].includes(e && e.responseCode)
  || ['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ECONNRESET'].includes(e && e.code);

export async function run({ fetchImpl = fetch, transport, log = console.log } = {}) {
  if (!URL_ || !KEY || !GMAIL_USER || !GMAIL_PASS) {
    log('Email sender is not set up yet (missing secrets). Nothing sent.');
    return { sent: 0, failed: 0, skipped: true };
  }
  const headers = { 'Content-Type': 'application/json', apikey: KEY };
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`;   // older service_role keys
  const rpc = async (fn, body) => {
    const r = await fetchImpl(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${fn} failed with status ${r.status}`);
    return r.status === 204 ? null : r.json();
  };

  // Accounts whose 14 days are up: retire the code, queue the goodbye email,
  // remove the photo and any ID photo, then delete the login (the profile goes with it).
  // Runs whatever the email mode is. Logs only counts.
  let deleted = 0;
  try {
    const due = (await rpc('due_account_deletions', {})) || [];
    for (const id of due) {
      try {
        if (!(await rpc('finish_account_deletion', { p_user: id }))) continue;
        await fetchImpl(`${URL_}/storage/v1/object/avatars/${id}/avatar.webp`, { method: 'DELETE', headers }).catch(() => {});
        for (const f of ['id-1.webp', 'id-2.webp']) {   // an ID photo still waiting for a check (019)
          await fetchImpl(`${URL_}/storage/v1/object/id-docs/${id}/${f}`, { method: 'DELETE', headers }).catch(() => {});
        }
        const r = await fetchImpl(`${URL_}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers });
        if (!r.ok) throw new Error(`status ${r.status}`);
        deleted++;
      } catch (e) { log(`An account deletion failed (${(e && e.message) || 'error'}); it will be tried again.`); }
    }
  } catch (e) { log(`Account deletions skipped: ${(e && e.message) || 'error'}`); }
  if (deleted) log(`Deleted ${deleted} account(s).`);
  if (MODE === 'off') { log('Email sending is switched off (EMAIL_MODE=off).'); return { sent: 0, failed: 0, skipped: true }; }

  if (MODE !== 'live' && !TEST_TO.length) { log('Test mode with no test addresses: nothing sent.'); return { sent: 0, failed: 0, skipped: true }; }
  // Until nothing is waiting, for at most 8 minutes (the job stops at 10): a second batch
  // used to wait for the next start, up to 3 hours later.
  const total = { sent: 0, failed: 0 }, stop = Date.now() + 8 * 60e3;
  let tournaments, mailer = transport;
  for (;;) {
  let rows = await rpc('email_claim', { p_limit: BATCH, p_daily_cap: DAILY_CAP });
  const claimed = rows.length;
  if (MODE !== 'live') {
    // Test mode: put back anything not addressed to a test address, untouched.
    const keep = rows.filter(r => TEST_TO.includes(String(r.to_email).toLowerCase()));
    for (const r of rows.filter(r => !keep.includes(r))) await rpc('email_release', { p_id: r.id });
    if (rows.length !== keep.length) log(`Test mode: ${rows.length - keep.length} email(s) left waiting for live mode.`);
    rows = keep;
  }
  if (!rows.length) { if (!total.sent && !total.failed) log('No emails waiting.'); return total; }

  mailer ||= nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS },
  });
  // Tournament details for the emails that show them; without them the emails still go out.
  tournaments ||= await rpc('email_tournaments', {}).catch(() => []) || [];
  let sent = 0, failed = 0, stopped = false;
  for (const row of rows) {
    if (stopped) { await rpc('email_release', { p_id: row.id }).catch(() => {}); continue; }
    try {
      // One plain address and nothing else: no lists, names, comments, quotes
      // or line breaks that a mail server could read as a second recipient.
      if (!plainAddress(row.to_email)) throw Object.assign(new Error('address not accepted'), { code: 'EADDRESS' });
      const m = render(row.template, row.lang, { ...row.data, tournaments });
      await mailer.sendMail({
        from: { name: 'Obsidian Cup', address: GMAIL_USER },
        to: row.to_email, subject: String(m.subject).replace(/[\r\n]+/g, ' ').slice(0, 200), html: m.html, text: m.text,
        disableFileAccess: true, disableUrlAccess: true,
      });
      await rpc('email_done', { p_id: row.id, p_ok: true });
      sent++;
    } catch (e) {
      failed++;
      if (gmailSaysWait(e)) {   // not this email's fault: put it and the rest back, so no try is used up
        stopped = true;
        await rpc('email_release', { p_id: row.id }).catch(() => {});
        log(`Gmail is not taking emails now (${(e && (e.responseCode || e.code)) || 'error'}). The rest waits for the next run.`);
        continue;
      }
      await rpc('email_done', { p_id: row.id, p_ok: false, p_error: String(e && e.message || e) }).catch(() => {});
      log(`Email ${row.id} (${row.template}) failed: ${(e && e.code) || 'error'}`);
    }
  }
  log(`Sent ${sent}, failed ${failed}.`);
  total.sent += sent; total.failed += failed;
  // a short batch was the last one; when a whole batch fails (Gmail says no), do not keep knocking
  if (claimed < BATCH || MODE !== 'live' || !sent || stopped || Date.now() > stop) return total;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => { if (r.failed && !r.sent) process.exitCode = 1; })
       .catch((e) => { console.log(`Email sender stopped: ${e.message}`); process.exitCode = 1; });
}
