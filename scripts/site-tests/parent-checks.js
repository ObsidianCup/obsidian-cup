// Under-18 players (032), end to end on made-up people: parent's phone with the ID, the call, the approval.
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
    const c = await b.newContext({ viewport: { width: w, height: 850 }, deviceScaleFactor: 2 });
    await c.addInitScript(([l, s]) => { localStorage.setItem('oc_lang', l); window.__scn = s; }, [lang, scn]);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
    await c.route('**/js/config.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
    await c.route(/googletagmanager|challenges/, r => r.abort());
    if (sql) {
      await c.exposeFunction('__sql', async (n, a) => { const k = Object.keys(a), r = await run(who, aal, `select * from public.${n}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})`, k.map(x => a[x])); return r; });
      await c.exposeFunction('__parentRow', async () => ((await run(who, aal, 'select * from public.guardian_contacts where player_id = $1', [kid])).data || [])[0] || null);
    }
    const p = await c.newPage(); p.on('pageerror', e => say(false, 'page error', e.message)); p.on('dialog', d => d.accept()); return p;
  };
  const profile = { player_code: 'OC-SR427', legal_name: 'Sami Rahman', display_name: 'Sami', date_of_birth: dob, gender: 'male', phone: '+8801711000000', school: 'Test School', parent_ok_at: '2026-12-20T00:00:00Z', guardian_consent_at: null, sports: ['volleyball'], positions: { volleyball: ['setter'] }, avatar_version: 1, photo_ok: true };
  const account = async (o = {}) => { const p = await open(kid, { ...o, scn: { profile: { ...profile, ...o.profile } } }); await p.goto(U + '/pages/account.html#profile'); await p.waitForSelector('[data-view="app"]:not([hidden])'); await p.waitForTimeout(400); return p; };
  for (const [lang, w] of [['en', 375], ['bn', 375], ['en', 1280], ['bn', 1280]]) {
    const p = await account({ lang, w });
    say(await p.isVisible('#paName') && await p.isVisible('#idType') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang} ${w}: the ID form opens with the parent's two boxes, no sideways scroll`);
    await p.addStyleTag({ content: '.acctx-tabs { visibility: hidden }' });   // the phone tab bar would cover the picture
    await p.locator('#idCard').screenshot({ path: `${OUT}/id-${lang}-${w}.png` });
    if (w !== 375 || lang !== 'en') await p.context().close();
    else global.kidPage = p;
  }
  const p = global.kidPage;
  await p.click('#idSend'); say(await p.evaluate(() => document.activeElement.id) === 'paName' && /full name/.test(await p.textContent('[data-iderr=paName]')), 'empty: the first missing box is named and gets the focus');
  await p.fill('#paName', 'Rahima Begum'); await p.fill('#paPhone', '০১৭১১০০০০০০'); await p.selectOption('#idType', 'passport'); await p.fill('#idNumber', 'T7654321');
  const pic = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('#idFile1', { name: 'id.png', mimeType: 'image/png', buffer: pic });
  await p.click('#idSend'); say(/own number/.test(await p.textContent('[data-iderr=paPhone]')), "the player's own number is refused");
  await p.fill('#paPhone', '01999 888777'); await p.click('#idSend'); await p.waitForTimeout(900);
  say(/will call Rahima Begum first/.test(await p.textContent('#idState')), 'sent: the player is told who will be called', await p.textContent('#idCard'));
  await p.locator('#idCard').screenshot({ path: OUT + '/id-sent.png' });

  const a = await open(adm, { aal: 'aal2', w: 1280, scn: { admin: true, players: [{ ...profile, id: kid, email: 'kid@example.com', created_at: '2026-12-01T00:00:00Z' }] } });
  await a.goto(U + '/pages/admin.html'); await a.waitForSelector('.adm-parent [data-pa=yes]');
  say(/Rahima Begum · \+8801999888777/.test(await a.textContent('.adm-parent')), 'the organiser sees the parent beside the ID');
  await a.locator('.adm-qitem').first().screenshot({ path: OUT + '/organiser.png' });
  await a.click('.adm-qitem [data-q=approve]'); await a.waitForTimeout(400);
  say(/Call the parent first/.test(await a.textContent('.adm-qmsg')), 'the ID cannot be approved before the call', await a.textContent('.adm-qmsg'));
  await a.click('[data-pa=yes]'); await a.waitForSelector('.adm-parent .acct-msg-ok'); await a.click('.adm-qitem [data-q=approve]'); await a.waitForTimeout(600);
  say((await db.query('select verified_at v, guardian_consent_at g from public.profiles where id=$1', [kid])).rows.every(r => r.v && r.g), 'one press after the call, then it is approved');

  const young = await account({ profile: { date_of_birth: (new Date().getFullYear() - 11) + '-01-05' } }); say(/Players under 13/.test(await young.textContent('#idState')) && await young.locator('#idForm').isHidden(), 'under 13: told that a parent emails the organisers');
  const adult = await account({ profile: { date_of_birth: '2000-01-01' } }); say(await adult.locator('#idParent').isHidden() && await adult.isVisible('#idType'), 'an adult sees no parent boxes');
  const old = await account({ sql: false }); say(await old.locator('#idForm').isHidden(), 'before 032 is run the page works as it does today');
  console.log('failures', bad); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
