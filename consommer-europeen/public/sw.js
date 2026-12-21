const CACHE = 'ce-v2';
const STATIC = ['/style.css', '/app.js', '/manifest.webmanifest', '/assets/favicon.png', '/assets/logo-white.png', '/assets/eu-stars-pixel.png', '/assets/eu-flag-pixel.png', '/assets/chat-pixel.png', '/assets/zxing.min.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Navigations (HTML) : network-first pour toujours voir la dernière version
  if (e.request.mode === 'navigate' || (url.pathname === '/') || url.pathname.startsWith('/marque/') || url.pathname === '/mentions-legales') {
    e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then((h) => h || caches.match('/'))));
    return;
  }
  // API : network-first avec repli cache
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  // Assets statiques : cache-first
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; })));
});
