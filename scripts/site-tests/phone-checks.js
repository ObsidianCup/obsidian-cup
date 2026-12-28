// Phone users come first (owner, 28 Dec 2026). Every page and every account step on phone sizes,
// touch screen, English and Bangla: script errors, sideways scroll, text cut off or outside the
// screen, buttons too small for a thumb, form boxes that make an iPhone zoom in (under 16px).
// Usage: node scripts/site-tests/phone-checks.js <folder for screenshots>   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs');
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8'); const O = process.argv[2] || '.'; const ONLY = process.argv[3] || '';
const B = 'http://localhost:8765'; const day = 864e5;
const FULL = { player_code: 'OC-RA427', legal_name: 'Rina Akter', date_of_birth: '2004-05-01', gender: 'female', phone: '+8801711000000', school: 'X', sports: ['volleyball', 'football'], verified_at: '2026-11-30T10:00:00Z', photo_ok: true, avatar_version: 1, positions: { volleyball: ['setter'] }, height_cm: 165, preferred_jersey: 7 };
const OPEN = [{ category_id: 'c1', event_name: 'Obsidian Volleyball Cup Season 5', category: 'Girls, open age', price: 3500, places_left: 3, payment_number: '01700000000' }];
const TEAM = { team_id: 't1', team_name: 'Night Owls of Dhanmondi', join_code: 'T-ABC234', status: 'forming', is_captain: true, my_status: 'approved', event_name: 'Obsidian Volleyball Cup Season 5', category: 'Girls, open age', price: 3500, payment_number: '01700000000', slot_held_until: new Date(Date.now() + 40 * 36e5).toISOString(), players: 3, min_players: 6, max_players: 12, starts_on: new Date(Date.now() + 20 * day).toISOString().slice(0, 10) };
const ROSTER = [['u1', 'Rina Akter', 'OC-RA427', 'approved', null], ['u2', 'Mst. Mahmuda Khanam Chowdhury', 'OC-MK234', 'requested', 'id_not_checked'], ['u3', 'Tuli Das', 'OC-TD345', 'approved', 'guardian_missing']].map(([player_id, name, player_code, status, problem]) => ({ player_id, name, player_code, status, problem }));
const TERMS = [{ team_id: 't1', vice_id: null, pay_until: new Date(Date.now() + 160 * 36e5).toISOString(), late_fee_per_day: 100, late_charge: 0 }];
const PUB = ['/', ...['volleyball', 'futsal', 'tournaments', 'about', 'experiences', 'faq', 'rules', 'register', 'fixtures'].map(x => `/pages/${x}.html`), '/pages/legal.html?doc=privacy', '/404.html'];
const app = async p => { await p.waitForSelector('[data-view="app"]:not([hidden])', { timeout: 8000 }); };
const S = [
  ...PUB.map(u => ({ n: u.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home', u })),
  { n: 'menu-open', u: '/', act: async p => { await p.click('.g-menu-btn'); } },
  { n: 'log-in', u: '/pages/account.html', scn: { session: false } },
  { n: 'sign-up', u: '/pages/account.html', scn: { session: false }, act: async p => { await p.click('[data-tab="signup"]'); } },
  { n: 'forgot', u: '/pages/account.html', scn: { session: false }, act: async p => { await p.locator('#forgotLink, #forgotBtn, [data-t="forgot"]').first().click(); } },
  { n: 'first-details', u: '/pages/account.html', scn: { profile: { legal_name: null, sports: [] }, consents: [] } },
  { n: 'level-questions', u: '/pages/account.html', scn: { profile: { ...FULL, verified_at: null, lvl_answered_at: null } } },
  { n: 'not-checked', u: '/pages/account.html#profile', scn: { profile: { ...FULL, verified_at: null, photo_ok: false } }, wait: app },
  ...['overview', 'profile', 'team', 'trophies', 'settings', 'privacy'].map(h => ({ n: 'my-' + h, u: '/pages/account.html#' + h, scn: { profile: FULL, level: 'amateur' }, wait: app })),
  { n: 'team-start', u: '/pages/account.html#team', scn: { profile: FULL, level: 'amateur', openCats: OPEN }, wait: app },
  { n: 'team-captain', u: '/pages/account.html#team', scn: { profile: FULL, level: 'amateur', openCats: OPEN, teams: [TEAM], roster: ROSTER, terms: TERMS }, wait: app },
  { n: 'team-join', u: '/pages/account.html?join=T-ABC234', scn: { profile: FULL, level: 'amateur', joinTeam: { team_name: 'Night Owls', event_name: 'Season 5', category: 'Girls, open age', status: 'forming' } }, wait: app },
  { n: 'delete-box', u: '/pages/account.html#privacy', scn: { profile: FULL }, wait: app, act: async p => { await p.click('#deleteOpen'); } },
  { n: 'id-card', u: '/pages/account.html#overview', scn: { profile: FULL }, wait: app, act: async p => { await p.locator('[data-t="idcOpen"]').first().click(); } },
].filter(s => !ONLY || new RegExp(ONLY).test(s.n));
// larger text set on the phone (Android's in-app browsers, Instagram's too, enlarge every word)
const bigger = z => { const all = [...document.querySelectorAll('body *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)]); all.forEach(([e, f]) => e.style.setProperty('font-size', f * z + 'px', 'important')); };
const look = () => {
  const W = document.documentElement.clientWidth, R = { small: [], zoom: [], cut: [], out: [], over: [] };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className.baseVal ?? e.className).trim().split(/\s+/).slice(0, 2).join('.')) + ' "' + (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"';
  const seen = e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null; if (!e.checkVisibility({ opacityProperty: false, visibilityProperty: true })) return null; if (e.closest('[aria-hidden="true"], .g-menu[data-open="false"]')) return null; return r; };
  const strip = e => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (/auto|scroll|hidden|clip/.test(o) && p !== document.body && p.id !== 'main') return true; } return false; };
  document.querySelectorAll('a[href], button, select, summary, input:not([type=hidden]), textarea, [role=tab]').forEach(e => {
    const r = seen(e); if (!r) return;
    let h = r.height, w = r.width; const lab = /checkbox|radio|file/.test(e.type) && (e.closest('label') || document.querySelector('label[for="' + e.id + '"]')); if (lab) { const q = lab.getBoundingClientRect(); h = Math.max(h, q.height); w = Math.max(w, q.width); }
    const inText = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement.textContent.trim().length > e.textContent.trim().length + 8;
    if ((h < 40 || w < 40) && !inText && r.right > 1) R.small.push(name(e) + ' ' + Math.round(w) + 'x' + Math.round(h));
    if (/INPUT|SELECT|TEXTAREA/.test(e.tagName) && !/checkbox|radio|file|button|submit/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16) R.zoom.push(name(e) + ' ' + getComputedStyle(e).fontSize);
  });
  document.querySelectorAll('main *, .g-header *, .g-footer *, dialog[open] *').forEach(e => {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return; const r = seen(e); if (!r || e.closest('.fl-sr, .sr-only, .acct-sr, svg, .fl-ribbon, .fl-word')) return;
    if ((r.right > W + 1 || r.left < -1) && !strip(e)) R.out.push(name(e) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    const s = getComputedStyle(e); if (s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 2 && !/auto|scroll/.test(s.overflowX) && e.clientWidth > 4 && !/INPUT|SELECT|TEXTAREA/.test(e.tagName)) R.cut.push(name(e) + ' ' + e.clientWidth + '<' + e.scrollWidth);
  });
  // words cut by the edge of the card they sit in
  document.querySelectorAll('.acct-wrap *, .v2p main .g-panel *').forEach(e => {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !seen(e)) return;
    const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect();
    for (let p = e; p && p.tagName !== 'MAIN'; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (/auto|scroll/.test(o)) return; if (/hidden|clip/.test(o)) { const q = p.getBoundingClientRect(); if (r.right > q.right + 1 && q.width > 4) R.cut.push(name(e) + ' ' + Math.round(q.right) + '<' + Math.round(r.right)); return; } }
  });
  // menu bar and bottom tabs: nothing may lie on top of its neighbour
  const box = (q, x) => { const e = document.querySelector(q); if (!e || !e.checkVisibility()) return null; const g = document.createRange(); g.selectNodeContents(e); return (x ? e : g).getBoundingClientRect(); };
  const brand = box('.g-brand span'), btn = box('.g-header .g-login', 1) || box('.g-menu-btn', 1);
  if (brand && btn && brand.right > btn.left - 6) R.over.push('name under the button ' + Math.round(brand.right) + '>' + Math.round(btn.left));
  document.querySelectorAll('.acctx-bar a > span').forEach(e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1) R.over.push('tab word too wide: ' + e.textContent); });
  const menu = document.querySelector('.g-menu[data-open="true"]');
  if (menu && menu.querySelector('.g-lang').getBoundingClientRect().height < 40) R.over.push('language buttons squeezed in the menu');
  R.wide = document.documentElement.scrollWidth - W; return R;
};
(async () => {
  const b = await chromium.launch(); const jobs = [], found = {}; let fails = 0;
  for (const lang of ['en', 'bn']) for (const [w, h, z] of [[320, 568, 1], [360, 640, 1], [360, 640, 1.3], [412, 915, 1]]) for (const s of S) jobs.push([lang, w, h, s, z]);
  const add = (s, k, v, where) => { const x = `${s}\t${k}\t${v.replace(/ \d+x\d+$| -?\d+\.\.-?\d+$| \d+<\d+$/, '')}`; (found[x] = found[x] || { v, at: [] }).at.push(where); };
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (jobs.length) {
      const [lang, w, h, s, z] = jobs.shift(); const at = lang + w + (z > 1 ? 'big' : '');
      const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      await c.addInitScript(([l, x]) => { try { localStorage.setItem('oc_lang', l); } catch (e) { /* private */ } window.__scn = x; }, [lang, s.scn || {}]);
      await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
      await c.route('**/js/config.js', async r => { const q = await r.fetch(); r.fulfill({ response: q, body: (await q.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
      const p = await c.newPage(); p.setDefaultTimeout(6000);
      p.on('pageerror', e => add(s.n, 'ERROR', e.message, at));
      p.on('console', m => { if (m.type() === 'error') add(s.n, 'console', m.text().slice(0, 160), at); });
      try {
        await p.goto(B + s.u); if (s.wait) await s.wait(p); await p.waitForTimeout(900); if (s.act) { await s.act(p); await p.waitForTimeout(500); }
        await p.evaluate(() => { document.documentElement.classList.remove('m-on'); document.querySelectorAll('main details').forEach(d => { d.open = true; }); }); await p.waitForTimeout(150);
        if (z > 1) { await p.evaluate(bigger, z); await p.waitForTimeout(150); }
        const r = await p.evaluate(look);
        if (r.wide > 0) add(s.n, 'sideways', String(r.wide), at);
        for (const k of ['small', 'zoom', 'cut', 'out', 'over']) r[k].forEach(v => add(s.n, k, v, at));
        await p.screenshot({ path: `${O}/ph-${s.n}-${lang}-${w}${z > 1 ? 'big' : ''}.png`, fullPage: !/menu|box|card/.test(s.n) });
      } catch (e) { add(s.n, 'CRASH', e.message.split('\n')[0], at); }
      await c.close();
    }
  }));
  await b.close();
  Object.keys(found).sort().forEach(k => { fails++; const [n, t] = k.split('\t'); console.log(`${n}\t${t}\t${found[k].v}\t${found[k].at.join(',')}`); });
  console.log(fails + ' findings'); process.exitCode = fails ? 1 : 0;
})();
