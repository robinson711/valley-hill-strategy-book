// Serves the whole app from the phone, so it opens with no signal. VERSION is set by tools/stamp.mjs.
const VERSION = 'a981e736d6';
const PREFIX = 'vhsb-', CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/analysis.js', 'js/app.js', 'js/book.js', 'js/db.js', 'js/diagram.js', 'js/io.js', 'js/log.js', 'js/model.js', 'js/pdf.js', 'js/play.js', 'js/more.js', 'js/review.js', 'js/round.js', 'js/ui.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => { if (!self.registration.active) return self.skipWaiting(); })));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? await c.match('index.html') : null) ?? fetch(e.request)));
});
