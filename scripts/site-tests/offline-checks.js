// The scoring page at a stadium with bad internet, with the page's own helper file (pages/score-sw.js) really running:
// it opens without signal after ONE visit, an old log-in on dead Wi-Fi does not lock a helper out, and the site's own
// rules for browsers allow what the pages use (the screen must stay on during a match).
// Run: node scripts/site-tests/offline-checks.js   (site on localhost:8765)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const ROOT = path.join(__dirname, '../..'), U = 'http://localhost:8765/pages/score.html';
let bad = 0; const ok = (c, n, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x ?? ''))); };
(async () => {
  const code = fs.readdirSync(ROOT + '/js').filter(f => f.endsWith('.js')).map(f => fs.readFileSync(ROOT + '/js/' + f, 'utf8')).join('\n');
  const uses = { 'screen-wake-lock': /wakeLock/, camera: /getUserMedia/, geolocation: /geolocation\./, gyroscope: /DeviceOrientation/i, accelerometer: /DeviceMotion/i };
  for (const f of ['vercel.json', '_headers', '.htaccess']) { const rule = fs.readFileSync(path.join(ROOT, f), 'utf8'); for (const [k, used] of Object.entries(uses)) if (used.test(code)) ok(rule.includes(k + '=(self)'), `${f}: the site may use ${k}`); }
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 700 } }), p = await c.newPage(), text = () => p.evaluate(() => document.body.innerText).catch(e => e.message);
  await c.route(/supabase\.co|challenges|googletag/, r => r.abort());
  await p.goto(U); await p.waitForFunction(async () => { const r = await navigator.serviceWorker.ready; return r.active && r.active.state === 'activated'; }); await p.waitForTimeout(500);
  await c.setOffline(true); await p.reload().catch(() => {}); await p.waitForTimeout(3500);
  ok(/Log in first/.test(await text()), 'the page opens without internet after one single visit', await text());
  // somebody who was here before, with a log-in that ran out, on Wi-Fi that leads nowhere
  await c.setOffline(false);
  await p.evaluate(() => { const u = '00000000-0000-4000-8000-000000000001', part = x => btoa(JSON.stringify(x)).replace(/=+$/, ''), old = Math.floor(Date.now() / 1000) - 60;
    localStorage.setItem('sb-' + new URL(SITE_CONFIG.supabaseUrl).hostname.split('.')[0] + '-auth-token', JSON.stringify({ access_token: part({ alg: 'HS256' }) + '.' + part({ sub: u, exp: old }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: old, user: { id: u } })); localStorage.setItem('ocs:who', JSON.stringify(u)); });
  await p.goto(U); await p.waitForTimeout(14500);
  ok(!/Log in first/.test(await text()), 'dead Wi-Fi and an old log-in: the matches on this phone stay open', await text());
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
