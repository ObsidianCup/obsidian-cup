// Every public page, logged out, phone and laptop, English and Bangla:
// accessibility (axe), jumping layout, page weight, and the "registration is open"
// switch (registrationOpen in js/config.js).
// Run: AXE=/path/to/axe.min.js node scripts/site-tests/quality-checks.js [folder for screenshots]
// Without AXE the accessibility part is skipped and says so.
const { chromium } = require('playwright');
const fs = require('fs');
const S = process.argv[2];
const BASE = 'http://localhost:8765';
const axe = process.env.AXE ? fs.readFileSync(process.env.AXE, 'utf8') : '';
const PAGES = ['/', '/pages/volleyball.html', '/pages/futsal.html', '/pages/tournaments.html', '/pages/about.html',
  '/pages/experiences.html', '/pages/faq.html', '/pages/register.html', '/pages/rules.html', '/pages/fixtures.html',
  '/pages/account.html', '/pages/legal.html?doc=privacy', '/404.html'];
const MAX_SHIFT = 0.1;       // Google's "good" limit
const MAX_KB = 2600;         // uncompressed, with every photo near the first screen (home is the heaviest)
let fails = 0;
const ok = (c, name, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + name + (c || !extra ? '' : '\n       ' + extra)); };

async function open(b, w, lang, registration) {
  const c = await b.newContext({ viewport: { width: w, height: w < 500 ? 812 : 800 }, bypassCSP: true });
  await c.addInitScript(l => {
    try { localStorage.setItem('oc_lang', l); } catch (e) { /* private mode */ }
    window.__shift = 0;
    new PerformanceObserver(list => list.getEntries().forEach(e => { if (!e.hadRecentInput) window.__shift += e.value; })).observe({ type: 'layout-shift', buffered: true });
  }, lang);
  if (registration) await c.route('**/js/config.js', async r => {
    const res = await r.fetch();
    await r.fulfill({ response: res, body: (await res.text()).replace('registrationOpen: false', 'registrationOpen: true') });
  });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());
  return c;
}

(async () => {
  const b = await chromium.launch();
  if (!axe) console.log('skipped: accessibility (AXE is not set)');
  for (const w of [375, 1280]) for (const lang of ['en', 'bn']) {
    const c = await open(b, w, lang);
    for (const u of PAGES) {
      const p = await c.newPage();
      let bytes = 0; const jobs = [];
      p.on('response', r => jobs.push(r.body().then(x => { bytes += x.length; }).catch(() => {})));
      await p.goto(BASE + u); await p.waitForTimeout(1500); await Promise.all(jobs);
      const name = `${w} ${lang} ${u}`;
      const shift = await p.evaluate(() => window.__shift);
      ok(shift <= MAX_SHIFT, `${name} stays still (${shift.toFixed(3)})`);
      const kb = Math.round(bytes / 1024);
      ok(kb <= MAX_KB, `${name} weighs ${kb} KB`);
      if (axe) {
        await p.evaluate(axe);
        const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations
          .map(x => `${x.id} (${x.impact}) x${x.nodes.length}: ${x.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' ; ')}`));
        ok(!v.length, `${name} accessibility`, v.join('\n       '));
      }
      await p.close();
    }
    await c.close();
  }
  // the registration switch, off and on
  for (const on of [false, true]) for (const w of [375, 1280]) for (const lang of ['en', 'bn']) {
    const c = await open(b, w, lang, on);
    for (const u of ['/', '/pages/register.html']) {
      const p = await c.newPage(); const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.goto(BASE + u); await p.waitForTimeout(600);
      const r = await p.evaluate(() => ({
        menu: !!document.querySelector('.g-nav a[href$="register.html"]') && !!document.querySelector('#gMenu a[href$="register.html"]'),
        foot: !!document.querySelector('.g-footer a[href$="register.html"]'),
        open: [...document.querySelectorAll('[data-reg="open"]')].filter(e => e.offsetParent).length,
        closed: [...document.querySelectorAll('[data-reg="closed"]')].filter(e => e.offsetParent).length,
        team: !!document.querySelector('[data-reg="open"] a[href$="account.html#team"]'),
        wide: document.documentElement.scrollWidth - innerWidth,
        english: document.documentElement.lang === 'bn' && [...document.querySelectorAll('[data-reg]:not([hidden]) [data-key], [data-reg][data-key]:not([hidden])')].some(e => !/[\u0980-\u09ff]/.test(e.textContent)),
      }));
      ok(r.menu === on && r.foot && (on ? r.open > 0 && !r.closed : r.closed > 0 && !r.open) && r.wide <= 0 && !r.english && !errs.length
        && (u === '/' || r.team), `registration ${on ? 'open' : 'closed'}: ${w} ${lang} ${u}`, JSON.stringify({ ...r, errs }));
      if (S) await p.screenshot({ path: `${S}/reg-${on ? 'open' : 'closed'}-${w}-${lang}-${u === '/' ? 'home' : 'register'}.png`, fullPage: u !== '/' });
      await p.close();
    }
    await c.close();
  }
  await b.close();
  console.log(`\n${fails} failed`);
  process.exitCode = fails ? 1 : 0;
})();
