// The moving partner logos on a phone: they move by themselves, follow a finger both ways,
// carry on afterwards, and an up or down swipe on them still scrolls the page.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, n, x) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); };
  for (const u of ['/pages/about.html', '/pages/volleyball.html', '/pages/tournaments.html', '/']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765' + u);
    if (!await p.$('.fl-marquee')) { console.log('none ' + u); await c.close(); continue; }
    for (let i = 0; i < 3; i++) {   // more than once: sections above get their real height only when they come near
      await p.$eval('.fl-marquee', e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(300);
    }
    const at = () => p.$eval('.fl-track', e => { const w = e.scrollWidth / 2, x = new DOMMatrix(getComputedStyle(e).transform).m41; return { x, w }; });
    const diff = (m, n) => { let d = n.x - m.x; if (d > m.w / 2) d -= m.w; if (d < -m.w / 2) d += m.w; return d; };   // the loop has no end
    const cdp = await c.newCDPSession(p);
    const box = await p.$eval('.fl-marquee', e => { const r = e.getBoundingClientRect(); return { y: r.top + r.height / 2 }; });
    const drag = async (dx, dy) => {
      const pt = i => [{ x: 195 + dx * i / 8, y: box.y + dy * i / 8 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0) });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(i) }); await p.waitForTimeout(16); }
      await p.waitForTimeout(120);                       // finger stops, then lifts: no glide
      const m = await at(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return m;
    };
    let s = await at(); await p.waitForTimeout(500); let e = await at(); ok(diff(s, e) < -5, u + ' moves by itself', diff(s, e));
    s = await at(); e = await drag(-150, 0); ok(diff(s, e) < -110, u + ' follows a finger to the left', diff(s, e));
    s = await at(); e = await drag(150, 0); ok(diff(s, e) > 110, u + ' follows a finger to the right', diff(s, e));
    s = await at(); await p.waitForTimeout(500); e = await at(); ok(diff(s, e) < -5, u + ' carries on by itself', diff(s, e));
    const y0 = await p.evaluate(() => scrollY); await drag(0, -150); await p.waitForTimeout(300);
    const y1 = await p.evaluate(() => scrollY); ok(y1 - y0 > 80, u + ' an upward swipe scrolls the page', [y0, y1]);
    ok(!errs.length, u + ' no errors', errs);
    await c.close();
  }
  await b.close(); console.log(fails + ' failed'); process.exitCode = fails ? 1 : 0;
})();
