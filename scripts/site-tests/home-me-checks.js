// Logged-in home page and menu bar (roadmap week 1, Dec 2026): the player's photo, the "Hi" strip and
// the details fetched with their own login. A fake database answers; the real one is never touched.
// Run with the site on localhost:8765:  node scripts/site-tests/home-me-checks.js
const { chromium } = require('playwright'); const fs = require('fs');
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => { const b = await chromium.launch();
  const png = fs.readFileSync(require('path').join(__dirname, '../../assets/apple-touch-icon.png'));
  async function run(opts) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const seen = [];
    await ctx.route('https://mpxcoipozjnqkjwtondm.supabase.co/**', r => {
      const u = r.request().url(); seen.push(u.replace('https://mpxcoipozjnqkjwtondm.supabase.co', '') + ' ' + (r.request().headers()['authorization'] || ''));
      if (opts.status) return r.fulfill({ status: opts.status, body: '{}' });
      if (u.includes('/rest/v1/profiles')) return r.fulfill({ json: [{ display_name: 'Nadia Karim', legal_name: null, avatar_version: opts.v ?? 2, verified_at: null, date_of_birth: '2004-05-01', guardian_consent_at: null }] });
      if (u.includes('/rpc/my_teams')) return r.fulfill({ json: opts.team ? [{ team_name: 'Ravens', event_name: 'Obsidian Volleyball Cup, Season 5', status: 'submitted', my_status: 'approved' }] : [] });
      if (u.includes('id_submissions')) return r.fulfill({ json: opts.idSent ? [{ submitted_at: '2026-12-01' }] : [] });
      if (u.includes('/storage/v1/object/authenticated/avatars/u9/avatar.webp')) return r.fulfill({ body: png, contentType: 'image/png' });
      r.fulfill({ status: 404, body: '' });
    });
    await ctx.addInitScript((o) => { localStorage.setItem('oc_lang', o.lang || 'en');
      localStorage.setItem('sb-mpxcoipozjnqkjwtondm-auth-token', JSON.stringify({ access_token: 'tok123', refresh_token: 'r', expires_at: o.expired ? 1 : Math.floor(Date.now() / 1000) + 3600, user: { id: 'u9' } })); }, opts);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/' + (opts.path || '') + '?motion=calm'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ me: JSON.parse(localStorage.getItem('oc_me') || 'null'), hi: document.getElementById('ocHi')?.innerText, btnImg: !!document.querySelector('.g-login.g-has-photo img'), label: document.querySelector('.g-login')?.getAttribute('aria-label'), hero2: getComputedStyle(document.querySelector('.g-hero2 .g-btn-second') || document.body).display }));
    await ctx.close(); return { r, seen, errs };
  }
  let x = await run({ team: true });
  ok(x.errs.length === 0, 'no page errors ' + x.errs.join(';'));
  ok(x.seen.some(s => s.includes('Bearer tok123')), 'uses the player\'s own login token');
  ok(x.r.me && x.r.me.name === 'Nadia Karim' && x.r.me.photo.startsWith('data:image/'), 'details and photo kept on this device');
  ok(x.r.btnImg, 'menu bar shows the photo'); ok(x.r.label === 'My account, Nadia', 'menu button label: ' + x.r.label);
  ok(/Hi, Nadia/.test(x.r.hi) && /Team Ravens/.test(x.r.hi) && /waiting for the organisers/.test(x.r.hi) && /Check your ID/.test(x.r.hi), 'Hi strip: ' + JSON.stringify(x.r.hi));
  ok(x.r.hero2 === 'none', 'second hero button steps aside');
  x = await run({ v: 0, idSent: true, lang: 'bn' });
  ok(/হাই, Nadia/.test(x.r.hi) && /আপনার ছবি যোগ করুন/.test(x.r.hi), 'Bangla strip with photo step: ' + JSON.stringify(x.r.hi));
  ok(x.r.label === 'আমার অ্যাকাউন্ট, Nadia', 'Bangla label for screen readers: ' + x.r.label);
  x = await run({ expired: true });
  ok(x.seen.length === 0, 'expired login: asks the database nothing'); ok(/Hi there/.test(x.r.hi || ''), 'expired login, nothing kept yet: plain "Hi there" strip');
  x = await run({ status: 401 });
  ok(x.errs.length === 0 && !x.r.me, 'database says no: no error, nothing kept');
  x = await run({ team: true, path: 'pages/faq.html' });
  ok(x.r.btnImg && !x.r.hi, 'other pages: photo in menu bar, no strip');
  await b.close(); })();
