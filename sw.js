/* MIZAN — Service Worker: كل حاجة أوفلاين بعد أول تحميل */
const VERSION = 'mizan-v13';
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./app.css?v=13",
  "./engine.js?v=13",
  "./store.js?v=13",
  "./charts.js?v=13",
  "./app.js?v=13",
  "./views-home.js?v=13",
  "./views-main.js?v=13",
  "./views-journal.js?v=13",
  "./views-more.js?v=13",
  "./views-settings.js?v=13",
  "./forms.js?v=13",
  "./forms2.js?v=13",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
