/* Bağlantı kesikken de açılsın: önce ağ, olmazsa saklanan kopya. Yalnızca bu sayfanın kendi dosyaları. */
'use strict';
const NAME = 'tek-tus-yeter-1', FILES = ['./', 'index.html', 'src/style.css', 'src/corpus.js', 'src/engine.js', 'src/app.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('tek-tus-yeter-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(NAME).then((c) => fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => c.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error()))));
});
