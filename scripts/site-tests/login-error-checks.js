// A wrong password (or an unfinished sign-up) must show its message on the screen the player is
// looking at, with the button still in view. Run with the site on http://localhost:8765.
//   node scripts/site-tests/login-error-checks.js /tmp/oc-shots
const { chromium } = require('playwright'); const fs = require('fs');
const S = process.argv[2];
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [w, h] of [[375, 667], [1280, 720]]) for (const lang of ['en', 'bn']) for (const mode of ['login', 'signup']) {
    const c = await b.newContext({ viewport: { width: w, height: h } });
    await c.addInitScript(l => { localStorage.setItem('oc_lang', l); window.__scn = { session: false }; }, lang);
    await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake }));
    await c.route('**/js/config.js', async r => { const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
    const p = await c.newPage(); await p.goto('http://localhost:8765/pages/account.html');
    await p.waitForSelector('[data-view="auth"]:not([hidden])');
    await p.evaluate(() => { document.getElementById('captchaAuth').style.minHeight = '65px'; });   // room the real security check takes
    if (mode === 'signup') await p.click('[data-tab="signup"]');
    await p.fill('#authEmail', 'rina@example.com'); await p.fill('#authPassword', 'wrongpass1');
    // Worst case: the button is at the very bottom of the screen when it is pressed.
    await p.evaluate(() => document.getElementById('authSubmit').scrollIntoView({ block: 'end', behavior: 'instant' }));
    await p.click('#authSubmit'); await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const m = document.querySelector('#authErr p').getBoundingClientRect(), n = document.getElementById('authSubmit').getBoundingClientRect();
      return { top: Math.round(m.top), bottom: Math.round(m.bottom), button: Math.round(n.bottom), screen: innerHeight };
    });
    const ok = r.top >= 70 && r.button <= r.screen; if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', w, lang, mode, 'message and button both on screen', JSON.stringify(r));
    if (S) await p.screenshot({ path: `${S}/login-error-${w}-${lang}-${mode}.png` });
    await c.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
