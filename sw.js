/* Service worker: aplikacja działa offline. Po zmianie plików podbij numer w VERSION. */
const VERSION = 'budzet-v1';
const FILES = ['./', 'index.html', 'app.css', 'parser.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      // nawigacje z parametrami (?text=…) trafiają do tej samej strony głównej
      let hit = await cache.match(req, { ignoreSearch: true });
      if (!hit && req.mode === 'navigate') hit = await cache.match(new URL('index.html', self.registration.scope).href);
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok && req.mode !== 'navigate') cache.put(req, res.clone());
          if (res && res.ok && req.mode === 'navigate' && !url.search) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      const res = await net;
      return res || new Response('Brak połączenia', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    })
  );
});
