// My account -> Team: the team dashboard. Captain, vice captain, player, waiting player, after the tournament.
// Usage: node scripts/site-tests/hub-checks.js <folder for screenshots>   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs');
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8'); const O = process.argv[2] || '.';
let bad = 0; const ok = (c, n, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x ?? ''))); };
const day = n => new Date(Date.now() + 6 * 36e5 + n * 864e5).toISOString().slice(0, 10), at = n => new Date(Date.now() + n * 36e5).toISOString();
const FULL = { player_code: 'OC-RA427', legal_name: 'Rina Akter', date_of_birth: '2004-05-01', gender: 'female', phone: '+8801711000000', school: 'X', sports: ['volleyball'], verified_at: '2026-11-30T10:00:00Z', photo_ok: true, avatar_version: 1 };
const R = (id, name, code, status, problem) => ({ player_id: id, name, player_code: code, status, problem });
const ROSTER = [R('u2', 'Player Two', 'OC-PT234', 'requested', 'id_not_checked'), R('u1', 'Rina Akter', 'OC-RA427', 'approved', null), R('u3', 'Player Three', 'OC-PT345', 'approved', null), R('u4', 'Player Four', 'OC-PF456', 'approved', 'id_not_checked'), R('u5', 'Player Five', 'OC-PF567', 'approved', null), R('u6', 'Player Six', 'OC-PS678', 'approved', null), R('u7', 'Player Seven', 'OC-PS789', 'approved', 'photo_not_approved')];
const team = x => ({ team_id: 't1', team_name: 'Sample Team', join_code: 'T-ABC234', status: 'forming', is_captain: true, my_status: 'approved', event_name: 'Sample Cup', category: 'Girls, open age', price: 1000, payment_number: '01700000000', slot_held_until: at(200), starts_on: day(24), paid_at: null, payment_status: null, ready_problem: 'not_paid', players: 6, min_players: 6, max_players: 12, ...x });
const scn = (tm = {}, more = {}, ev = {}) => ({ profile: FULL, level: 'amateur', teams: [team(tm)], roster: ROSTER, terms: [{ team_id: 't1', vice_id: 'u3', pay_until: at(400), late_fee_per_day: 100, late_charge: 0 }],
  teamRows: [{ id: 't1', coach_name: 'Sample Coach', event_id: 'e1', events: { sport: 'volleyball', starts_on: day(24), ends_on: day(25), venue: 'Sample Venue', status: 'open', ...ev }, event_categories: { gender: 'female', max_age: null, special_role: 'libero', max_special: 2 } }], ...more });
const PAID = { paid_at: at(-48), payment_status: 'received', status: 'confirmed', ready_problem: null, slot_held_until: null };
const INV = { payRows: [{ id: 'abcd1234-0000-0000-0000-000000000000', team_id: 't1', txid: '9AB3KD82LQ', amount: 1000, submitted_at: at(-50) }] };
const ready = ROSTER.slice(1).map(r => ({ ...r, problem: null }));
const CASES = {
  captain: scn(), 'captain-ready': scn({}, { roster: ready.concat(ROSTER[0]) }), 'captain-paid': scn(PAID, { ...INV, roster: ready }), player: scn({ is_captain: false, join_code: null }, { roster: ROSTER.slice(1).map(r => ({ ...r, problem: r.player_id === 'u1' ? 'id_not_checked' : null })) }),
  vice: scn({ is_captain: false, join_code: null, ...PAID }, { ...INV, roster: ready, terms: [{ team_id: 't1', vice_id: 'u1' }] }),
  first: scn({ players: 1, terms: null }, { roster: [R('u1', 'Rina Akter', 'OC-RA427', 'approved', 'id_not_checked')] }),
  waiting: scn({ is_captain: false, join_code: null, my_status: 'requested' }, { roster: [] }),
  futsal: scn({ category: 'Girls, futsal' }, {}, { sport: 'football' }),
  week: scn({ ...PAID, starts_on: day(3) }, { roster: ready, lists: [{ category: 'Girls, open age', team_name: 'Sample Team', players: ['Player Three', 'Rina Akter'] }] }, { starts_on: day(3), ends_on: day(4) }),
  over: scn({ ...PAID, starts_on: day(-9) }, { ...INV, roster: ready }, { starts_on: day(-9), ends_on: day(-8) }),
};
(async () => {
  const b = await chromium.launch();
  const open = async (name, w = 360, lang = 'en') => {
    const c = await b.newContext({ viewport: { width: w, height: w > 700 ? 900 : 740 }, isMobile: w < 700, hasTouch: w < 700, deviceScaleFactor: w < 700 ? 2 : 1 });
    await c.addInitScript(([x, l]) => { window.__scn = x; try { localStorage.setItem('oc_lang', l); } catch (e) { /* - */ } }, [CASES[name], lang]);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
    await c.route(u => u.hostname !== 'localhost', r => r.abort());
    const p = await c.newPage(); p.__e = []; p.on('pageerror', e => p.__e.push(e.message));
    await p.goto('http://localhost:8765/pages/account.html#team'); await p.waitForSelector('.th', { timeout: 9000 }); return p;
  };
  const done = async (p, n) => { ok(!p.__e.length, n + ': no script errors', p.__e); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, n + ': no sideways scroll', o); await p.context().close(); };
  const txt = p => p.innerText('#teamApp'), all = p => p.evaluate(() => document.querySelectorAll('.th details').forEach(d => { d.open = true; }));
  await Promise.all([
    (async () => { const p = await open('captain'); const s = await txt(p);
      ok(/24 days to go/.test(s) && /at least 6 players/.test(s) && /6 in the team now/.test(s) && /4 of 6 players are ready/.test(s) && /Player Two wants to join your team/.test(s) && /Pay by/.test(s) && /Do not pay yet/.test(s), 'captain: the four steps say how the team stands', s.slice(0, 400));
      ok(await p.locator('#teamApp .th-hero .acct-btn:not(.acct-btn-ghost)').count() === 1 && /remind/i.test(await p.innerText('.th-hero .acct-btn:not(.acct-btn-ghost)')), 'captain: one filled button, for the most important step', await p.innerText('.th-hero .acct-btn:not(.acct-btn-ghost)'));
      ok(await p.evaluate(() => document.querySelectorAll('.th details[open]').length === 0 && document.querySelector('#teamApp').offsetHeight < 1900), 'captain: everything else starts closed', await p.evaluate(() => document.querySelector('#teamApp').offsetHeight));
      await p.click('[id^=pay-] > summary'); const w = await p.innerText('.tm-pay'); ok(!(await p.$('.tm-payform')) && !/01700000000/.test(w) && /Player Four: ID/.test(w) && /Player Seven: /.test(w), 'captain: no bKash number while somebody is not ready, and it says who', w);
      await p.context().close(); } )(),
    (async () => { const p = await open('captain-ready');
      ok(await p.locator('#teamApp .th-hero .acct-btn:not(.acct-btn-ghost)').count() === 1 && /Pay now/.test(await p.innerText('.th-hero .acct-btn:not(.acct-btn-ghost)')), 'everybody ready: the filled button is Pay now');
      await p.click('.th-hero [data-to^=pay]'); await p.waitForFunction(() => { const d = document.querySelector('[id^=pay-]'), t = d.getBoundingClientRect().top; return d.contains(document.activeElement) && t >= 60 && t < 200; }, null, { timeout: 8000 }).catch(() => {});
      const g = await p.evaluate(() => { const d = document.querySelector('[id^=pay-]'); return [d.open, d.contains(document.activeElement), Math.round(d.getBoundingClientRect().top)]; }); ok(g[0] && g[1] && g[2] >= 60 && g[2] < 200 && await p.isVisible('.tm-payform'), 'captain: Pay now opens the payment', g);
      await p.fill('.tm-payform [name=txid]', 'Send Money Tk 1,000.00 to 01700000000 successful. Ref T-ABC234. TrxID 9ab3kd82lq at 28/12/2026 14:05');
      ok(await p.inputValue('.tm-payform [name=txid]') === '9AB3KD82LQ' && !/message/i.test(await p.innerText('.tm-pay')), 'the box is for the transaction ID only');
      ok(await p.locator('.bk-steps li').count() === 5 && await p.locator('.bk-row .tm-copy').count() === 3 && /never asks for it/.test(await p.innerText('.bk-pinnote')), 'the bKash guide: five steps, three things to copy');
      await p.click('[id^=squad-] > summary'); ok(!(await p.isVisible('[data-tm=remove]')) && await p.isVisible('.th-asks [data-tm=accept]') && !/Player Two/.test(await p.innerText('[id^=squad-]')), 'captain: a join request stands on its own with both answers, Remove only behind Change');
      await p.click('.th-edit summary >> nth=0'); ok(await p.isVisible('[data-tm=remove]'), 'Change opens the buttons of one player');
      await p.click('[data-tm=accept]'); await p.waitForTimeout(300); ok((await p.evaluate(() => window.__team || [])).some(x => x[0] === 'captain_decide' && x[1].p_player === 'u2' && x[1].p_approve === true), 'Add to team accepts that player');
      if (!(await p.isVisible('[data-fold^=match] .th-body'))) await p.click('[data-fold^=match] summary'); await p.waitForSelector('.th-rule'); const r = await p.innerText('[data-fold^=match]');
      ok(/best of 3 sets/.test(r) && !/FIFA/.test(r), 'the volleyball rules open in place'); await done(p, 'captain'); })(),
    (async () => { const p = await open('captain-paid'); await all(p); const s = await txt(p);
      ok(/OC-ABCD1234/.test(s) && /9AB3KD82LQ/.test(s) && !(await p.$('.tm-payform')), 'paid: the invoice is on the page, the form is gone');
      await p.evaluate(() => { window.print = () => {}; }); await p.click('[data-tm=print]'); await p.emulateMedia({ media: 'print' });
      ok(await p.evaluate(() => getComputedStyle(document.querySelector('.th-invoice')).visibility === 'visible' && getComputedStyle(document.querySelector('.th-hero h2')).visibility === 'hidden'), 'printing shows only the invoice');
      await p.screenshot({ path: O + '/hub-invoice-print.png' }); await done(p, 'paid'); })(),
    (async () => { const p = await open('player'); await all(p); const s = await txt(p);
      ok(/Get your photo and ID checked\s+Send a photo of your ID/.test(s) && /The captain pays for the whole team by/.test(s) && !/01700000000|T-ABC234/.test(s) && !(await p.$('[id^=pay-]')), 'player: own missing step, no payment box, no team code');
      ok(/Player Three/.test(s) && /Volleyball rules/.test(s) && /Sample Venue/.test(s), 'player: squad, rules and tournament are there');
      const pdf = await p.getAttribute('#teamApp a[href$=".pdf"]', 'href'); ok((await p.request.get('http://localhost:8765' + pdf)).ok(), 'the rules PDF is there', pdf); await done(p, 'player'); })(),
    (async () => { const p = await open('first'); const s = await txt(p);
      ok(/To add players:/.test(s) && /Share the team link with the people you want/.test(s) && /ask to join/.test(s) && /Add to team/.test(s), 'first day of a captain: how to add players is written out', s.slice(0, 600));
      await p.click('.g-menu-btn'); await p.waitForTimeout(400); await p.screenshot({ path: O + '/hub-menu.png' }); await done(p, 'first'); })(),
    (async () => { const p = await open('vice'); await all(p); ok(/OC-ABCD1234/.test(await txt(p)), 'vice captain: sees the invoice'); await done(p, 'vice'); })(),
    (async () => { const p = await open('waiting'); const s = await txt(p); ok(/Waiting for the captain/.test(s) && /While you wait/.test(s) && /Leave this team/.test(s) && /Volleyball rules/.test(s) && !(await p.$('[id^=squad-]')), 'waiting player: says so, rules can be read', s.slice(0, 300)); await done(p, 'waiting'); })(),
    (async () => { const p = await open('futsal'); await p.click('[data-fold^=match] summary'); await p.waitForSelector('.th-rule'); const r = await p.innerText('[data-fold^=match]'); ok(/Futsal rules/.test(r) && /FIFA/.test(r) && !/best of 3 sets/.test(r), 'futsal: futsal rules'); await done(p, 'futsal'); })(),
    (async () => { const p = await open('week'); await p.click('[data-fold^=lists] summary'); await p.waitForSelector('.th-list'); ok(/Player Three, Rina Akter/.test(await p.innerText('[data-fold^=lists]')) && !(await p.$('[data-tm=remove]')), 'last 5 days: the team lists open, players cannot change'); await done(p, 'week'); })(),
    (async () => { const p = await open('over'); const s = await txt(p); ok(/tournament is over/.test(s) && !/days to go/.test(s) && !(await p.$('[data-tm=remove], [data-tm=vice], .tm-payform, .tm-link')), 'after the tournament: thanks, nothing left to press'); await done(p, 'over'); })(),
    (async () => { const p = await open('captain', 360, 'bn'); await p.click('[data-fold^=match] summary'); await p.waitForSelector('.th-rule');
      const s = await txt(p), en = s.replace(/Obsidian( Volleyball)? Cup|Sample \w+|Player \w+|Rina Akter|bKash|Send Money|https?:\S+|OC-\w+|T-ABC234|Girls, open age|BKSP|U19|FIVB|PDF|TrxID|9AB3KD82LQ/g, '').match(/[A-Za-z]{4,}/g); ok(!en, 'Bangla: no English left', en); ok(!/আপনি|তুমি|আমরা|আপনার/.test(await p.innerText('.th-hero')), 'Bangla: no pronouns'); await done(p, 'bangla'); })(),
  ]);
  await Promise.all([['captain', 360, 'en'], ['captain', 360, 'bn'], ['captain-paid', 360, 'en'], ['player', 360, 'en'], ['captain', 1280, 'en'], ['captain', 360, 'en', 'open'], ['captain', 360, 'bn', 'open'], ['captain', 320, 'en', 'open'], ['captain', 1280, 'en', 'open'], ['captain-paid', 360, 'en', 'open']].map(async ([n, w, l, o]) => {
    const p = await open(n, w, l); if (o) await p.evaluate(() => ['pay', 'squad', 'cup'].forEach(k => { document.querySelector('[id^=' + k + '-]').open = true; }));
    await p.addStyleTag({ content: '.acctx-tabs{visibility:hidden}' }); await p.waitForTimeout(500); await p.locator('#teamApp').screenshot({ path: `${O}/hub-${n}-${w}-${l}${o ? '-open' : ''}.png` }); await p.context().close(); }));
  await b.close(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
})();
