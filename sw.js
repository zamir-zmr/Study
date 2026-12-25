const CACHE = 'animals-v14'; // bump after every change
const FILES = ['/', '/index.html', '/css/styles.css', '/js/app.js', '/js/live.js', '/js/pwa.js', '/manifest.json',
  '/assets/icons/icon-192.png', '/assets/icons/icon-512.png',
  ...['cat','dog','cow','lion','goat'].map(a => `/assets/sounds/${a}.mp3`)];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.allSettled(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).pathname.startsWith('/api/'))
    return e.respondWith(fetch(e.request).catch(() => Response.json({ error: 'You are offline' }, { status: 503 })));
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // sounds: cache first. App files: network first, so a new upload never mixes with old files
  if (url.pathname.startsWith('/assets/sounds/'))
    return e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
  e.respondWith(fetch(e.request, url.origin === location.origin ? { cache: 'no-cache' } : {}).then(res => {
    if (res.ok && url.origin === location.origin) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return res;
  }).catch(() => caches.match(e.request)));
});
