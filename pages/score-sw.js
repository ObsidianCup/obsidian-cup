/* OBSIDIAN CUP — keeps a copy of the scoring page on the phone, so it still opens courtside without internet.
   Only this page and its own files; always the newest version when there is internet. Never anything from the database. */
const BOX = 'oc-score-1';
// The very first visit already keeps the page and everything it names, so a phone that loses the signal a minute later can still open it.
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => {
  const box = await caches.open(BOX), home = new URL('score.html', location.href), page = await fetch(home);
  if (!page.ok) return;
  const html = await page.clone().text(), names = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => new URL(m[1], home)).filter(u => u.origin === home.origin && /\.(js|css)$/.test(u.pathname));
  await box.put(home, page);
  await Promise.all(names.map(u => box.add(u.href).catch(() => {})));
})().catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const box = await caches.open(BOX), had = await box.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok && r.type === 'basic') box.put(e.request, r.clone()); return r; });
    if (!had) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => had), new Promise(ok => setTimeout(() => ok(had), 4000))]);
  })());
});
