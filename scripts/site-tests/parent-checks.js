// Under-18 players (032), end to end on made-up people: the tick and the parent's email with the ID, the approval, a parent's no.
// Run: PGLITE=/folder/with/pglite node scripts/site-tests/parent-checks.js /tmp/oc-shots   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const { createRequire } = require('module');
const OUT = process.argv[2] || '/tmp/oc-shots', ROOT = path.join(__dirname, '../..'), U = 'http://localhost:8765';
const { PGlite } = createRequire(path.join(process.env.PGLITE || process.cwd(), 'x.js'))('@electric-sql/pglite');
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
let bad = 0; const say = (ok, m, x) => { console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : JSON.stringify(x ?? '')); if (!ok) bad++; };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const db = new PGlite();
  await db.exec(fs.readFileSync(ROOT + '/supabase/tests/rls_test.mjs', 'utf8').match(/await db\.exec\(`\n([\s\S]*?)`\);/)[1]);
  for (const f of fs.readdirSync(ROOT + '/supabase/migrations').sort()) await db.exec(fs.readFileSync(ROOT + '/supabase/migrations/' + f, 'utf8'));
  const user = async e => (await db.query(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [e])).rows[0].id;
  const kid = await user('kid@example.com'), adm = await user('obsidiancup.official@gmail.com');
  const dob = (new Date().getFullYear() - 15) + '-01-05';
  await db.query(`update public.profiles set legal_name='Sami Rahman', date_of_birth=$2, gender='male', phone='+8801711000000', avatar_version=1 where id=$1`, [kid, dob]);
  let line = Promise.resolve();
  const run = (who, aal, sql, params) => line = line.then(async () => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [who, JSON.stringify({ sub: who, aal })]);
    await db.exec('set role authenticated');
    try { return { data: (await db.query(`select coalesce(json_agg(x), '[]') j from (${sql}) x`, params)).rows[0].j, error: null }; } catch (e) { return { data: null, error: { message: e.message, hint: e.hint } }; }
    finally { await db.exec('reset role'); }
  });
  const b = await chromium.launch();
  const open = async (who, { scn, lang = 'en', w = 375, aal = 'aal1', sql = true }) => {
    const c = await b.newContext({ viewport: { width: w, height: 1300 }, deviceScaleFactor: 2 });
    await c.addInitScript(([l, s]) => { localStorage.setItem('oc_lang', l); window.__scn = s; }, [lang, scn]);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
    await c.route('**/js/config.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
    await c.route(/googletagmanager|challenges/, r => r.abort());
    if (sql) {
      await c.exposeFunction('__sql', async (n, a) => { const k = Object.keys(a), r = await run(who, aal, `select * from public.${n}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})`, k.map(x => a[x])); return r; });
      await c.exposeFunction('__parentRow', async () => ((await run(who, aal, 'select * from public.parent_notices where player_id = $1 order by id desc limit 1', [kid])).data || [])[0] || null);
    }
    const p = await c.newPage(); p.on('pageerror', e => say(false, 'page error', e.message)); p.on('dialog', d => d.accept()); return p;
  };
  const profile = { player_code: 'OC-SR427', legal_name: 'Sami Rahman', display_name: 'Sami', date_of_birth: dob, gender: 'male', phone: '+8801711000000', school: 'Test School', parent_ok_at: '2026-12-20T00:00:00Z', guardian_consent_at: null, sports: ['volleyball'], positions: { volleyball: ['setter'] }, avatar_version: 1, photo_ok: true };
  const account = async (o = {}) => { const p = await open(kid, { ...o, scn: { profile: { ...profile, ...o.profile } } }); await p.goto(U + '/pages/account.html#profile'); await p.waitForSelector('[data-view="app"]:not([hidden])'); await p.waitForTimeout(400); return p; };
  for (const [lang, w] of [['en', 375], ['bn', 375], ['en', 1280], ['bn', 1280]]) {
    const p = await account({ lang, w });
    say(await p.isVisible('#paTick') && await p.isVisible('#paEmail') && await p.isVisible('#idType') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang} ${w}: the ID form opens with the tick and the parent's email, no sideways scroll`);
    await p.addStyleTag({ content: '.acctx-tabs { visibility: hidden }' });   // the phone tab bar would cover the picture
    await p.locator('#idCard').screenshot({ path: `${OUT}/id-${lang}-${w}.png` });
    if (w !== 375 || lang !== 'en') await p.context().close();
    else global.kidPage = p;
  }
  const p = global.kidPage;
  await p.click('#idSend'); say(await p.evaluate(() => document.activeElement.id) === 'paTick' && /Ask your parent/.test(await p.textContent('[data-iderr=paTick]')), 'empty: the tick is named first and gets the focus');
  await p.check('#paTick'); await p.fill('#paEmail', 'not an email'); await p.selectOption('#idType', 'passport');
  const pic = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('#idFile1', { name: 'id.png', mimeType: 'image/png', buffer: pic });
  await p.click('#idSend'); say(/Check this email/.test(await p.textContent('[data-iderr=paEmail]')), 'a wrong email is refused');
  await p.fill('#paEmail', 'Parent@Example.com'); await p.click('#idSend'); await p.waitForTimeout(900);
  const got = async () => (await db.query(`select n.parent_email e, n.ticked_at t, n.emailed_at s, p.guardian_consent_at g, p.verified_at v, (select count(*)::int from public.id_submissions where player_id = p.id) ids from public.profiles p left join public.parent_notices n on n.player_id = p.id where p.id = $1`, [kid])).rows;
  let g = await got(); say(g.length === 1 && g[0].e === 'parent@example.com' && g[0].t && g[0].g && g[0].ids === 1 && await p.locator('#idForm').isHidden(), 'sent: the tick, its time and the ID are saved', [g, await p.textContent('#idCard')]);

  const q = (await db.query(`select * from public.email_claim()`)).rows.find(r => r.template === 'parent_notice');
  say(q && q.to_email === 'parent@example.com', 'the email to the parent is ready to go');
  await db.query(`select public.email_done($1, true)`, [q.id]); say((await got())[0].s, 'the time it went out is kept');
  const { render } = await import(ROOT + '/scripts/email/templates.mjs');
  const cup = [{ id: 'x', name: 'Example Cup (sample)', sport: 'volleyball', starts_on: '2027-02-12', ends_on: '2027-02-14', venue: 'Example Gym, Dhaka' }];
  for (const [shot, lang, tournaments] of [['en', 'en', cup], ['bn', 'bn', cup], ['bare', 'en', []]]) { const e = await b.newPage({ viewport: { width: 600, height: 700 }, deviceScaleFactor: 2 }); await e.route('**/email-logo.png', r => r.fulfill({ path: ROOT + '/assets/email-logo.png' })); await e.setContent(render('parent_notice', lang, { ...q.data, tournaments }).html); await e.waitForTimeout(300); await e.screenshot({ path: `${OUT}/email-${shot}.png`, fullPage: true }); await e.close(); }

  const a = await open(adm, { aal: 'aal2', w: 1280, scn: { admin: true, players: [{ ...profile, id: kid, email: 'kid@example.com', created_at: '2026-12-01T00:00:00Z' }] } });
  await a.goto(U + '/pages/admin.html'); await a.waitForSelector('.adm-parent [data-pa]');
  say(/parent@example\.com/.test(await a.textContent('.adm-parent')) && /Player ticked: .*Email sent: /s.test(await a.textContent('.adm-parent')), 'the organiser sees the email and both times', await a.textContent('.adm-parent'));
  await a.locator('.adm-qitem').first().screenshot({ path: OUT + '/organiser.png' });
  await a.click('.adm-qitem [data-q=approve]'); await a.waitForTimeout(600);
  say((await got())[0].v, 'the ID can be approved straight away, no call');
  await db.query(`update public.profiles set verified_at = null where id = $1`, [kid]);
  await run(adm, 'aal2', `select public.admin_parent_answer($1, false)`, [kid]);
  const no = await account(); say(/do not agree/.test(await no.textContent('#idState')) && await no.locator('#idForm').isHidden() && !(await got())[0].g, 'a parent who says no: the player is told and cannot send an ID', await no.textContent('#idState'));

  const young = await account({ profile: { date_of_birth: (new Date().getFullYear() - 11) + '-01-05' } }); say(/under 13/.test(await young.textContent('#idState')) && await young.locator('#idForm').isHidden(), 'under 13: stays closed, as before');
  const adult = await account({ profile: { date_of_birth: '2000-01-01' } }); say(await adult.locator('#idParent').isHidden() && await adult.isVisible('#idType'), 'an adult sees no tick');
  // the ID was seen before (038): only the parent step is left, and it verifies the player
  await db.query(`delete from public.parent_notices where player_id = $1`, [kid]); await db.query(`update public.profiles set guardian_consent_at = null, verified_at = null where id = $1`, [kid]);
  const mark = await run(adm, 'aal2', `select public.admin_id_seen($1, 'Sami Rahman', $2, 'male') r`, [kid, dob]); say(mark.data && mark.data[0].r === 'parent', 'the organiser marks the ID as already seen', mark);
  for (const lang of ['bn', 'en']) {
    const s = await account({ lang, profile: { id_seen_at: '2026-12-28T00:00:00Z', avatar_version: 0 } });
    say(await s.isVisible('#paTick') && await s.locator('#idType').isHidden() && await s.locator('#idFile1').isHidden() && await s.isDisabled('#f_legal_name'), lang + ': no photo of the ID is asked for, only the parent step', await s.textContent('#idCard'));
    await s.addStyleTag({ content: '.acctx-tabs { visibility: hidden }' }); await s.locator('#idCard').screenshot({ path: `${OUT}/seen-kid-${lang}.png` });
    if (lang === 'en') { await s.check('#paTick'); await s.fill('#paEmail', 'parent2@example.com'); await s.click('#idSend'); await s.waitForTimeout(700);
      const n = (await got())[0]; say(n.g && n.v && n.ids === 0 && !/error/i.test(await s.innerHTML('#idMsg')), 'the parent step alone verifies the player', [n, await s.textContent('#idCard')]); }
  }
  const known = await account({ profile: { date_of_birth: '2000-01-01', id_seen_at: '2026-12-28T00:00:00Z', verified_at: '2026-12-28T00:00:00Z', avatar_version: 0 } });
  say(/already seen your ID.*Carry the ID.*profile photo/s.test(await known.textContent('#idState')) && await known.locator('#idForm').isHidden(), 'a known adult is told: verified, carry the ID, add a photo', await known.textContent('#idState'));
  const old = await account({ sql: false }); say(await old.locator('#idForm').isHidden(), 'before 032 is run the page works as it does today');
  console.log('failures', bad); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
