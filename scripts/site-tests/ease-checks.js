// Easier for everyone (28 Dec 2026): what automatic scanners do not see.
// Boxes with borders strong enough to see, hints and errors read out with their box, a new step
// or tab announced, nothing hidden behind the bottom tab bar while tabbing, Bangla headings with
// room between lines, the "Find a rule" list, and links from the to-do list to the right place.
// Usage: node scripts/site-tests/ease-checks.js   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs');
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8'); const B = 'http://localhost:8765';
const FULL = { player_code: 'OC-RA427', legal_name: 'Rina Akter', date_of_birth: '2004-05-01', gender: 'female', phone: '+8801711000000', school: 'X', avatar_version: 1, photo_ok: true, sports: ['volleyball', 'football'], verified_at: null, positions: { volleyball: ['setter'] }, height_cm: 165 };
let fails = 0; const ok = (c, n, x) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c || x == null ? '' : '  ' + JSON.stringify(x))); };
(async () => {
  const b = await chromium.launch();
  const open = async (u, lang, scn) => {
    const c = await b.newContext({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' });
    await c.addInitScript(([l, x]) => { localStorage.setItem('oc_lang', l); window.__scn = x; }, [lang, scn || {}]);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
    await c.route('**/js/config.js', async r => { const q = await r.fetch(); r.fulfill({ response: q, body: (await q.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
    const p = await c.newPage(); p.setDefaultTimeout(8000); await p.goto(B + u);
    if (scn && scn.profile) await p.waitForSelector('[data-view="app"]:not([hidden])'); await p.waitForTimeout(600); return p;
  };
  const faint = () => {
    const rgb = x => (x.match(/[\d.]+/g) || []).map(Number), L = q => { const a = q.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
    const mix = (q, x) => { const a = x[3] ?? 1; return q.map((v, i) => v * (1 - a) + x[i] * a); };
    const bg = e => { const s = []; for (let p = e; p; p = p.parentElement) s.unshift(rgb(getComputedStyle(p).backgroundColor)); return s.reduce(mix, [11, 16, 18]); };
    return [...document.querySelectorAll('input, select, textarea')].filter(e => e.checkVisibility() && !/checkbox|radio|file/.test(e.type)).filter(e => { const g = bg(e.parentElement), m = L(mix(g, rgb(getComputedStyle(e).borderTopColor))), n = L(g); return (Math.max(m, n) + 0.05) / (Math.min(m, n) + 0.05) < 3; }).map(e => e.id);
  };
  let p = await open('/pages/account.html#profile', 'en', { profile: FULL, level: 'amateur' }), r;
  r = await p.evaluate(faint); ok(!r.length, 'My account: every box has a border you can see', r);
  await p.fill('#f_height_cm', '9'); await p.press('#f_height_cm', 'Tab'); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const i = document.querySelector('#f_height_cm'); return [i.getAttribute('aria-invalid'), (i.getAttribute('aria-describedby') || '').split(' ').map(x => (document.getElementById(x) || {}).textContent).join('')]; });
  ok(r[0] === 'true' && r[1].length > 5, 'an error is tied to its box', r);
  await p.click('.acctx-tabs [data-section="overview"]'); await p.waitForTimeout(200);
  r = await p.evaluate(() => [document.activeElement.id, document.title]); ok(r[0] === 'p-overview' && /^Home/.test(r[1]), 'a new tab gets the focus and the page title', r);
  await p.click('#checklist a[href="#x-contact"]'); await p.waitForTimeout(400);
  r = await p.evaluate(() => document.querySelector('#x-contact').getBoundingClientRect().top); ok(r > 0 && r < 400, 'to-do list opens the right part of the profile', r);
  for (const h of ['settings', 'team', 'trophies', 'overview']) {
    p = await open('/pages/account.html#' + h, 'en', { profile: FULL, level: 'amateur' }); r = [];
    for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); const f = await p.evaluate(() => { const e = document.activeElement, bar = document.querySelector('.acctx-bar'); if (!e || e === document.body) return null; const q = e.getBoundingClientRect(), t = bar.getBoundingClientRect(); return [e.textContent.trim().slice(0, 20), !bar.contains(e) && !e.closest('.g-header') && q.top >= t.top && q.bottom <= t.bottom]; }); if (!f) break; if (f[1]) r.push(f[0]); }
    ok(!r.length, h + ': nothing is behind the tab bar while tabbing', r);
  }
  p = await open('/pages/account.html', 'en', { session: false }); await p.click('#forgotBtn'); await p.waitForTimeout(200);
  r = await p.evaluate(() => document.activeElement.tagName + ' ' + document.activeElement.textContent); ok(/^H1 /.test(r), 'a new step starts at its heading', r);
  r = await p.evaluate(faint); ok(!r.length, 'log in: every box has a border you can see', r);
  for (const u of ['/', '/pages/rules.html', '/pages/volleyball.html', '/pages/tournaments.html', '/pages/faq.html', '/pages/about.html']) {
    p = await open(u, 'bn'); r = await p.evaluate(() => [...document.querySelectorAll('h1, h2, h3')].filter(e => e.checkVisibility() && /[\u0980-\u09ff]/.test(e.textContent)).filter(e => { const c = getComputedStyle(e); return parseFloat(c.lineHeight) / parseFloat(c.fontSize) < 1.2 || parseFloat(c.letterSpacing); }).map(e => e.textContent.slice(0, 20)));
    ok(!r.length, 'Bangla headings have room: ' + u, r);
  }
  p = await open('/pages/rules.html', 'bn'); await p.click('.g-rulefind summary'); await p.click('.g-rulefind a[href="#rule-12"]'); await p.waitForTimeout(500);
  r = await p.evaluate(() => [document.querySelector('#rule-12').getBoundingClientRect().top, getComputedStyle(document.querySelector('.g-rule-points li'), '::before').content]);
  ok(r[0] > 40 && r[0] < 200 && r[1] === 'none', 'Find a rule goes to the rule, bullets stay bullets', r);
  p = await open('/', 'en'); await p.keyboard.press('Tab'); r = await p.evaluate(() => { const c = getComputedStyle(document.querySelector('.g-skip')); return [document.activeElement.className, c.color, c.backgroundColor]; });
  ok(r[0] === 'g-skip' && /^rgb\(1\d, 1\d, 1\d\)$/.test(r[1]), 'Skip to content is the first stop, dark words on ice', r);
  p = await open('/pages/experiences.html', 'en'); r = await p.evaluate(faint); ok(!r.length, 'story form: every box has a border you can see', r);
  await p.click('#expForm button[type=submit]'); r = await p.evaluate(() => document.activeElement.id); ok(r === 'expTourney', 'story form: goes to the first box to fix', r);
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exitCode = fails ? 1 : 0;
})();
