/* MIZAN — Service Worker: كل حاجة أوفلاين بعد أول تحميل */
const VERSION = 'mizan-v18';
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./app.css?v=18",
  "./engine.js?v=18",
  "./store.js?v=18",
  "./charts.js?v=18",
  "./app.js?v=18",
  "./views-home.js?v=18",
  "./views-main.js?v=18",
  "./views-journal.js?v=18",
  "./views-more.js?v=18",
  "./views-settings.js?v=18",
  "./forms.js?v=18",
  "./forms2.js?v=18",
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

  // التنقل (HTML) شبكة أولًا عشان أي إصدار جديد يوصل فورًا، وبيرجع للكاش لو مفيش نت.
  // الأصول نفسها برقم إصدار في الرابط، فالكاش أولًا آمن ومفيش خلط بين نسختين.
  const isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
  if (isNav) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => new Response('', { status: 504, statusText: 'offline' }));
    })
  );
});
