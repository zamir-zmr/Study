const CACHE = 'animals-v12'; // bump after every change
const FILES = ['/', '/index.html', '/css/styles.css', '/js/app.js', '/js/live.js', '/js/pwa.js', '/manifest.json',
  '/assets/icons/icon-192.png', '/assets/icons/icon-512.png',
  ...['cat','dog','cow','lion','goat'].map(a => `/assets/sounds/${a}.mp3`)];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.allSettled(FILES.map(f => c.add(f)))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).pathname.startsWith('/api/'))
    return e.respondWith(fetch(e.request).catch(() => Response.json({ error: 'You are offline' }, { status: 503 })));
  if (e.request.method === 'GET')
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
