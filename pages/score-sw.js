/* OBSIDIAN CUP — keeps a copy of the scoring page on the phone, so it still opens courtside without internet.
   Only this page and its own files; always the newest version when there is internet. Never anything from the database. */
const BOX = 'oc-score-1';
self.addEventListener('install', () => self.skipWaiting());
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
