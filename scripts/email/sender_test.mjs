// Tests the email sender and the account-deletion step with a pretend Supabase and mailer.
// Run from scripts/email after `npm ci`:   node sender_test.mjs
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
process.env.GMAIL_USER = 'Word sender@example.com ';   // a stray word in the setting must not matter
process.env.GMAIL_APP_PASSWORD = 'x';
process.env.EMAIL_MODE = 'test';
process.env.EMAIL_TEST_TO = 'tester@example.com';
const { run } = await import('./send-emails.mjs');
const { render } = await import('./templates.mjs');

let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + name); };

function world({ due = [], finish = {}, authStatus = {}, queue = [] }) {
  const calls = [], sentMail = [], released = [], done = [];
  const fetchImpl = async (url, opt = {}) => {
    const path = url.replace('https://example.supabase.co', '');
    calls.push(`${opt.method || 'GET'} ${path}`);
    const body = opt.body ? JSON.parse(opt.body) : {};
    const json = (v, status = 200) => ({ ok: status < 400, status, json: async () => v });
    if (path === '/rest/v1/rpc/due_account_deletions') return json(due);
    if (path === '/rest/v1/rpc/finish_account_deletion') return json(finish[body.p_user] !== false);
    if (path.startsWith('/storage/v1/object/avatars/') || path.startsWith('/storage/v1/object/id-docs/')) return json({}, 200);
    if (path.startsWith('/auth/v1/admin/users/')) return json({}, authStatus[path.split('/').pop()] || 200);
    if (path === '/rest/v1/rpc/email_claim') return json(queue);
    if (path === '/rest/v1/rpc/email_release') { released.push(body.p_id); return json(null, 204); }
    if (path === '/rest/v1/rpc/email_done') { done.push(body); return json(null, 204); }
    return json({}, 404);
  };
  const transport = { sendMail: async (m) => { if (/fail/.test(m.to)) throw Object.assign(new Error('no'), { code: 'EENVELOPE' }); sentMail.push(m); } };
  const logs = [];
  return { fetchImpl, transport, log: (l) => logs.push(l), calls, sentMail, released, done, logs };
}

console.log('Account deletions');
let w = world({ due: ['a1', 'a2', 'a3'], finish: { a2: false }, authStatus: { a3: 500 } });
let r = await run(w);
ok(w.calls.includes('DELETE /auth/v1/admin/users/a1'), 'a due account has its login deleted');
ok(w.calls.includes('DELETE /storage/v1/object/avatars/a1/avatar.webp'), 'its photo is removed first');
ok(w.calls.includes('DELETE /storage/v1/object/id-docs/a1/id-1.webp') && w.calls.includes('DELETE /storage/v1/object/id-docs/a1/id-2.webp'), 'any ID photo waiting for a check is removed too');
ok(!w.calls.includes('DELETE /auth/v1/admin/users/a2'), 'an account the database says is not due is left alone');
ok(w.logs.some(l => /Deleted 1 account/.test(l)), 'only the successful deletion is counted');
ok(w.logs.some(l => /deletion failed/.test(l)) && !w.logs.join(' ').includes('a3'), 'a failed deletion is logged without the account id');
ok(w.calls.indexOf('POST /rest/v1/rpc/email_claim') > w.calls.indexOf('DELETE /auth/v1/admin/users/a1'), 'goodbye emails queued by deletions go out in the same run');

console.log('Sending');
w = world({ queue: [
  { id: 1, to_email: 'tester@example.com', template: 'welcome', lang: 'en', data: { name: 'Rina Akter', player_code: 'OC-RA427' } },
  { id: 2, to_email: 'player@example.com', template: 'welcome', lang: 'en', data: { name: 'X' } },
  { id: 3, to_email: 'tester@example.com', template: 'no_such_template', lang: 'en', data: {} },
] });
r = await run(w);
ok(r.sent === 1 && w.sentMail[0].to === 'tester@example.com', 'test mode sends only to test addresses');
ok(w.released.length === 1 && w.released[0] === 2, 'other emails are put back untouched');
ok(r.failed === 1 && w.done.some(d => d.p_id === 3 && d.p_ok === false), 'an unknown template is marked failed, the run continues');
ok(!w.logs.join(' ').includes('@'), 'logs contain no email addresses');

console.log('Opening day');
{
  process.env.EMAIL_MODE = 'live';
  const { run: live, gmailSaysWait } = await import('./send-emails.mjs?live');
  const many = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ id: from + i + 1, to_email: `p${from + i}@example.com`, template: 'welcome', lang: 'en', data: { name: 'P', player_code: 'OC-1' } }));
  const batches = [many(50), many(50, 50), many(20, 100)];
  let w = world({}), n = 0;
  const f = w.fetchImpl; const feed = async (u, o) => /email_claim/.test(u) ? { ok: true, status: 200, json: async () => batches[n++] || [] } : f(u, o);
  let r = await live({ ...w, fetchImpl: feed });
  ok(r.sent === 120 && n === 3, '120 waiting emails go out in one run, not 50');
  w = world({ queue: many(50) }); let k = 0;
  r = await live({ ...w, transport: { sendMail: async () => { if (++k > 10) throw Object.assign(new Error('x'), { responseCode: 550, response: '550 5.4.5 Daily user sending limit exceeded' }); } } });
  ok(r.sent === 10 && k === 11 && w.released.length === 40 && w.done.every(d => d.p_ok), 'at the Gmail daily limit the rest is put back and no try is used up');
  ok(!gmailSaysWait({ code: 'EENVELOPE', responseCode: 550, response: '550 5.1.1 no such user' }), 'a wrong address is still a normal failure');
  process.env.EMAIL_MODE = 'test';
}

console.log('Templates');
for (const name of ['welcome', 'code_changed', 'deletion_requested', 'deletion_cancelled', 'account_deleted', 'parent_notice']) {
  for (const lang of ['en', 'bn']) {
    const m = render(name, lang, { name: 'Rina <b>Akter</b>', player_code: 'OC-RA427', old_code: 'OC-RA111', delete_on: '27 November 2026' });
    ok(m.subject && m.html.includes('<') && m.text.length > 20 && !/undefined|\[object/.test(m.html + m.text) && !m.html.includes('<b>Akter'), `${name} (${lang}) renders safely`);
    if (lang === 'bn') ok(/[\u0980-\u09FF]/.test(m.subject + m.text) && m.html.includes('lang="bn"') && !/Questions\? Reply/.test(m.html), `${name} (bn) is really in Bangla`);
  }
}
ok(render('deletion_requested', 'bn', { delete_on: '27 November 2026' }).text.includes('২৭ নভেম্বর ২০২৬'), 'Bangla emails write the date in Bangla');

console.log('Emails to captains (034)');
{
  const { deadline } = await import('./templates.mjs');
  ok(deadline('2026-12-30T08:15:00Z', 'en') === '30 December 2026, 2:15 PM' && deadline('2026-12-30T08:15:00Z', 'bn') === '৩০ ডিসেম্বর ২০২৬, দুপুর ২:১৫', 'the deadline is in Bangladesh time');
  ok(/12:05 AM/.test(deadline('2026-12-29T18:05:00Z', 'en')) && deadline(null, 'en') === '', 'midnight and a missing time are fine');
  for (const k of ['team_pay_reminder', 'team_place_offered', 'team_waitlisted', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice']) for (const lang of ['en', 'bn']) for (const until of ['2026-12-30T08:15:00Z', null]) {
    const m = render(k, lang, { team: 'Night <b>Owls</b>', category: 'U19 boys', event_name: 'Test Cup', event: 'e1', until, last: until && '2027-01-04T08:15:00Z', late_fee: 100, late_days: 5, invoice: 'AB12CD34', amount: 3500, txid: '9AB3KD82LQ', paid_on: '2026-12-29T08:15:00Z' });
    if (k === 'team_invoice') ok(/OC-AB12CD34/.test(m.text) && /9AB3KD82LQ/.test(m.text) && /3,500|৩,৫০০/.test(m.text), `the invoice (${lang}) has the number, the amount and the transaction ID`);
    ok(m.subject.includes('Test Cup') && !m.html.includes('<b>Owls') && m.text.includes('#team') && !/undefined|null|NaN|\[tournament\]/.test(m.html + m.text), `${k} (${lang}${until ? '' : ', no deadline'}) renders safely`);
    if (lang === 'bn') ok(!/আপনি|তুমি|আমরা|আপনার|আমাদের/.test(m.text), `${k} (bn) has no pronouns`);
  }
  const d = { team: 'Owls', category: 'U19 boys', event_name: 'Test Cup', until: '2026-12-30T08:15:00Z', last: '2027-01-04T08:15:00Z', late_fee: 100, late_days: 5 };
  ok(/late charge of 100 taka/.test(render('team_pay_reminder', 'en', d).text) && /4 January 2027/.test(render('team_pay_reminder', 'en', d).text) && /১০০ টাকা/.test(render('team_pay_reminder', 'bn', d).text), 'the reminder says 100 taka a day and the last day to pay');
  ok(!/late charge/.test(render('team_pay_reminder', 'en', { ...d, last: d.until }).text), 'no late payments: no late charge in the reminder');
  ok(/can no longer be sent/.test(render('team_payment_not_found', 'en', { ...d, last: '2020-01-04T08:15:00Z' }).text), 'payment not found after the last day: asks for the bKash message');
}

console.log('ID already seen (038)');
for (const lang of ['en', 'bn']) for (const parent of [true, false]) for (const photo of [true, false]) {
  const m = render('id_seen', lang, { name: 'Rina <b>Akter', parent, photo });
  ok(!/undefined|null|NaN|<b>/.test(m.text + m.html) && !/আপনি|তুমি|আমরা|আপনার|আমাদের/.test(m.text) && /match day|ম্যাচের দিন/.test(m.text), `id_seen (${lang}, parent ${parent}, photo ${photo}) renders safely`);
  ok(/under 18|১৮-র কম/.test(m.text) === parent && /profile photo|প্রোফাইল ছবি/.test(m.text) === photo, 'it names only the steps that are left');
}

console.log('Automatic reminders (039)');
{
  const cup = { id: 'e1', name: 'Test Cup', sport: 'volleyball', starts_on: '2027-02-12', ends_on: '2027-02-14', venue: 'Test Gym' };
  const pronoun = /আপনি|তুমি|আমরা|আপনার|আমাদের/;
  for (const lang of ['en', 'bn']) for (const n of [0, 1, 3]) {
    for (const k of ['team_requests', 'team_not_ready', 'team_ids_off', 'team_lost_ids', 'team_no_place', 'team_new_captain', 'team_finish', 'team_details', 'team_match_day', 'team_thanks']) {
      const m = render(k, lang, { name: 'Rina', team: 'Night <b>Owls', category: 'U19 boys', event: 'e1', event_name: 'Test Cup', n, min: 6, captain: 'Rafi <b>', until: '2027-01-20T17:59:00Z', lock: '2027-02-07', tournaments: [cup] });
      ok(m.subject && !m.html.includes('<b>Owls') && !/undefined|null|NaN|\[tournament\]/.test(m.html + m.text) && !(lang === 'bn' && pronoun.test(m.text)), `${k} (${lang}, ${n}) renders safely`);
      if (/details|match_day/.test(k)) ok(/Test Gym/.test(m.text), `${k} (${lang}) has the venue`);
      if (k === 'team_not_ready') ok(/7 February 2027|৭ ফেব্রুয়ারি ২০২৭/.test(m.text), `it names the day the lists lock (${lang})`);
    }
  }
  for (const why of ['guardian_required', 'level_missing', 'id_not_checked', 'photo_not_approved']) for (const lang of ['en', 'bn']) {
    const m = render('player_finish', lang, { name: 'Rina <b>Akter', team: 'Night <b>Owls', event_name: 'Test Cup', until: '2027-01-20T17:59:00Z', why });
    ok(m.text.includes('#profile') && /20 January|২০ জানুয়ারি/.test(m.text) && !/undefined|null|<b>/.test(m.html) && !/Finish your profile|প্রোফাইলের কাজ শেষ/.test(m.text) && !(lang === 'bn' && pronoun.test(m.text)), `player_finish (${lang}, ${why}) names the step`);
  }
  for (const k of ['id_again', 'photo_again']) for (const lang of ['en', 'bn']) {
    const m = render(k, lang, { name: 'Rina <b>Akter' });
    ok(m.subject && m.text.includes('#profile') && !/undefined|<b>Akter/.test(m.html) && !(lang === 'bn' && pronoun.test(m.text)), `${k} (${lang}) renders safely`);
  }
  for (const [lang, re] of [['en', /not the same as on the ID/], ['bn', /আইডির সঙ্গে মেলে না/]]) ok(re.test(render('id_again', lang, { name: 'Rina', why: 'differs' }).text), `a turned-down ID says why (${lang})`);
  const m = render('organiser_waiting', 'en', { payments: 2, ids: 1, photos: 0, claims: 0, finish: 0 });
  ok(/2 payments/.test(m.subject) && /1 ID to check/.test(m.text) && !/photo|season|undefined/.test(m.text), 'the organiser email lists only what waits');
}

console.log('Tournament details');
{
  const cup = { id: 'e1', name: 'Test Cup', sport: 'volleyball', starts_on: '2027-02-12', ends_on: '2027-02-14', venue: 'Test Gym <b>' };
  const bare = { id: 'e2', name: 'Bare Cup', sport: 'football', starts_on: null, ends_on: null, venue: null };
  let m = render('parent_notice', 'en', { name: 'Rina Akter', event: 'e1', tournaments: [bare, cup] });
  ok(/12 to 14 February 2027/.test(m.text) && /১২ থেকে ১৪ ফেব্রুয়ারি ২০২৭/.test(m.text) && /Venue: Test Gym/.test(m.text), 'dates and venue fill in, in both languages');
  ok(!m.text.includes('Bare Cup') && /The tournament/.test(m.text), "a player in a team: only that team's tournament");
  ok(!m.html.includes('Test Gym <b>'), 'typed text cannot add HTML');
  m = render('parent_notice', 'en', { name: 'Rina', tournaments: [bare] });
  ok(/Bare Cup\nSport: Futsal\nContact: Instagram @obsidian\.futsal/.test(m.text) && !/Dates?:|Venue:|null|undefined/.test(m.text + m.html), 'details that are not set are left out');
  m = render('parent_notice', 'bn', { name: 'Rina' });
  ok(!/The tournament|Coming up|টুর্নামেন্টের তথ্য|\[tournament\]|undefined/.test(m.text + m.html), 'no open tournament: no block at all');
  ok(/Test Cup/.test(render('welcome', 'en', { name: 'X', player_code: 'OC-1', tournaments: [cup] }).html), 'the welcome email shows what is coming up');
}

console.log('Daily site check');
{
  const site = await import('./site-check.mjs');
  const web = (o = {}) => async (url) => {
    if (/payment_number|profiles\?|team_payments|id_submissions|match|parent_notices|consent_records/.test(url)) return { ok: !!o.leak, status: o.leak ? 200 : 401 };
    const bad = Object.keys(o).find(k => url.includes(k));
    if (bad && o[bad] === 'throw') throw new Error('down');
    return { ok: !(bad && o[bad] >= 400), status: bad && o[bad] >= 400 ? o[bad] : 200,
      text: async () => (bad === '/pages/register.html' ? '' : "Obsidian Cup authForm legalBody SITE_CONFIG sb_publishable_x const OC_LEGAL = {\n  terms: '1.2',\n  privacy: '1.5',\n};"),
      json: async () => (/legal_documents/.test(url) ? (o.docs || ['1.4', '1.5']).map(v => ({ key: 'privacy', version: v, sha256: 'x' })).concat({ key: 'terms', version: '1.2', sha256: 'x' }) : { workflow_runs: [{ created_at: o.lastRun || new Date().toISOString() }] }) };
  };
  const base = { repo: 'a/b', token: 'x', pause: 0, log: () => {} }, mails = [], transport = { sendMail: async m => { mails.push(m); } };
  ok(!(await site.run({ ...base, transport, fetchImpl: web() })).length && !mails.length, 'all well: no email');
  let w = await site.run({ ...base, transport, fetchImpl: web({ '/auth/v1/health': 540, '/rest/v1/': 'throw' }) });
  ok(w.length === 2 && mails.length === 1 && mails[0].to.address === 'sender@example.com' && /paused/.test(mails[0].text), 'database paused: one email, to the organisers only');
  w = await site.run({ ...base, transport, fetchImpl: web({ '/pages/register.html': 200 }) });
  ok(w.length === 1 && /register/.test(w[0]), 'an empty page is noticed');
  w = await site.run({ ...base, transport, fetchImpl: web({ lastRun: '2026-01-01T00:00:00Z' }) });
  ok(w.length === 1 && /email job/.test(w[0]), 'an email job that stopped is noticed');
  w = await site.run({ ...base, transport, fetchImpl: web({ 'api.github.com': 503 }) });
  ok(!w.length, 'GitHub itself not answering is no alarm');
  w = await site.run({ ...base, transport, fetchImpl: web({ leak: true }) });
  ok(w.length === 12 && /Strangers may read/.test(w[0]), 'private things open to strangers are noticed');
  w = await site.run({ ...base, transport, fetchImpl: web({ docs: ['1.4'] }) });
  ok(w.length === 1 && /does not know privacy 1\.5/.test(w[0]), 'a text the database does not know is noticed');
  const aged = (h) => async (url, o) => (/backup_age/.test(url) ? { ok: h !== 404, status: h === 404 ? 404 : 200, json: async () => h } : web()(url, o));
  w = await site.run({ ...base, transport, fetchImpl: aged(74) });
  ok(w.length === 1 && /no new backup for 3 days/.test(w[0]), 'a backup that stopped is noticed');
  ok(!(await site.run({ ...base, transport, fetchImpl: aged(26) })).length && !(await site.run({ ...base, transport, fetchImpl: aged(404) })).length, 'a fresh one, or one not switched on yet, is no alarm');
  const well = { timers: [], emails_failed: 0, emails_stuck: 0, signups: 9, signups_confirmed: 5, email_start_refused: 0 };
  const sick = (o) => async (url, q) => (/system_health/.test(url) ? { ok: true, status: 200, json: async () => ({ ...well, ...o }) } : web()(url, q));
  ok(!(await site.run({ ...base, transport, fetchImpl: sick({}) })).length, 'timers and emails work: no alarm');
  w = await site.run({ ...base, transport, fetchImpl: sick({ timers: [{ timer: 'oc-team-reminders', why: 'failing or stopped' }], emails_stuck: 3, signups: 5, signups_confirmed: 0, email_start_refused: 2 }) });
  ok(w.length === 4 && /emails to captains and organisers stopped/.test(w[0]), 'a stopped timer, stuck emails, sign-ups nobody can confirm and a refused key are all told');
  const fresh = { files: [['/js/config.js', 'NEW']], changedAt: Date.now() - 5 * 36e5 };
  const live = (t) => async (url, q) => { const r = await web()(url, q); return /config\.js/.test(url) ? { ...r, text: async () => t } : r; };
  const look = (t, o = {}) => site.check({ ...base, ...fresh, ...o, site: 'https://x.test', dbUrl: 'https://example.supabase.co', key: 'k', repo: null, fetchImpl: live(t) });
  ok((await look('SITE_CONFIG old')).some((x) => /newest version/.test(x)), 'a live site that stayed old is noticed');
  ok(!(await look('SITE_CONFIG old', { changedAt: Date.now() })).some((x) => /newest version/.test(x)), 'but not in the first two hours after a change');
  // the alarm cannot be emailed: one note on GitHub, without anything private
  const notes = []; const noMail = { sendMail: async () => { throw Object.assign(new Error('no'), { responseCode: 535 }); } };
  const hub = (open) => async (url, q = {}) => (/\/issues/.test(url) ? (q.method === 'POST' ? (notes.push(q.body), { ok: true }) : { ok: true, json: async () => open }) : web({ '/pages/register.html': 200 })(url, q));
  process.env.GITHUB_REPOSITORY = 'a/b';
  await site.run({ ...base, transport: noMail, fetchImpl: hub([]) }); await site.run({ ...base, transport: noMail, fetchImpl: hub([{ title: 'The website cannot send emails' }]) });
  ok(notes.length === 1 && !/example|sender/.test(notes[0]), 'when Gmail refuses, one note on GitHub instead, never twice and with no address');
  process.env.ONLY_IF_OPEN = 'true';
  const ev = (rows) => async (url, q) => (/events\?select=status/.test(url) ? { ok: true, json: async () => rows } : web({ '/pages/register.html': 200 })(url, q));
  ok(!(await site.run({ ...base, transport, fetchImpl: ev([]) })).length && (await site.run({ ...base, transport, fetchImpl: ev([{ status: 'open' }]) })).length === 1, 'the extra rounds work only while a tournament is open');
  delete process.env.ONLY_IF_OPEN;
}

console.log('Nightly backup');
{
  const { run: backup, removeOld } = await import('./backup.mjs');
  const LOCKED = '-----BEGIN PGP MESSAGE-----\n\nabc\n=x\n-----END PGP MESSAGE-----\n';
  const go = async (o = {}) => {
    const mails = [], logs = [], done = [];
    const fetchImpl = async (url, q) => { if (/backup_done/.test(url)) { done.push(JSON.parse(q.body)); return { ok: true, status: 204 }; }
      return { ok: !o.status, status: o.status || 200, json: async () => o.file ?? LOCKED }; };
    const transport = { sendMail: async (m) => { if (o.mailFails) throw new Error('no'); mails.push(m); } };
    let error = null; try { await backup({ fetchImpl, transport, pause: 0, now: new Date('2027-01-01T20:41:00Z'), log: (l) => logs.push(l), clean: async () => { if (o.cleanFails) throw new Error('x'); return 1; } }); } catch (e) { error = e; }
    return { mails, logs, done, error };
  };
  let b = await go();
  ok(b.mails.length === 1 && b.mails[0].to.address === 'sender@example.com' && b.mails[0].attachments[0].filename === 'obsidian-cup-backup-2027-01-02.asc' && b.done.length === 1, 'the locked copy goes to our own mailbox only, with the Dhaka date');
  ok(!b.logs.join().includes('abc') && !b.logs.join().includes('@'), 'nothing of it in the public log');
  b = await go({ file: '{"tables":{}}' }); ok(b.error && !b.mails.length, 'a copy that is not locked is never sent');
  b = await go({ status: 500 }); ok(b.error && !b.done.length, 'no copy: the job fails');
  b = await go({ status: 404 }); ok(!b.error && !b.mails.length, 'not switched on yet: quiet');
  b = await go({ mailFails: true }); ok(b.error && !b.done.length, 'not delivered: not counted as a backup');
  b = await go({ cleanFails: true }); ok(!b.error && b.done.length === 1, 'trouble with removing old copies is no alarm');

  // a pretend Gmail mailbox, answering in small pieces
  const { Duplex } = await import('node:stream');
  const box = (found, { login = 'OK' } = {}) => { const said = []; let sel = '';
    const s = new Duplex({ read() {}, write(d, _, cb) { const line = String(d).trim(); said.push(line); const tag = line.split(' ')[0]; let r = '';
      if (/LIST/.test(line)) r = '* LIST (\\HasNoChildren) "/" "INBOX"\r\n* LIST (\\HasNoChildren \\All) "/" "[Gmail]/All Mail"\r\n* LIST (\\HasNoChildren \\Trash) "/" "[Gmail]/Bin"\r\n';
      if (/ SELECT /.test(line)) sel = line;
      if (/SEARCH/.test(line)) r = `* SEARCH${(/All Mail/.test(sel) ? found.all : found.bin).map((x) => ' ' + x).join('')}\r\n`;
      for (const c of `${r}${tag} ${/LOGIN/.test(line) ? login : 'OK'} done\r\n`.match(/[\s\S]{1,9}/g)) s.push(c); cb(); } });
    s.setTimeout = () => {}; s.push('* OK Gimap ready\r\n'); return { s, said }; };
  let g = box({ all: [7, 9], bin: [3] });
  ok(await removeOld({ user: 'sender@example.com', pass: 'ab cd', connect: () => g.s }) === 2, 'old copies are found');
  ok(g.said.some((x) => /UID STORE 7,9 \+X-GM-LABELS \(\\Trash\)/.test(x)) && g.said.some((x) => /UID EXPUNGE 3$/.test(x)), 'they go to the bin, and from the bin for good');
  ok(g.said.filter((x) => /SEARCH/.test(x)).every((x) => /from:sender@example\.com to:sender@example\.com subject:\\"Obsidian Cup backup\\" has:attachment older_than:14d/.test(x)), 'only our own backup emails older than 14 days are looked for');
  g = box({ all: [], bin: [] }); await removeOld({ user: 'a', pass: 'b', connect: () => g.s });
  ok(!g.said.some((x) => /STORE|EXPUNGE/.test(x)), 'nothing old: nothing is touched');
  g = box({ all: [1], bin: [1] }, { login: 'NO' }); let err = ''; try { await removeOld({ user: 'a', pass: 'topsecret', connect: () => g.s }); } catch (e) { err = e.message; }
  ok(/LOGIN/.test(err) && !/topsecret/.test(err), 'a refused login never shows the password');
}

console.log('Addresses');
ok(w.sentMail.every((m) => m.from.address === 'sender@example.com'), 'players get mail from our plain address');
{
  const { plainAddress } = await import('./send-emails.mjs');
  ok(plainAddress('rina.akter+cup@example.com') && plainAddress('a@sub.example.co.uk'), 'ordinary addresses are accepted');
  for (const bad of ['a@example.com, b@evil.test', 'Rina <a@example.com>', '"a@evil.test"@example.com', 'a@example.com\nBcc: b@evil.test',
    'a(comment)@example.com', 'a@example', 'a@@example.com', ' a@example.com', '', null, 'a@example.com;b@evil.test']) {
    ok(!plainAddress(bad), `refused: ${JSON.stringify(bad)}`);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
