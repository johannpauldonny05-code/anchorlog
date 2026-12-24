// AnchorLog service worker: keeps a complete copy of one version of the app, so it opens offline
// and never mixes files from two versions. VERSION must match the version shown in index.html.
const VERSION = '1.8';
const CACHE = 'anchorlog-app-' + VERSION;
const V = '?v=' + VERSION;
const FILES = ['./', 'app.css' + V, 'theme.js' + V, 'shared.js' + V, 'sample.js' + V, 'vendor/qrcode.js' + V, 'authenticator.js' + V, 'approvals.js' + V, 'app.js' + V, 'office.html', 'office.js' + V, 'manifest.webmanifest', 'fonts/barlow-400.woff2', 'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-condensed-600.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // 'reload' skips the browser's own cache, which GitHub Pages lets hold a file for 10 minutes.
    await (await caches.open(CACHE)).addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    // Versions up to 0.7 had no Update button, so replace those at once.
    if ((await caches.keys()).some((k) => /^anchorlog-v\d+$/.test(k))) await self.skipWaiting();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('anchorlog-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const page = req.mode === 'navigate' ? (url.pathname.endsWith('/office.html') ? 'office.html' : './') : req;
  e.respondWith(caches.open(CACHE).then((c) => c.match(page)).then((r) => r || fetch(req)));
});
