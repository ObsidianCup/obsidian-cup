// "What could go wrong" for real visitors: no internet, a database that does not answer, a script that
// never arrives, Instagram's own browser, blocked storage, an iPhone's photo, very long names, the
// language switched halfway, the back button, expired links, an old browser.
// Usage: node scripts/site-tests/bad-day-checks.js <folder for screenshots> [name filter]   (site on localhost:8765)
const { chromium } = require('playwright'); const fs = require('fs');
const fake = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8'); const O = process.argv[2] || '.'; const ONLY = new RegExp(process.argv[3] || '.');
const B = 'http://localhost:8765', ACC = '/pages/account.html';
const FULL = { player_code: 'OC-RA427', legal_name: 'Rina Akter', date_of_birth: '2004-05-01', gender: 'female', phone: '+8801711000000', school: 'X', sports: ['volleyball'], photo_ok: true, avatar_version: 1, played_before: false, lvl_answered_at: '2026-11-20T00:00:00Z' };
const UA_IG = 'Mozilla/5.0 (Linux; Android 13; V2247 Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android';
const UA_IGI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 341.0.3.29.93';
let fails = 0; const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  ' + (x === undefined ? '' : JSON.stringify(x)))); };
const NET = "Object.assign(new TypeError('Failed to fetch'),{status:0})";
// extra: code run after the fake database, to break parts of it
async function open(b, url, { scn = {}, extra = '', lang = 'en', ua, ctx = {}, init, route } = {}) {
  const c = await b.newContext({ viewport: { width: 360, height: 700 }, isMobile: true, hasTouch: true, userAgent: ua, ...ctx });
  await c.addInitScript(([l, x]) => { try { if (!localStorage.getItem('oc_lang')) localStorage.setItem('oc_lang', l); } catch (e) { /* blocked */ } window.__scn = x; }, [lang, scn]);
  if (init) await c.addInitScript(init);
  await c.route('**/supabase-js-2.118.0.js', r => r.fulfill({ contentType: 'application/javascript', body: fake + ';' + extra }));
  await c.route('**/js/config.js', async r => { const q = await r.fetch(); r.fulfill({ response: q, body: (await q.text()).replace(/turnstileSiteKey:\s*"[^"]*"/, 'turnstileSiteKey: ""') }); });
  if (route) await route(c);
  const p = await c.newPage(); p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(B + url); await p.waitForTimeout(700); return p;
}
const wrap = body => `(function(){const mk=window.supabase.createClient;window.supabase.createClient=function(){const d=mk();${body};return d}})()`;
const view = p => p.evaluate(() => { const v = [...document.querySelectorAll('[data-view]')].find(e => !e.hidden); return v && v.dataset.view; });
const text = (p, q) => p.evaluate(q => { const e = document.querySelector(q); return e ? e.innerText.trim() : null; }, q);
const T = {
  'offline login': async b => {
    const p = await open(b, ACC, { scn: { session: false }, extra: wrap(`d.auth.signInWithPassword=async()=>({data:{},error:${NET}});d.auth.resetPasswordForEmail=async()=>({error:${NET}})`) });
    await p.fill('#authEmail', 'rina@example.com'); await p.fill('#authPassword', 'goodpass123'); await p.click('#authSubmit'); await p.waitForTimeout(300);
    ok('log in without internet says no connection, not "wrong password"', /No connection/.test(await text(p, '#authErr')), await text(p, '#authErr'));
    await p.click('#forgotBtn'); await p.click('#forgotForm button[type=submit]'); await p.waitForTimeout(300);
    ok('reset without internet does not claim an email was sent', /No connection/.test(await text(p, '#forgotMsg')), await text(p, '#forgotMsg'));
  },
  'database down': async b => {
    const p = await open(b, ACC, { scn: { profile: FULL }, extra: "window.__fail=/profiles/" });
    ok('logged in, database down: a try-again page, not the log-in form', await view(p) === 'retry', await view(p));
    await p.screenshot({ path: O + '/bad-retry.png' });
    await p.evaluate(() => { window.__fail = null; }); await p.click('#retryBtn'); await p.waitForTimeout(600);
    ok('try again opens the account', await view(p) === 'app', await view(p)); ok('database down: no script errors', !p.errs.length, p.errs);
  },
  'other tables down': async b => {
    const p = await open(b, ACC, { scn: { profile: FULL }, extra: "window.__fail=/^(?!profiles|my_consents)/;" + wrap("const r=d.rpc;d.rpc=async(n,a)=>/my_|open_/.test(n)?{data:null,error:{message:'boom'}}:r(n,a)") });
    ok('half the database down: the account still opens', await view(p) === 'app', await view(p));
    for (const h of ['profile', 'team', 'trophies', 'settings', 'overview']) { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(200); }
    ok('half the database down: no script errors', !p.errs.length, p.errs);
    await p.evaluate(() => { location.hash = 'team'; }); await p.waitForTimeout(300); await p.screenshot({ path: O + '/bad-team.png' });
  },
  'hangs': async b => {
    const p = await open(b, ACC, { scn: { profile: FULL }, extra: wrap("const f=d.from;d.from=t=>t==='profiles'?{select:()=>({eq:()=>({maybeSingle:()=>new Promise(()=>{})})})}:f(t)") });
    ok('slow note not shown at once', await p.evaluate(() => getComputedStyle(document.querySelector('.acct-slow')).visibility) === 'hidden');
    await p.waitForTimeout(8300); ok('after 8 seconds: slow note with Try again', await p.evaluate(() => getComputedStyle(document.querySelector('.acct-slow')).visibility) === 'visible');
    await p.screenshot({ path: O + '/bad-slow.png' });
  },
  'script missing': async b => {
    const p = await open(b, ACC, { route: c => c.route('**/supabase-js-2.118.0.js', r => r.abort()) });
    ok('login library missing: try-again page', await view(p) === 'retry', await view(p)); ok('login library missing: no script errors', !p.errs.length, p.errs);
    const q = await open(b, ACC, { route: c => c.route('**/js/account.js', r => r.abort()) });
    await q.waitForTimeout(8000); ok('main script missing: slow note still shows', await q.locator('.acct-slow a').isVisible());
  },
  'autosave': async b => {
    const p = await open(b, ACC + '#profile', { scn: { profile: FULL }, extra: "window.__net=1;" + wrap("const f=d.from;d.from=t=>{const q=f(t);if(t!=='profiles')return q;return new Proxy(function(){}, {get(_,k){if(k==='update'&&window.__net){const e=window.__net;const z={eq:()=>z,select:()=>z,single:()=>Promise.resolve({data:null,error:e===1?{message:'TypeError: Failed to fetch',code:''}:{message:'down',code:'PGRST002'}})};return ()=>z}return q[k]}})}") });
    await p.fill('#f_school', 'Holy Cross'); await p.waitForTimeout(1000);
    ok('typing without internet: says not saved', /Save|save|connection/i.test(await text(p, '#saveStatus')), await text(p, '#saveStatus'));
    await p.evaluate(() => { window.__net = 2; }); await p.waitForTimeout(4300); await p.evaluate(() => { window.__net = 0; }); await p.waitForTimeout(4300);
    ok('typing is saved by itself when the internet and database are back', await p.evaluate(() => window.__log.includes('profiles:update')));
  },
  'instagram': async b => {
    const p = await open(b, ACC + '?join=T-ABC234', { scn: { session: false }, ua: UA_IG });
    ok('Instagram on Android: Google button replaced by a way to Chrome', !await p.locator('#googleBtn').isVisible() && await p.locator('#inAppOpen').isVisible());
    ok('the way to Chrome keeps the team link', /^intent:\/\/.*join=T-ABC234#Intent;scheme=https/.test(await p.getAttribute('#inAppOpen', 'href')), await p.getAttribute('#inAppOpen', 'href'));
    await p.screenshot({ path: O + '/bad-instagram.png' });
    const q = await open(b, ACC, { scn: { session: false }, ua: UA_IGI, lang: 'bn' });
    ok('Instagram on iPhone: Bangla note, no Chrome button', /Google/.test(await text(q, '#inAppText')) && !await q.locator('#inAppOpen').isVisible() && !await q.locator('#googleBtn').isVisible());
    const r = await open(b, ACC, { scn: { session: false } }); ok('ordinary browser: Google button, no note', await r.locator('#googleBtn').isVisible() && !await r.locator('#inAppNote').isVisible());
  },
  'no storage': async b => {
    const init = () => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('denied', 'SecurityError'); } }); };
    for (const u of ['/', '/pages/volleyball.html', '/pages/experiences.html', '/pages/legal.html?doc=privacy', '/pages/rules.html', ACC, ACC + '?join=T-ABC234']) {
      const p = await open(b, u, { init, scn: { session: u.includes('join') ? false : true, profile: FULL } });
      ok('storage blocked: ' + u + ' works', !p.errs.length && await p.locator('.g-header').isVisible(), p.errs);
      if (u === '/') { await p.click('.g-menu-btn'); await p.waitForTimeout(300); await p.locator('.g-menu [data-lang="bn"], .g-menu .lang-btn:nth-child(2), .g-menu .g-lang button:nth-child(2)').first().click(); await p.waitForTimeout(900); ok('storage blocked: Bangla still switches', await p.evaluate(() => document.documentElement.lang) === 'bn' && !p.errs.length, p.errs); }
    }
  },
  'iphone id photo': async b => {
    const init = () => { const f = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb, type, q) { return f.call(this, cb, type === 'image/webp' ? 'image/png' : type, q); }; };
    const p = await open(b, ACC + '#profile', { init, scn: { profile: FULL }, extra: wrap("d.storage.from=()=>({download:async()=>({data:new Blob(['x'],{type:'image/webp'}),error:null}),createSignedUrl:async()=>({data:null}),remove:async()=>({}),upload:async(n,x,o)=>{(window.__up=window.__up||[]).push([n,x.type,x.size,o.contentType]);return {error:null}}})") });
    const has = await p.locator('#idForm').isVisible();
    if (!has) { ok('ID form is open for the iPhone photo test', false, await text(p, '#idState')); return; }
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d'), d = x.createImageData(2400, 1800); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 255; x.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; });
    await p.selectOption('#idType', { index: 1 }); await p.setInputFiles('#idFile1', { name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(png, 'base64') });
    if (await p.locator('#idFile2').isVisible()) await p.setInputFiles('#idFile2', { name: 'IMG_2.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(png, 'base64') });
    await p.click('#idSend'); await p.waitForTimeout(2500); const up = await p.evaluate(() => window.__up || []);
    ok('iPhone ID photo: sent as a small JPEG', up.length && up.every(u => u[1] === 'image/jpeg' && u[3] === 'image/jpeg' && u[2] < 1500000), up.concat([await text(p, '#idMsg')]));
  },
  'long names': async b => {
    const LONG = 'Mohammad Wolfeschlegelsteinhausenbergerdorffwelchevoralternwaren Rahman Chowdhury Al-Mahmud Khandakar Bin Abdullah';
    for (const lang of ['en', 'bn']) for (const h of ['overview', 'profile', 'team', 'trophies', 'settings']) {
      const p = await open(b, ACC + '#' + h, { lang, scn: { profile: { ...FULL, legal_name: LONG, display_name: LONG, school: LONG }, teams: [{ team_id: 't1', team_name: LONG.slice(0, 60), join_code: 'T-ABC234', status: 'forming', is_captain: true, my_status: 'approved', event_name: 'Season 5', category: 'Girls, open age', players: 1, min_players: 6, max_players: 12, starts_on: '2027-02-01' }], roster: [{ player_id: 'u1', name: LONG, player_code: 'OC-RA427', status: 'approved' }] } });
      const w = await p.evaluate(() => { const W = innerWidth, bad = []; document.querySelectorAll('main *').forEach(e => { if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !e.checkVisibility() || e.clientWidth === 1) return; const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); if (r.width && r.right > W + 1) bad.push(e.className + ' ' + e.textContent.trim().slice(0, 20) + ' ' + Math.round(r.right)); }); return { wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, bad: bad.slice(0, 4) }; });
      ok(`very long name: ${h} ${lang}`, w.wide <= 0 && !w.bad.length, w); if (lang === 'en') await p.screenshot({ path: `${O}/bad-long-${h}.png` });
    }
  },
  'language midway': async b => {
    const p = await open(b, ACC, { scn: { session: false } });
    await p.click('[data-tab="signup"]'); await p.fill('#authName', 'Rina Akter'); await p.fill('#authEmail', 'rina@example.com'); await p.fill('#authPassword', 'goodpass123');
    await p.evaluate(() => setLanguage('bn')); await p.waitForTimeout(1200);
    const s = await p.evaluate(() => ({ n: authName.value, e: authEmail.value, w: authPassword.value, t: authTitle.textContent, b: authSubmit.textContent, name: !nameField.hidden }));
    ok('sign up: switching to Bangla keeps what was typed and the sign-up form', s.n && s.e && s.w && s.name && /[ঀ-৿]/.test(s.t) && /[ঀ-৿]/.test(s.b), s);
    const q = await open(b, ACC + '#profile', { scn: { profile: FULL } }); await q.fill('#f_college', 'BUET'); await q.evaluate(() => setLanguage('bn')); await q.waitForTimeout(1500);
    ok('profile: switching language keeps the typing', await q.inputValue('#f_college') === 'BUET', await q.inputValue('#f_college')); ok('language midway: no script errors', !p.errs.length && !q.errs.length, p.errs.concat(q.errs));
    const r = await open(b, '/pages/experiences.html'); await r.fill('#expMessage', 'A long enough story about the final.'); await r.evaluate(() => setLanguage('bn')); await r.waitForTimeout(1000);
    ok('stories: switching language keeps the typing', (await r.inputValue('#expMessage')).startsWith('A long'));
  },
  'back button': async b => {
    const p = await open(b, '/'); await p.click('.g-menu-btn'); await p.waitForTimeout(400); await p.locator('.g-menu a[href*="futsal"]').first().click(); await p.waitForTimeout(900);
    ok('menu link opens the page', /futsal/.test(p.url()), p.url()); await p.goBack(); await p.waitForTimeout(700);
    ok('back from a menu link: home, menu closed, page scrolls', await p.evaluate(() => { const m = document.querySelector('.g-menu'); const shut = !m || m.dataset.open !== 'true'; scrollTo({ top: 600, behavior: 'instant' }); return shut && scrollY > 300; }));
    await p.click('.g-menu-btn'); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300);
    ok('back with the menu open closes the menu and stays on the page', await p.evaluate(() => document.querySelector('.g-menu').dataset.open) === 'false' && p.url() === B + '/', p.url());
    await p.click('.g-menu-btn'); await p.waitForTimeout(300); await p.click('.g-menu-close'); await p.waitForTimeout(300); await p.click('.g-menu-btn'); await p.waitForTimeout(300);
    ok('menu opens again after closing', await p.evaluate(() => document.querySelector('.g-menu').dataset.open) === 'true');
    const q = await open(b, ACC + '#overview', { scn: { profile: FULL } }); await q.click('.acctx-bar a[data-section=profile]'); await q.waitForTimeout(200); await q.click('.acctx-bar a[data-section=settings]'); await q.waitForTimeout(200); await q.goBack(); await q.waitForTimeout(300);
    ok('back between My account tabs', await q.locator('#p-profile').isVisible() && !await q.locator('#p-settings').isVisible(), q.url());
    await q.evaluate(() => { location.hash = 'overview'; }); await q.waitForTimeout(300); await q.locator('.idc-open').first().click(); await q.waitForTimeout(500); const shown = await q.evaluate(() => document.documentElement.classList.contains('idc-on')); await q.goBack(); await q.waitForTimeout(500);
    ok('back with the ID card open closes the card', shown && !await q.evaluate(() => document.documentElement.classList.contains('idc-on')) && /account/.test(q.url()), q.url());
  },
  'links': async b => {
    const p = await open(b, ACC + '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', { scn: { session: false } });
    ok('expired link is explained', /expired/.test(await text(p, '#authMsg')), await text(p, '#authMsg'));
    const q = await open(b, ACC + '#error=access_denied&error_description=The+user+denied+your+request', { scn: { session: false } });
    ok('a cancelled Google log in is not called an expired link', /not finished/.test(await text(q, '#authMsg')), await text(q, '#authMsg'));
    const r = await open(b, ACC + '#nonsense', { scn: { profile: FULL } }); ok('unknown tab in the address opens Home', await r.locator('#p-overview').isVisible());
    const s = await open(b, '/pages/legal.html?doc=nothing'); ok('unknown document shows the terms', /Terms/.test(await text(s, '#legalTitle')), await text(s, '#legalTitle'));
    const u = await open(b, '/pages/legal.html?doc=privacy', { route: c => c.route('**/legal/en/*', x => x.abort()) }); ok('document without internet says so', /connection/i.test(await text(u, 'main')), await text(u, 'main'));
  },
  'old browser': async b => {
    // Chrome before 105 and Safari before 15.4: no :has() and no svh. The page must still be readable.
    const old = c => c.route('**/css/*.css', async r => { const q = await r.fetch(); r.fulfill({ response: q, body: (await q.text()).replace(/:has\(/g, ':hasnt(').replace(/(\d)svh/g, '$1xvh') }); });
    for (const u of ['/', '/pages/about.html', '/pages/volleyball.html', ACC]) {
      const p = await open(b, u, { scn: { profile: FULL }, route: old, init: () => { delete window.createImageBitmap; delete window.IntersectionObserver; delete window.ResizeObserver; } });
      const h = await p.evaluate(() => { const r = [...document.querySelectorAll('h1')].find(e => e.checkVisibility()).getBoundingClientRect(); return { top: Math.round(r.top), wide: document.documentElement.scrollWidth - innerWidth }; });
      ok('old browser: ' + u, !p.errs.length && h.wide <= 0 && h.top > 40 && h.top < 640, { h, e: p.errs }); await p.screenshot({ path: `${O}/bad-old-${u.replace(/\W+/g, '')}.png` });
    }
  },
};
(async () => {
  const b = await chromium.launch(); const jobs = Object.keys(T).filter(k => ONLY.test(k));
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const k = jobs.shift(); try { await T[k](b); } catch (e) { ok(k, false, e.message.split('\n').slice(0, 9)); } } }));
  await b.close(); console.log(fails + ' failed'); process.exitCode = fails ? 1 : 0;
})();
