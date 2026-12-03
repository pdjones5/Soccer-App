/*
  Service worker: makes the app work with no internet.

  How it works: on install it downloads every file in ASSETS into a cache.
  After that, every request is answered from the cache first, and only goes
  to the network if the file isn't cached.

  IMPORTANT: when you change any file and deploy, bump VERSION below.
  The browser only notices an update when this file's bytes change.
  The new version is picked up the next time the app is opened.
*/
const VERSION = 'stage0-3';
const CACHE = 'footwork-' + VERSION;

const ASSETS = [
  './',
  'index.html',
  'checks.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/checks.js',
  'audio/whistle.wav',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Delete caches from older versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n.startsWith('footwork-') && n !== CACHE).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).catch(() => {
        // Offline and not cached: for page loads, fall back to the home page.
        if (req.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      });
    })
  );
});

// The checklist page asks "what version are you, and is everything cached?"
self.addEventListener('message', async (event) => {
  if (!event.data || event.data.type !== 'status') return;
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const url of ASSETS) {
    if (!(await cache.match(url))) missing.push(url);
  }
  event.source.postMessage({ type: 'status', version: VERSION, total: ASSETS.length, missing });
});
