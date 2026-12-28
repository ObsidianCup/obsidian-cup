// Link-preview images (WhatsApp, Messenger, Facebook): one 1200 x 630 picture per
// page, in the site's own style, made from the site's photos, fonts and the
// owner's drawings. Run with the site served on localhost:8765:
//   node scripts/build_share_images.js
// Writes assets/og/<page>.jpg. Needs Playwright (NODE_PATH to its folder).
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGES = [
  // file, kicker, title, photo (or null), drawing
  ['home', 'Volleyball and futsal · Dhaka', 'A stage for every corner of Bangladesh', 'hero-spike.webp', 'jump'],
  ['volleyball', 'Seasons 1 to 4', 'Volleyball', 'champions-team.webp', 'jump'],
  ['futsal', 'Girls’ futsal · Season 1', 'Futsal', 'futsal-team.webp', 'fb-strike'],
  ['tournaments', 'Champions, awards, teams', 'Every season so far', 'trophies.webp', 'set'],
  ['rules', 'Eligibility, levels, match format', 'Tournament rules', null, 'dig'],
  ['faq', 'Players, captains, parents', 'Questions', null, 'set'],
  ['about', 'Who we are', 'About Obsidian Cup', 'huddle.webp', 'jump'],
  ['register', 'Season 5', 'Register your team', 'jump-at-net.webp', 'jump'],
  ['experiences', 'In their words', 'Player stories', 'team-celebrating.webp', 'set'],
  ['fixtures', 'Live during tournaments', 'Fixtures', 'ball-over-net.webp', 'dig'],
  ['account', 'Your player card', 'Make your player account', null, 'jump'],
];
const html = (kicker, title, photo, art) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:U;font-weight:600;src:url(/assets/fonts/unbounded-latin-600-normal.woff2)}
@font-face{font-family:F;font-weight:400;src:url(/assets/fonts/figtree-latin-400-normal.woff2)}
@font-face{font-family:F;font-weight:500;src:url(/assets/fonts/figtree-latin-500-normal.woff2)}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;background:#0b1012;color:#eeeae3;font-family:F,sans-serif;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(70% 90% at 15% 0%,rgba(215,233,236,.18),transparent 60%)}
.photo{position:absolute;right:0;top:0;width:58%;height:100%;background:url(/assets/photos/${photo}) center/cover;filter:saturate(.9) contrast(1.05) brightness(.8);
 -webkit-mask:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.15) 12%,#000 55%);mask:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.15) 12%,#000 55%)}
.photo::after{content:"";position:absolute;inset:0;background:rgba(11,16,18,.25)}
.art{position:absolute;right:${photo ? '6%' : '4%'};bottom:-4%;height:${photo ? '70%' : '108%'};aspect-ratio:.7;background:#d7e9ec;opacity:${photo ? '.22' : '.16'};
 -webkit-mask:url(/assets/lineart/${art}.svg) center/contain no-repeat;mask:url(/assets/lineart/${art}.svg) center/contain no-repeat}
.txt{position:absolute;left:72px;top:0;bottom:0;width:640px;display:flex;flex-direction:column;justify-content:center;gap:22px}
.k{font-size:24px;font-weight:500;letter-spacing:.06em;color:#9fd8e6;text-transform:uppercase}
h1{font-family:U;font-weight:600;font-size:${title.length > 26 ? 64 : 88}px;line-height:.98;letter-spacing:-.03em}
.brand{position:absolute;left:72px;bottom:56px;display:flex;align-items:center;gap:16px;font-family:U;font-weight:600;font-size:26px}
.brand img{width:56px;filter:brightness(0) invert(.93)}
.line{position:absolute;left:72px;right:72px;bottom:130px;height:1px;background:linear-gradient(90deg,rgba(215,233,236,.35),transparent)}
</style></head><body><div class="glow"></div>${photo ? '<div class="photo"></div>' : ''}<div class="art"></div>
<div class="txt"><p class="k">${kicker}</p><h1>${title}</h1></div><div class="line"></div>
<div class="brand"><img src="/assets/logo-oc.svg" alt="">Obsidian Cup</div></body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [file, kicker, title, photo, art] of PAGES) {
    await p.route('http://localhost:8765/__og', r => r.fulfill({ contentType: 'text/html', body: html(kicker, title, photo, art) }));
    await p.goto('http://localhost:8765/__og', { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(ROOT, 'assets/og', file + '.jpg'), type: 'jpeg', quality: 82 });
    await p.unroute('http://localhost:8765/__og');
    console.log('wrote assets/og/' + file + '.jpg');
  }
  await b.close();
})();
