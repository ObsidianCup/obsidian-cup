// The cookie question and Google Analytics (js/analytics.js), with the switch on, under the real security policy.
// Google is played by a stand-in here: nothing is sent anywhere.
// Usage: node scripts/site-tests/cookie-checks.js <folder for screenshots>   (site on localhost:8765). Must end with 0 failed.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const O = process.argv[2] || '.', B = 'http://localhost:8765', ROOT = path.join(__dirname, '../..');
const blocks = JSON.parse(fs.readFileSync(ROOT + '/vercel.json', 'utf8')).headers;
const csp = s => blocks.find(b => b.source.includes(s)).headers.find(h => h.key === 'Content-Security-Policy').value.replace('; upgrade-insecure-requests', '');
const OPEN = csp('/(.*)'), STRICT = csp('account|admin');
const cfg = on => fs.readFileSync(ROOT + '/js/config.js', 'utf8').replace(/analyticsEnabled: (true|false)/, 'analyticsEnabled: ' + on);
const GTAG = `document.cookie='_ga=GA1.1.5.5; path=/; max-age=9999';document.cookie='_ga_C1KZSFD68V=GS2; path=/; max-age=9999';fetch('https://region1.google-analytics.com/g/collect?v=2',{method:'POST',mode:'no-cors'});`;
let bad = 0; const ok = (v, n) => { if (!v) bad++; console.log((v ? '  ok  ' : 'FAIL  ') + n); };
(async () => {
  const b = await chromium.launch();
  const open = async (o = {}) => {
    const c = await b.newContext({ viewport: { width: o.w || 360, height: o.h || 640 }, hasTouch: !o.w, reducedMotion: 'reduce' });
    c.google = []; c.csp = [];
    await c.addInitScript(o => { try { if (o.lang) localStorage.setItem('oc_lang', o.lang); if (o.in) localStorage.setItem('sb-mpxcoipozjnqkjwtondm-auth-token', '{"refresh_token":"x"}');
      if (o.gpc) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }); } catch (e) {} }, o);
    await c.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (/google/.test(u.host)) { c.google.push(u.host + u.pathname); return r.fulfill({ status: 200, contentType: 'text/javascript', body: u.host.includes('tagmanager') ? GTAG : '' }); }
      if (u.host !== 'localhost:8765') return r.abort();
      if (u.pathname === '/js/config.js') return r.fulfill({ contentType: 'text/javascript', body: cfg(o.on !== false) });
      if (r.request().resourceType() === 'document') { const x = await r.fetch(); return r.fulfill({ response: x, headers: { ...x.headers(), 'content-security-policy': /account|admin/.test(u.pathname) ? STRICT : OPEN } }); }
      return r.continue();
    });
    const p = await c.newPage(); p.on('console', m => { if (/Content Security Policy/.test(m.text())) c.csp.push(m.text().slice(0, 160)); }); p.on('pageerror', e => c.csp.push(e.message));
    p.to = async u => { await p.goto(B + u); await p.waitForTimeout(500); }; p.asks = () => p.locator('.g-cookies').count(); p.ck = async () => (await c.cookies()).map(x => x.name).join(' ');
    p.cfg = () => p.evaluate(() => { const a = (window.dataLayer || []).map(x => [...x]).find(x => x[0] === 'config'); return a && a[2]; });
    return { c, p };
  };
  let { c, p } = await open({ on: false }); await p.to('/');
  ok(!await p.asks() && !c.google.length && !await p.locator('.g-footer-btn').count(), 'switch off: no question, no Google, no footer link'); await c.close();

  ({ c, p } = await open()); await p.to('/');
  ok(await p.asks() === 1 && !c.google.length && !await p.ck(), 'first visit: asked, nothing from Google, no cookie');
  await p.click('[data-cookies="no"]'); await p.to('/pages/volleyball.html');
  ok(!await p.asks() && !c.google.length && !await p.ck(), 'No thanks: not asked again, nothing sent');
  await p.click('.g-footer-btn'); ok(await p.asks() === 1, 'the footer link opens the question again');
  await p.keyboard.press('Escape'); ok(!await p.asks() && await p.evaluate(() => document.activeElement.className === 'g-footer-btn'), 'Esc closes it, focus goes back');
  await p.click('.g-footer-btn'); await p.click('[data-cookies="yes"]'); await p.waitForTimeout(300);
  ok(c.google.some(x => x.includes('gtag')) && c.google.some(x => x.includes('collect')) && /_ga /.test(await p.ck()), 'Allow: Google loads, the security policy lets it through');
  await p.to('/pages/faq.html?join=T-ABC234&utm_source=ig&code=1'); const f = await p.cfg();
  ok(f && f.page_location === B + '/pages/faq.html?utm_source=ig' && f.allow_google_signals === false && f.cookie_domain === 'none', 'the address sent has no private parts, ad features off');
  let n = c.google.length; await p.to('/pages/legal.html?doc=privacy');
  ok(c.google.length === n && !await p.asks() && await p.locator('.g-footer-btn').count() === 1, 'legal page: never counted, never asks, footer link is there');
  await p.click('.g-footer-btn'); await p.click('[data-cookies="no"]'); ok(!await p.ck(), 'changed to No: the cookies are gone');
  await p.evaluate(() => localStorage.setItem('oc_count', 'yes:' + (Date.now() - 200 * 864e5))); n = c.google.length; await p.to('/');
  ok(await p.asks() === 1 && c.google.length === n, 'after 6 months: asked again, nothing sent until then');
  ok(!c.csp.length, 'no security policy or script errors ' + c.csp.join(' | ')); await c.close();

  ({ c, p } = await open({ in: true })); await p.to('/'); await p.evaluate(() => localStorage.setItem('oc_count', 'yes:' + Date.now())); await p.to('/pages/rules.html');
  ok(!await p.asks() && !c.google.length, 'logged in: never asked, never counted, even after an earlier Allow'); await c.close();
  ({ c, p } = await open({ gpc: true })); await p.to('/'); ok(!await p.asks() && !c.google.length, 'the browser says no: not asked'); await c.close();
  ({ c, p } = await open()); await p.to('/pages/account.html'); ok(!await p.asks() && !c.google.length && !/google/.test(STRICT), 'account page: nothing, and its own policy has no Google address'); await c.close();

  for (const lang of ['en', 'bn']) for (const [w, h] of [[320, 568], [360, 640], [1280, 800]]) for (const big of w === 320 ? [1, 1.3] : [1]) {
    ({ c, p } = await open({ w, h, lang })); await p.to('/');
    if (big > 1) await p.evaluate(z => { [...document.querySelectorAll('.g-cookies, .g-cookies *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)]).forEach(([e, s]) => { e.style.fontSize = s * z + 'px'; }); }, big);
    const r = await p.evaluate(() => { const q = document.querySelector('.g-cookies'), x = q.getBoundingClientRect(); return { l: x.left, r: x.right, b: x.bottom, h: Math.round(x.height), over: q.scrollWidth - q.clientWidth, side: document.documentElement.scrollWidth - innerWidth, W: innerWidth, H: innerHeight, small: [...q.querySelectorAll('button')].filter(e => e.getBoundingClientRect().height < 44).length, t: q.innerText }; });
    ok(r.l >= 0 && r.r <= r.W && r.b <= r.H && r.over <= 0 && r.side <= 0 && !r.small && (lang === 'en' || !/visit|Allow/.test(r.t)), `${lang} ${w}px${big > 1 ? ' large text' : ''}: fits, ${r.h}px high`);
    await p.waitForTimeout(700); await p.screenshot({ path: `${O}/cookies-${lang}-${w}${big > 1 ? '-big' : ''}.png` });
    if (w === 360) { await p.click('[data-cookies="no"]'); await p.locator('.g-footer').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(500); await p.screenshot({ path: `${O}/footer-${lang}.png` }); }
    await c.close();
  }
  await b.close(); console.log(bad + ' failed'); process.exit(bad ? 1 : 0);
})();
