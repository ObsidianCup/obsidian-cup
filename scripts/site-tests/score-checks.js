// Courtside scoring (046) end to end on made-up people: the real database rules in an in-memory Postgres, real phones' screens.
// Run: PGLITE=/folder/with/pglite node scripts/site-tests/score-checks.js /tmp/oc-shots [part]   (site on localhost:8765; no part = all, one after another)
// Parts: pages-en, pages-bn, duo, captains
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const { createRequire } = require('module');
const OUT = process.argv[2] || '/tmp/oc-shots', PART = process.argv[3] || '', ROOT = path.join(__dirname, '../..'), U = 'http://localhost:8765';
const { PGlite } = createRequire(path.join(process.env.PGLITE || process.cwd(), 'x.js'))('@electric-sql/pglite');
let bad = 0; const say = (ok, m, x) => { console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : JSON.stringify(x ?? '')); if (!ok) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms)), want = p => !PART || PART === p;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const db = new PGlite();
  await db.exec(fs.readFileSync(ROOT + '/supabase/tests/rls_test.mjs', 'utf8').match(/await db\.exec\(`\n([\s\S]*?)`\);/)[1]);
  for (const f of fs.readdirSync(ROOT + '/supabase/migrations').sort()) await db.exec(fs.readFileSync(ROOT + '/supabase/migrations/' + f, 'utf8'));
  const one = async (q, a) => (await db.query(q, a)).rows[0];
  const user = async (e, name) => { const id = (await one(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [e])).id; await db.query(`update public.profiles set legal_name = $2 where id = $1`, [id, name]); return id; };
  const ORG = await user('obsidiancup.official@gmail.com', 'Organiser'), HELP = await user('helper@example.com', 'Mim Akter'), NEW = await user('new@example.com', 'New Person');
  const ev = (await one(`insert into public.events (slug, name, sport, status, starts_on, ends_on) values ('test-cup', 'Test Cup', 'volleyball', 'closed', current_date, current_date + 2) returning id`)).id;
  const cat = (await one(`insert into public.event_categories (event_id, name, special_role, max_special) values ($1, 'Boys', 'libero', 2) returning id`, [ev])).id;
  const NAMES = [['Md. Arif Hossain', 'Sajid Khan', 'Tuhin Ahmed', 'Rafi Islam', 'Nabil Rahman', 'Imran Ali', 'Shuvo Das', 'Mitul Roy', 'Fahad Noor', 'Rafi Chowdhury'], ['Palash Saha', 'Zahid Hasan', 'Asif Iqbal', 'Hridoy Barua', 'Kamal Uddin', 'Sakib Mia', 'Tariq Aziz', 'Nayeem Sarker', 'Rakib Molla']], T = [], P = [[], []];
  for (const s of [0, 1]) {
    for (const [i, n] of NAMES[s].entries()) P[s].push(await user(`p${s}${i}@example.com`, n));
    T.push((await one(`insert into public.teams (category_id, event_id, name, captain_id, vice_id, join_code, status, paid_at) values ($1, $2, $3, $4, $5, $6, 'confirmed', now()) returning id`, [cat, ev, ['Meghna Spikers', 'Red Kites'][s], P[s][0], P[s][1], 'T-SCRE' + (s ? 'BB' : 'AA')])).id);
    for (const [i, id] of P[s].entries()) await db.query(`insert into public.team_members (team_id, player_id, event_id, status, jersey_number, special) values ($1, $2, $3, 'approved', $4, $5)`, [T[s], id, ev, s === 0 && i === 9 ? null : [1, 3, 4, 6, 7, 8, 10, 2, 9, 11][i], i === 7]);
  }
  let line = Promise.resolve(); const off = new Set(), log = [];
  const run = (who, aal, sql, params) => line = line.then(async () => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [who, JSON.stringify({ sub: who, aal })]);
    await db.exec('set role authenticated');
    try { return { data: (await db.query(sql, params)).rows, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } finally { await db.exec('reset role'); }
  });
  const b = await chromium.launch();
  // the page talks to this stand-in with the same calls as supabase-js; the answers come from the real rules above
  const client = `window.supabase={createClient:()=>{const u=window.__me,call=async(k,a={})=>{if(window.__cut())return{data:null,error:{message:'Failed to fetch'}};return window.__sql(k,a)};
    const q=(k,a)=>{const p=()=>call(k,a);return{then:(x,y)=>p().then(x,y),abortSignal(){return this}}};
    const from=t=>{const o={then:(x,y)=>call('from:'+t,{}).then(x,y)};for(const m of['select','eq','neq','order'])o[m]=()=>o;return o};
    return{rpc:q,from,auth:{getSession:async()=>({data:{session:u?{user:{id:u}}:null}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:window.__aal}}),listFactors:async()=>({data:{totp:[{id:'f',status:'verified'}]}}),challengeAndVerify:async({code})=>code==='123456'?(window.__aal='aal2',window.__up(),{data:{}}):{error:{message:'no'}}}}}}};`;
  const open = async (name, who, { aal = 'aal1', lang = 'en', w = 360, h = 660 } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' }); let lvl = aal;
    await c.addInitScript(([l, u, a, n]) => { if (!localStorage.oc_lang) localStorage.setItem('oc_lang', l); window.__me = u; window.__aal = a; window.__off = false; window.__cut = () => window.__off; }, [lang, who, aal, name]);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: client }));
    await c.exposeFunction('__up', () => { lvl = 'aal2'; });
    await c.exposeFunction('__sql', async (n, a) => {
      if (off.has(name)) return { data: null, error: { message: 'Failed to fetch' } };
      if (n === 'from:events') return run(who, lvl, `select e.id, e.name, e.starts_on, e.status, (select coalesce(json_agg(c), '[]') from public.event_categories c where c.event_id = e.id) event_categories, (select coalesce(json_agg(t), '[]') from public.teams t where t.event_id = e.id) teams from public.events e`, []);
      const k = Object.keys(a), r = await run(who, lvl, `select public.${n}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) x`, k.map(x => a[x] !== null && typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x]));
      if (r.error && !/not_allowed|match_|score_code|jersey/.test(r.error.message)) log.push(n + ': ' + r.error.message);
      return r.error ? r : { data: r.data[0].x, error: null };
    });
    const p = await c.newPage(); (global.PG = global.PG || []).push(p); p.setDefaultTimeout(5000); p.on('pageerror', e => say(false, name + ' page error', e.message)); p.nm = name; await p.goto(U + '/pages/score.html'); return p;
  };
  const shot = async (p, n) => { await wait(760); await p.screenshot({ path: `${OUT}/score-${n}.png` }); };
  const look = async (p, n) => { const r = await p.evaluate(() => ({ side: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button,a.go,input,select')].filter(e => e.offsetParent && !e.classList.contains('gh') && (e.offsetHeight < 44 || e.offsetWidth < 40)).map(e => e.textContent || e.id), cut: [...document.querySelectorAll('.pl span,.bg b,.un span,.nv button,.jb')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), odd: /undefined|\{\w\}|NaN|\bnull\b|\[object/.test(document.body.innerText) })); say(!(r.side > 0 || r.small.length || r.cut.length || r.odd), `${n}: fits, thumb-sized, nothing cut`, r); };
  const S = p => p.evaluate(() => __s.state()), sc = async p => { const m = await S(p); return m.set.n + ': ' + m.set.score.join('-'); };
  const drag = async (p, from, to) => { const a = await p.locator(from).first().boundingBox(), c = await p.locator(to).first().boundingBox(); await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 30, a.y - 10, { steps: 3 }); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 6 }); if (p.pic) { await p.screenshot({ path: `${OUT}/score-${p.pic}.png` }); p.pic = null; } await p.mouse.up(); await wait(450); };
  const six = async p => { for (let i = 0; i < 6; i++) await p.locator('[data-l]').first().click(); await p.click('[data-a=line]'); };
  const make = async o => { await o.click('[data-ed=""]'); await o.waitForSelector('[data-m=a]'); await o.selectOption('[data-m=a]', T[0]); await o.selectOption('[data-m=b]', T[1]); await o.fill('[data-m=court]', 'Court 1'); await o.fill('[data-m=label]', 'Group A'); await o.fill('[data-m=at]', new Date(Date.now() + 216e5).toISOString().slice(0, 16)); };
  const lock = async o => { for (const x of [0, 1]) { await o.click(`[data-ck="${x}"]`); await o.click('[data-ok]'); } };
  const role = async (p, r, n) => { if (n) await p.fill('#nm', n); await p.click(`[data-job=${r}]`); };

  for (const lang of ['en', 'bn']) if (want('pages-' + lang)) for (const w of [320, 360]) {
    const X = n => `${lang}-${n}`, pic = async (p, n) => w === 360 ? shot(p, X(n)) : 0, L = `${lang} ${w} `;
    await db.query(`update public.matches set removed_at = now()`);
    const none = await open('none', null, { lang, w }); await none.waitForSelector('a.go'); await look(none, L + 'log in first'); await none.context().close();
    const o = await open('org', ORG, { lang, w }); await o.waitForSelector('#mc'); await o.fill('#mc', '000000'); await o.click('form .go'); await o.waitForSelector('.nt'); await look(o, L + 'two-step code'); await o.fill('#mc', '123456'); await o.click('form .go');
    await o.waitForSelector('[data-ed=""]'); await make(o); await look(o, L + 'new match'); await pic(o, 'new'); await o.click('[data-a=mksave]'); await o.waitForSelector('[data-open]'); await look(o, L + 'list'); await pic(o, 'list');
    await o.click('[data-a=helpers]'); await o.click('[data-hc]'); await o.waitForSelector('.cd'); await look(o, L + 'helpers'); await pic(o, 'helpers'); await o.click('[data-a=list]');
    await o.click('[data-open]'); await look(o, L + 'job'); await role(o, 'all', 'Nadia'); await o.waitForSelector('[data-ros]'); await wait(200); await look(o, L + 'line-ups'); await pic(o, 'lineups');
    await o.click('[data-ros="0"]'); await o.waitForSelector('[data-rn]'); await look(o, L + 'team list'); await pic(o, 'teamlist');
    const at = await o.locator('[data-rn]').count() - 1; await o.locator('[data-rn]').nth(at).fill('6'); await o.click('[data-a=rsave]'); say(/6|৬/.test(await o.textContent('.nt')), L + 'a number used twice is named'); await o.locator('[data-rn]').nth(at).fill(lang === 'bn' ? '১১' : '11'); await o.click('[data-a=rsave]'); await o.waitForFunction(() => __s.teams()[0].p[11]);
    say(await o.evaluate(() => __s.teams()[0].p[11] === 'Rafi C' && __s.teams()[0].p[6] === 'Rafi I' && __s.teams()[0].p[1] === 'Arif'), L + 'two Rafis get an initial, Md. is left out');
    await o.click('[data-en="0"]'); await look(o, L + 'line-up empty'); if (w === 360 && lang === 'en') o.pic = 'en-dragging'; await drag(o, '[data-l="7"]', '[data-slot="0"]'); await pic(o, 'lineup'); await o.click('[data-a=lagain]'); await six(o); await o.click('[data-en="1"]'); await six(o); await lock(o); await o.click('[data-sv="0"]');
    for (const [i, h] of [[1, 2], [3, 3], [4, 1], [9, 1], [0, 2]]) { await wait(650); await o.locator('.pl[data-p]').nth(i).click(); if (i === 4) { await look(o, L + 'player sheet'); await pic(o, 'sheet'); } await o.locator('dialog [data-h]').nth(Math.min(h, await o.locator('dialog [data-h]').count()) - 1).click(); }
    await look(o, L + 'scoring'); await pic(o, 'all'); for (const i of [1, 2, 3]) { await o.click(`[data-tab="${i}"]`); await look(o, L + 'tab ' + i); await pic(o, 'tab' + i); }
    await o.click(`[data-ed]`); await o.waitForSelector('[data-a=del]'); await look(o, L + 'change the match'); await o.context().close();
    const c = await open('cap', P[1][0], { lang, w }); await c.waitForSelector('[data-open]'); await look(c, L + 'captain list'); await c.click('[data-open]'); await wait(300); await look(c, L + 'captain'); await c.context().close();
  }

  if (want('duo')) {
    const o = await open('score', ORG, { aal: 'aal2' }); await make(o); await o.click('[data-a=mksave]'); await o.waitForSelector('[data-open]');
    await o.click('[data-a=helpers]'); await o.click('[data-hc]'); await o.waitForSelector('.cd'); const code = await o.textContent('.cd'); await o.click('[data-a=list]'); await o.click('[data-open]'); await role(o, 'score', 'Rafi'); for (const x of [0, 1]) { await o.click(`[data-en="${x}"]`); await six(o); } await lock(o); await o.click('[data-sv="1"]');
    const q = await open('play', HELP); await q.fill('#jc', 'S-AAAAAAAA'); await q.click('form .go'); await q.waitForSelector('.nt'); say(/does not work/.test(await q.textContent('.nt')), 'a wrong helper code is refused'); await q.fill('#jc', code.toLowerCase()); await q.click('form .go'); await q.waitForSelector('[data-open]'); await q.click('[data-open]'); await role(q, 'players', 'Mim'); await q.waitForSelector('.ct');
    const place = p => p.evaluate(() => { const b = document.querySelector('.ct [data-who="0,1"]').getBoundingClientRect(); return [b.left, b.top]; });
    const was = await place(o); await o.click('[data-one="0"]'); const mid = await place(o); await wait(900); const now = await place(o); say(Math.hypot(was[0] - mid[0], was[1] - mid[1]) < 25 && Math.hypot(was[0] - now[0], was[1] - now[1]) > 40, 'the team rotates: a player is seen walking from the old place to the new one', [was, mid, now]);
    await o.evaluate(() => { let n = 0; document.querySelector('[data-one="1"]').click(); const t = setInterval(() => { if (++n > 3) clearInterval(t); }, 100); }); await wait(250); await o.screenshot({ path: OUT + '/score-rotating.png' }); await wait(2300); say(await sc(q) === '1: 1-1', 'the other phone follows by itself', await sc(q));
    await q.locator('.pl[data-w^="0,"]').first().click(); if (await q.$('dialog[open]')) await q.click('dialog .hw button'); await wait(2500); say(Object.values((await S(o)).stats[0]).length === 1, 'who ended the rally comes from the second phone');
    await shot(q, 'players'); await shot(o, 'score'); await look(o, 'score phone'); await look(q, 'players phone');
    const sides = p => p.evaluate(() => [...document.querySelectorAll('.bg')].map(e => e.dataset.who).join() + ' ' + document.querySelector('.ct [data-who]').dataset.who[0]); const sideO = await sides(o), sideQ = await sides(q), pts = await sc(o); await o.click('[data-a=flip]');
    say(sideO === 't0,t1 0' && await sides(o) === 't1,t0 1' && await sides(q) === sideQ && await sc(o) === pts, 'swap sides: score and court change places on this phone only, the points stay', [sideO, await sides(o), await sides(q)]); await wait(250); await o.screenshot({ path: OUT + '/score-swapping.png' }); await shot(o, 'swapped'); await look(o, 'swapped'); await q.click('[data-a=flip]'); say(await sides(q) === 't1,t0 1', 'the players phone can swap too'); await look(q, 'players swapped'); await shot(q, 'swapped-players');
    await o.click('[data-one="1"]'); await wait(700); say((await S(o)).set.score[1] === 2, 'after a swap the tapped team still gets the point'); await o.click('[data-a=undo]'); await wait(2500); await o.click('[data-a=flip]'); await q.click('[data-a=flip]');
    // lost signal on one phone: both go on
    await q.click('.jb'); await role(q, 'all'); off.add('score'); for (const s of [1, 1, 0]) { await wait(650); await o.click(`[data-one="${s}"]`); } for (const s of [1, 1, 1]) { await wait(650); await q.click(`[data-one="${s}"]`); if (await q.$('dialog[open] [data-new]')) await q.click('[data-new]'); }
    await wait(1500); say(/kept on this phone/.test(await o.textContent('.nt')), 'without signal the phone says that every tap is kept'); await shot(o, 'nosignal'); const apart = [await sc(o), await sc(q)];
    const n0 = await o.evaluate(() => __s.out()); await o.reload(); off.delete('score'); await o.waitForSelector('[data-open]'); await o.click('[data-open]'); await wait(4500); say(n0 > 0 && await sc(o) === await sc(q) && apart[0] !== apart[1], 'closed and opened again, signal back: nothing lost, both the same', [n0, apart, await sc(o), await sc(q)]);
    say(!!await o.$('[data-cl]') && !!await q.$('[data-cl]'), 'where the two phones do not agree, both are asked'); await shot(q, 'clash'); await o.click('[data-cl$=",1"]'); await wait(2600); say(!await q.$('[data-cl]') && await sc(o) === await sc(q), 'one answer settles it on both', [await sc(o), await sc(q)]);
    await wait(6200); await o.click('[data-one="0"]'); await wait(2500); await q.click('[data-one="0"]'); say(/just gave/.test(await q.textContent('dialog')), 'the same rally tapped on the second phone: it asks first'); await shot(q, 'dup'); await q.click('dialog [data-a=close]');
    await q.click('[data-a=undo]'); say(/Rafi/.test(await q.textContent('dialog')), 'taking back somebody else\'s tap asks first'); await q.click('[data-x]'); await wait(2600); say(await sc(o) === await sc(q), 'undo reaches both');
    // libero: on and off as often as needed, never one of the six
    const lib = async () => { for (const x of await q.locator('.ct [data-p^="0,"]').evaluateAll(l => l.map(e => e.dataset.p))) { await q.click(`[data-p="${x}"]`); const l = q.locator('dialog [data-lib]'); if (await l.count()) { await l.first().click(); return true; } await q.click('dialog [data-a=close]'); } return false; };
    let on = 0; for (let i = 0; i < 9 && on < 3; i++) { if (!(await S(q)).set.lib[0] && (on ? await q.$('#app [data-lib]').then(async e => e ? (await e.click(), 1) : 0) : await lib())) { on++; await shot(q, 'libero' + on); } await wait(650); await o.click(`[data-one="${i % 2 ? 1 : 0}"]`); await wait(2300); } let m = await S(q); say(on >= 2 && m.set.subs[0].length === 0, 'the libero came on ' + on + ' times, 0 of 6 substitutions used', [on, m.set.lib, m.set.subs]);
    // shorter set in the middle of a match, then the end
    await o.click('[data-tab="3"]'); await shot(o, 'settings'); await o.click('[data-r="goal,15"]'); await o.click('[data-g="0"]'); await wait(2600); say((await S(q)).f.goal === 15, 'shortened to 15 on both phones');
    for (let i = 0; i < 70 && !(await S(o)).over; i++) { if (await o.$('[data-a=both]')) await o.click('[data-a=both]'); await wait(610); if (await o.$('[data-one="1"]')) await o.click('[data-one="1"]'); } await wait(2600); say(await o.textContent('h1') === await q.textContent('h1') && /won the match/.test(await q.textContent('h1')), 'the match ends on both', [await o.textContent('h1'), await q.textContent('h1')]);
    const res = (await one(`select res from public.matches where removed_at is null order by created_at desc limit 1`)).res; say(/^\d+–\d+, \d+–\d+\|1$/.test(res), 'the result is saved: ' + res); await o.click('[data-a=list]'); await shot(o, 'finished');
    await q.context().close(); await o.context().close();
  }

  if (want('captains')) {
    const o = await open('org', ORG, { aal: 'aal2' }); await make(o); await o.click('[data-a=mksave]'); await o.waitForSelector('[data-open]'); await o.click('[data-open]'); await role(o, 'all', 'Rafi');
    const stranger = await open('new', NEW); await stranger.waitForSelector('#jc'); say(!await stranger.$('[data-open]'), 'somebody without a team sees no match'); await stranger.context().close();
    const a = await open('capA', P[0][0]), c = await open('capB', P[1][0]); for (const p of [a, c]) { await p.waitForSelector('[data-open]'); await p.click('[data-open]'); await p.waitForSelector('[data-qw]'); }
    await shot(a, 'captain'); await a.click('[data-qw="0,later"]'); await wait(2700); say(/before the set/.test(await o.textContent('.tl.k0')), 'the organiser sees "later"');
    await a.click('[data-en="0"]'); say(!await a.$('[data-l="2"]'), 'the libero is not offered for the start');
    await drag(a, '[data-l="7"]', '[data-slot="0"]'); await drag(a, '[data-l="1"]', '[data-slot="3"]'); a.pic = 'cap-dragging'; await drag(a, '[data-l="3"]', '[data-slot="1"]'); let l = await a.evaluate(() => __s.edit().six); say(JSON.stringify(l) === '[7,3,null,1,null,null]', 'players are dragged onto the court', l);
    await drag(a, '[data-slot="0"]', '[data-slot="1"]'); l = await a.evaluate(() => __s.edit().six); say(l[0] === 3 && l[1] === 7, 'dragged onto each other they change places', l); await drag(a, '[data-slot="3"]', '[data-pool]'); await drag(a, '[data-l="8"]', '[data-slot="1"]'); l = await a.evaluate(() => __s.edit().six); say(l[3] === null && l[1] === 8, 'dragged off the court, or replaced from the bench', l); await shot(a, 'cap-lineup');
    for (let i = 0; i < 4; i++) await a.locator('[data-l]').first().click(); l = await a.evaluate(() => __s.edit().six); say(l.every(x => x != null) && new Set(l).size === 6, 'tapping fills the free places', l); await a.click('[data-a=line]'); await wait(4500);
    say(!!await o.$('[data-ck="0"]'), 'the line-up arrives at the organiser'); say(!/Arif|Sajid|Nabil/.test(await c.textContent('#app')) && await c.evaluate(() => Object.keys(__s.teams()[0].p).length === 0 && !JSON.stringify(localStorage).includes('Sajid')), 'the other captain sees nothing of it, not even inside the phone');
    await c.click('[data-en="1"]'); await six(c); await wait(4500); await o.click('[data-ck="0"]'); await shot(o, 'check'); await o.click('[data-ok]'); await wait(4500); say(await c.evaluate(() => Object.keys(__s.teams()[0].p).length === 0), 'one locked line-up is still hidden');
    await o.click('[data-ck="1"]'); await o.click('[data-ok]'); await o.click('[data-sv="0"]'); await c.waitForSelector('.ct', { timeout: 9000 }); say(/Nabil|Imran/.test(await c.textContent('.ct')), 'both locked: both captains see the court'); await wait(300); await o.locator('[data-one="0"]').click(); await wait(4600); say(await sc(c) === '1: 1-0', 'and the score as it goes'); await shot(c, 'cap-live'); await look(c, 'captain live');
    // practice, and offline from the start
    await o.click('[data-a=list]'); await o.click('[data-a=prac]'); await o.waitForSelector('[data-job]'); await role(o, 'all'); await o.waitForSelector('[data-en="0"]'); say(/Practice A/.test(await o.textContent('#app')), 'a practice match opens at once');
    await o.click('[data-a=list]'); await o.waitForSelector('[data-rmv]'); await wait(300); const n = await o.locator('[data-rmv]').count(), card = o.locator('.lc', { hasText: 'Practice A' }); await look(o, 'list with delete'); await shot(o, 'list-delete'); await card.locator('[data-rmv]').click(); await shot(o, 'delete-sure'); await o.click('dialog [data-a=close]'); say(await o.locator('[data-rmv]').count() === n, 'delete asks first; cancel keeps the match');
    await card.locator('[data-rmv]').click(); await o.click('[data-a=delyes]'); await o.waitForFunction(k => document.querySelectorAll('[data-rmv]').length === k, n - 1); say(!(await one(`select 1 from public.matches where practice`)), 'deleted from the list, the other match stays'); await a.click('[data-a=list]'); await a.waitForSelector('[data-open]'); say(!await a.$('[data-rmv]'), 'a captain has no delete button');
    await o.click('[data-rmv]'); say(/history stays/.test(await o.textContent('dialog')), 'a match that is going on says what happens to its points'); await o.click('[data-a=delyes]'); await o.waitForFunction(() => !document.querySelector('[data-rmv]')); say(!!(await one(`select 1 from public.matches where removed_at is not null`)), 'a match that is still going on is deleted straight from the list');
    for (const p of [a, c, o]) await p.context().close();
  }
  say(!log.length, 'no unexpected database errors', log.slice(0, 5));
  await b.close(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
})().catch(async e => { console.log(e); for (const [i, p] of (global.PG || []).entries()) await p.screenshot({ path: OUT + '/fail-' + PART + i + '.png' }).catch(() => {}); process.exit(1); });
