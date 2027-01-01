// Every night: takes the locked copy of the database (migration 047) and sends it to the organisers' own
// Gmail, then removes copies older than 14 days. Run by .github/workflows/backup.yml.
// The file is locked inside the database: this job cannot open it. Nothing about it is logged except its size.
import tls from 'node:tls';
import nodemailer from 'nodemailer';

export const SUBJECT = 'Obsidian Cup backup';
const KEEP_DAYS = 14, BIGGEST = 17e6;   // Gmail takes 25 MB, and a file grows by a third on the way

export async function run({ fetchImpl = fetch, transport, clean = removeOld, log = console.log, env = process.env, now = new Date(), pause = 20000 } = {}) {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, GMAIL_USER: saved, GMAIL_APP_PASSWORD: pass } = env;
  if (!url || !key || !saved || !pass) throw new Error('missing secrets');
  const user = saved.replace(/\s/g, '');   // a space in the saved address once cut off its first half (1 Jan 2027)
  const headers = { 'Content-Type': 'application/json', apikey: key };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const rpc = async (fn, body = {}) => {
    let last;
    for (let i = 0; i < 3; i++) {
      if (i) await new Promise((r) => setTimeout(r, pause));
      try {
        const r = await fetchImpl(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(150000) });
        if (r.ok) return r.status === 204 ? null : await r.json();
        last = r.status; if (r.status === 404) break;
      } catch { last = 'no answer'; }
    }
    throw Object.assign(new Error(`${fn}: ${last}`), { status: last });
  };
  const tidy = async () => {
    try { log(`Old copies removed: ${await clean({ user, pass })}.`); }
    catch (e) {
      log(`Old copies were not removed (${String(e.message).slice(0, 160)}). Tried again tomorrow.`);
    }
  };
  if (env.ONLY_CLEAN === 'true') {
    // Yes or no only: this log is public.
    const OFFICIAL = 'obsidiancup.official@gmail.com', low = (x) => String(x).toLowerCase(), yes = (x) => (x ? 'yes' : 'no');
    const { envelope } = await nodemailer.createTransport({ jsonTransport: true }).sendMail({ from: user, to: saved, subject: 'x', text: 'x' });
    log(`Without spaces it is the official address: ${yes(low(user) === OFFICIAL)}. Mail went to one address: ${yes(envelope.to.length === 1)}, the official one: ${yes(low(envelope.to[0]) === OFFICIAL)}, the one without spaces: ${yes(low(envelope.to[0]) === low(user))}.`);
    log(`It contains the official address: ${yes(low(saved).includes(OFFICIAL))}. Words: ${saved.trim().split(/\s+/).length}. Words with @: ${saved.split(/\s+/).filter((x) => x.includes('@')).length}. Space before the @: ${yes(/\s\S*@/.test(saved.trim()))}.`);
    for (const [what, who] of [['as saved', saved], ['without spaces', user], ['official', OFFICIAL]]) {
      const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: who, pass } });
      log(`Sending, ${what}: ${await t.verify().then(() => 'login works', (e) => `refused ${e.responseCode || e.code}`)}.`);
      log(`Mailbox, ${what}: ${await clean({ user: who, pass, lookOnly: true }).then(() => 'login works', (e) => String(e.message).slice(0, 80))}.`);
    }
 await tidy(); return { cleaned: true }; }
  let file;
  try { file = await rpc('backup_locked'); }
  catch (e) {
    if (e.status === 404) { log('Backup is not switched on yet: database file 047 has not been run.'); return { skipped: true }; }
    throw e;
  }
  // Only ever send something that is locked.
  if (typeof file !== 'string' || !/^-----BEGIN PGP MESSAGE-----\n[\s\S]+-----END PGP MESSAGE-----\s*$/.test(file)) throw new Error('the copy is not a locked file');
  if (file.length > BIGGEST) throw new Error('the copy is too big for an email: it needs another place');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
  const mailer = transport || nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } });
  await mailer.sendMail({
    from: { name: 'Obsidian Cup website', address: user }, to: { name: '', address: user }, subject: `${SUBJECT} ${day}`,
    text: `The locked copy of the database from ${day}. Nothing to do: keep this email.\n\n`
      + `It opens only with the backup password. Never send that password to anyone.\nThe newest ${KEEP_DAYS} copies are kept, older ones are removed by themselves.\n\n`
      + 'Something was lost? Tell Claude: "get data back from the backup". The steps are in supabase/restore/README.md.',
    attachments: [{ filename: `obsidian-cup-backup-${day}.asc`, content: file, contentType: 'application/octet-stream' }],
    disableFileAccess: true, disableUrlAccess: true,
  });
  await rpc('backup_done', { p_bytes: file.length });
  log(`Locked copy sent (${Math.ceil(file.length / 1024)} KB).`);
  // The copy is safe by now, so trouble here is not an alarm.
  await tidy();
  return { sent: true };
}

// A very small mail reader (IMAP), only for our own backup emails: from us, to us, with our subject, older than 14 days.
export async function removeOld({ user: name, pass, lookOnly, connect = () => tls.connect({ host: 'imap.gmail.com', port: 993, servername: 'imap.gmail.com' }) }) {
  const user = name.trim();   // sending accepts a space around the address, the mailbox does not
  const sock = connect(); sock.setEncoding('utf8');
  let buf = '', wake, dead;
  sock.on('data', (d) => { buf += d; wake?.(); });
  for (const ev of ['error', 'close']) sock.on(ev, () => { dead = new Error('connection lost'); wake?.(); });
  sock.setTimeout(30000, () => sock.destroy());
  const until = async (re) => {
    for (;;) {
      const m = buf.match(re);
      if (m) { const got = buf.slice(0, m.index + m[0].length); buf = buf.slice(got.length); return [got, m]; }
      if (dead) throw dead;
      await new Promise((r) => { wake = r; });
    }
  };
  let n = 0;
  const say = async (cmd) => {
    const tag = `a${++n}`; sock.write(`${tag} ${cmd}\r\n`);
    const [got, m] = await until(new RegExp(`^${tag} (OK|NO|BAD)[^\\r\\n]*\\r\\n`, 'm'));
    // Never the command itself (it may hold the password), and no address in Gmail's own words: the log is public.
    if (m[1] !== 'OK') throw new Error(`mailbox said ${m[1]} to ${cmd.split(' ')[0]}: ${m[0].replace(/^\S+ \S+ ?/, '').replace(/\S*@\S*/g, '').trim()}`);
    return got;
  };
  const q = (s) => `"${String(s).replace(/[\\"]/g, '\\$&')}"`;
  try {
    await until(/^\* OK[^\r\n]*\r\n/m);
    await say(`LOGIN ${q(user)} ${q(pass.replace(/\s/g, ''))}`);
    if (lookOnly) return 0;
    const list = await say('LIST "" "*"');
    const box = (flag) => (list.match(new RegExp(`^\\* LIST \\([^)]*\\\\${flag}\\b[^)]*\\) "[^"]*" ("(?:[^"\\\\]|\\\\.)*"|\\S+)`, 'm')) || [])[1];
    const all = box('All'), trash = box('Trash');
    if (!all || !trash) throw new Error('mail folders not found');
    const old = async () => ((await say(`UID SEARCH X-GM-RAW ${q(`from:${user} to:${user} subject:"${SUBJECT}" has:attachment older_than:${KEEP_DAYS}d`)}`))
      .match(/^\* SEARCH([ \d]*)/m)?.[1].trim().split(/\s+/).filter(Boolean)) || [];
    await say(`SELECT ${all}`);
    const gone = await old();
    if (gone.length) await say(`UID STORE ${gone.join(',')} +X-GM-LABELS (\\Trash)`);
    await say(`SELECT ${trash}`);
    const bin = await old();
    if (bin.length) { await say(`UID STORE ${bin.join(',')} +FLAGS.SILENT (\\Deleted)`); await say(`UID EXPUNGE ${bin.join(',')}`); }
    await say('LOGOUT').catch(() => {});
    return gone.length;
  } finally { sock.destroy(); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((e) => { console.log(`Backup stopped: ${e.message}`); process.exitCode = 1; });
}
