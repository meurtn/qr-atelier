/* QR-atelier service worker: works offline after the first visit. Raise VERSION after each update. */
const VERSION = 'qra-v9';
const SHELL = [
  './', './index.html', './studio.html', './manifest.webmanifest',
  './css/app.css', './css/fonts.css', './css/studio.css',
  './js/logo.js', './js/qr.js', './js/pdf.js', './js/render.js', './js/app.js',
  './js/studio/store.js', './js/studio/fonts.js', './js/studio/model.js', './js/studio/draw.js',
  './js/studio/sheet.js', './js/studio/editor.js', './js/studio/sheetui.js', './js/studio/main.js',
  './fonts/Quicksand-VF.ttf', './fonts/Sacramento-Regular.ttf',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // pages: network first so updates arrive; the cached copy of that same page when offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  // scripts and styles: network first (checked against the server), so a new version is used at once; cache when offline
  if (/\.(js|css|html|webmanifest)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req))
    );
    return;
  }
  // fonts and icons: cache first, refreshed in the background
  e.respondWith(
    caches.open(VERSION).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }))
  );
});
