// Parent consent for under-18 players (032), end to end on made-up people.
// Run: PGLITE=/folder/with/pglite node scripts/site-tests/parent-checks.js /tmp/oc-shots   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const { createRequire } = require('module');
const OUT = process.argv[2] || '/tmp/oc-shots', ROOT = path.join(__dirname, '../..'), U = 'http://localhost:8765';
const { PGlite } = createRequire(path.join(process.env.PGLITE || process.cwd(), 'x.js'))('@electric-sql/pglite');
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
let bad = 0; const say = (ok, m, x) => { console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : JSON.stringify(x ?? '')); if (!ok) bad++; };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // ---- the real database rules ----
  const db = new PGlite();
  const sim = fs.readFileSync(ROOT + '/supabase/tests/rls_test.mjs', 'utf8').match(/await db\.exec\(`\n([\s\S]*?)`\);/)[1];
  await db.exec(sim);
  for (const f of fs.readdirSync(ROOT + '/supabase/migrations').sort()) await db.exec(fs.readFileSync(ROOT + '/supabase/migrations/' + f, 'utf8'));
  const user = async e => (await db.query(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [e])).rows[0].id;
  const kid = await user('kid@example.com'), adm = await user('obsidiancup.official@gmail.com');
  const birth = new Date().getFullYear() - 15;
  await db.query(`update public.profiles set legal_name = 'Sami Rahman', date_of_birth = $2, gender = 'male', phone = '+8801711000000' where id = $1`, [kid, birth + '-01-05']);
  let queue = Promise.resolve();
  const call = (who, aal, sql, params) => queue = queue.catch(() => {}).then(async () => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [who || '', who ? JSON.stringify({ sub: who, aal }) : '']);
    await db.exec('set role ' + (who ? 'authenticated' : 'anon'));
    try { return { data: (await db.query(sql, params)).rows, error: null }; } catch (e) { return { data: null, error: { message: e.message, hint: e.hint } }; }
    finally { await db.exec('reset role'); }
  });
  const rpc = (who, aal) => async (n, args) => {
    const k = Object.keys(args || {});
    const r = await call(who, aal, `select public.${n}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) v`, k.map(x => args[x]));
    return r.error ? r : { data: r.data[0].v, error: null };
  };

  const b = await chromium.launch();
  const open = async (who, { scn = {}, lang = 'en', w = 375, aal = 'aal1' } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: 850 }, deviceScaleFactor: 2 });
    await c.addInitScript(([l, s]) => { if (!localStorage.getItem('oc_lang')) localStorage.setItem('oc_lang', l); window.__scn = s; }, [lang, scn]);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
    await c.route('**/js/config.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
    await c.route(/googletagmanager|challenges/, r => r.abort());
    await c.exposeFunction('__guardian', rpc(who, aal));
    await c.exposeFunction('__guardianRows', async () => JSON.parse(JSON.stringify((await call(who, aal, 'select * from public.guardian_consents order by id desc', [])).data || [])));
    const p = await c.newPage(); p.on('pageerror', e => say(false, 'page error', e.message)); p.on('dialog', d => d.accept());
    return p;
  };
  const wide = async p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
  const profile = { player_code: 'OC-SR427', legal_name: 'Sami Rahman', display_name: 'Sami', date_of_birth: birth + '-01-05', gender: 'male', phone: '+8801711000000', school: 'Test School', parent_ok_at: '2026-12-20T00:00:00Z', guardian_consent_at: null, sports: ['volleyball'], positions: { volleyball: ['setter'] }, avatar_version: 1, photo_ok: true, media_feature: false };

  // ---- the player ----
  const kidPage = async (lang, w, extra) => { const p = await open(kid, { lang, w, scn: { profile: { ...profile, ...extra } } }); await p.goto(U + '/pages/account.html#profile'); await p.waitForSelector('#guardianCard:not([hidden])'); await p.waitForTimeout(300); return p; };
  let p = await kidPage('en', 375);
  say(/link in the box above/.test(await p.textContent('#idState')), 'the ID check points to the parent box');
  say(await p.evaluate(() => document.querySelector('#guardianCard').nextElementSibling.id) === 'idCard', 'the parent box sits right above the ID check');
  await p.locator('#guardianCard').screenshot({ path: OUT + '/player-1-start.png' });
  await p.click('[data-gc=make]'); await p.waitForSelector('#gcLink');
  const link = await p.inputValue('#gcLink');
  say(/^http:\/\/localhost:8765\/pages\/parent\.html#t=[0-9a-f]{32}$/.test(link), 'the player gets a private link', link);
  await p.locator('#guardianCard').screenshot({ path: OUT + '/player-2-link.png' });
  await p.locator('#f_media_feature').evaluate(e => { e.checked = true; e.dispatchEvent(new Event('change')); });
  say(!(await p.isChecked('#f_media_feature')), 'under 18: the player cannot switch on posts about themselves');
  const pBn = await kidPage('bn', 375); await pBn.waitForSelector('#gcLink');
  await pBn.locator('#guardianCard').screenshot({ path: OUT + '/player-2-link-bn.png' });

  // ---- the parent ----
  for (const [lang, w] of [['en', 375], ['bn', 375], ['en', 1280], ['bn', 1280]]) {
    const q = await open(null, { lang, w }); await q.goto(link); await q.waitForSelector('[data-gcview=form]:not([hidden])'); await q.waitForTimeout(400);
    say(await wide(q) <= 0, `parent page ${lang} ${w}: no sideways scroll`);
    const body = await q.innerText('main');
    say(!/\bgc[A-Z]\w+|undefined|\{name\}/.test(body), `parent page ${lang} ${w}: every line has its words`);
    say(!/Rahman|1711/.test(await q.content()), `parent page ${lang} ${w}: only the first name is shown`);
    if (lang === 'bn') say(!/[a-z]{4,} [a-z]{3,} [a-z]{3,}/.test(body), `parent page bn ${w}: no English left`, body.match(/.*[a-z]{4,} [a-z]{3,} [a-z]{3,}.*/g));
    await shot(q, `parent-${lang}-${w}`); await q.context().close();
  }
  // the words on the page are the words of the document
  for (const lang of ['en', 'bn']) {
    const q = await open(null, { lang }); await q.goto(link); await q.waitForSelector('[data-gcview=form]:not([hidden])'); await q.waitForTimeout(300);
    const md = fs.readFileSync(`${ROOT}/legal/${lang}/guardian-1.1.md`, 'utf8').replace(/\*\*/g, '');
    const lines = await q.$$eval('.gc-box .acct-check > span', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    say(lines.length === 8 && lines.every(l => md.includes(l)), `${lang}: the eight boxes say exactly what the saved document says`, lines.filter(l => !md.includes(l)));
    await q.context().close();
  }
  const q = await open(null, { lang: 'bn' }); await q.goto(link); await q.waitForSelector('[data-gcview=form]:not([hidden])');
  await q.click('#gcSubmit'); await q.waitForTimeout(200);
  say(await q.evaluate(() => document.activeElement.id) === 'gcName' && (await q.$$eval('.gc-page .acct-err', e => e.filter(x => x.textContent).length)) === 11, 'an empty form: every missing thing is named, focus on the first');
  await shot(q, 'parent-errors-bn');
  await q.fill('#gcName', 'Rahima Begum'); await q.selectOption('#gcRel', 'mother'); await q.fill('#gcPhone', '০১৭১১০০০০০০'); await q.fill('#gcYear', String(birth - 1));
  for (const k of ['account', 'taking_part', 'health', 'emergency', 'coverage', 'contact', 'authority']) await q.check('#gcB_' + k);
  await q.click('[data-gclang=en]'); await q.waitForTimeout(300);
  say(await q.inputValue('#gcName') === 'Rahima Begum' && await q.isChecked('#gcB_health'), 'changing the language keeps what was filled in');
  await q.click('#gcSubmit'); await q.waitForTimeout(400);
  say(/does not match/.test(await q.textContent('#gcYearErr')), 'a wrong year of birth is refused');
  await q.fill('#gcYear', String(birth).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d])); await q.click('#gcSubmit'); await q.waitForTimeout(400);
  say(/own number/.test(await q.textContent('#gcPhoneErr')), "the player's own number is refused, also in Bangla digits");
  await q.fill('#gcPhone', '01999 888777'); await q.click('#gcSubmit'); await q.waitForSelector('[data-gcview=message]:not([hidden])');
  say(/saved/.test(await q.textContent('#gcMsgTitle')), 'the parent agrees'); await shot(q, 'parent-done');
  await q.reload(); await q.waitForSelector('[data-gcview=message]:not([hidden])');
  say(/no longer works/.test(await q.textContent('#gcMsgTitle')), 'the link works once'); await shot(q, 'parent-closed');

  // ---- back to the player, whose page is still open ----
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(500);
  say(/Rahima Begum agreed/.test(await p.textContent('#gcState')), 'the player sees it when they come back to the page');
  say(await p.isVisible('#idForm'), 'and the ID form is open now');
  await p.locator('#guardianCard').screenshot({ path: OUT + '/player-3-agreed.png' });

  // ---- the organiser ----
  const players = [{ ...profile, id: kid, email: 'kid@example.com', guardian_consent_at: new Date().toISOString(), created_at: '2026-12-01T00:00:00Z' }];
  const a = await open(adm, { aal: 'aal2', w: 1280, scn: { admin: true, players } }); await a.goto(U + '/pages/admin.html'); await a.waitForSelector('#admApp:not([hidden])'); await a.waitForTimeout(600);
  await a.locator('[data-look]').first().click(); await a.waitForSelector('#gcCalled');
  const txt = await a.textContent('#admLookParent');
  say(/Rahima Begum \(Mother\)/.test(txt) && /\+8801999888777/.test(txt), 'the organiser sees who agreed and their phone', txt);
  await a.click('#gcCalled'); await a.waitForTimeout(400);
  say(/Confirmed on/.test(await a.textContent('#admLookParent')), 'the organiser notes the phone call');
  await a.locator('#admLookParent').screenshot({ path: OUT + '/organiser.png' });
  await a.click('#gcWithdraw'); await a.waitForTimeout(800);
  say((await db.query('select guardian_consent_at g from public.profiles where id = $1', [kid])).rows[0].g === null, 'the organiser can withdraw the consent');

  // ---- "not my child", an adult, and a database without 032 ----
  const l2 = (await rpc(kid, 'aal1')('make_guardian_link')).data.token;
  const n = await open(null); await n.goto(U + '/pages/parent.html#t=' + l2); await n.waitForSelector('[data-gcview=form]:not([hidden])'); await n.click('[data-gcno=not_mine]'); await n.waitForSelector('[data-gcview=message]:not([hidden])');
  const p2 = await kidPage('en', 375); say(/not their child/.test(await p2.textContent('#gcState')), '"not my child" reaches the player');
  const g = await open(kid, { scn: { profile: { ...profile, date_of_birth: '2000-01-01' } } }); await g.goto(U + '/pages/account.html#profile'); await g.waitForSelector('[data-view="app"]:not([hidden])'); await g.waitForTimeout(300);
  say(await g.locator('#guardianCard').isHidden(), 'an adult does not see the box');
  const x = await open(kid, { scn: { profile } }); await x.addInitScript(() => { window.__guardian = undefined; }); await x.goto(U + '/pages/account.html#profile'); await x.waitForSelector('[data-view="app"]:not([hidden])'); await x.waitForTimeout(300);
  say(await x.locator('#guardianCard').isHidden(), 'before 032 is run the account page still works, without the box');
  console.log('failures', bad); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
