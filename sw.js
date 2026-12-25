/*
  Service worker: makes the app work with no internet.

  How it works: on install it downloads every file in ASSETS into a cache.
  After that, every request is answered from the cache first, and only goes
  to the network if the file isn't cached.

  IMPORTANT: when you change any code file and deploy, bump VERSION below.
  The browser only notices an update when this file's bytes change.
  The new version is picked up the next time the app is opened.

  The Camera lab's tracking files (vendor/mediapipe/, about 17 MB) are not
  downloaded on install: they're saved the first time the Camera lab is used.

  Exception: drills.json and audio/voice/clips.json. They're served from the saved copy (so the app opens
  fast and works offline), and a fresh copy is fetched in the background
  whenever there's internet. So after you edit drills.json and push, the
  change shows up the next time the app is opened. No version bump needed.
*/
const VERSION = 'mat-patterns-1';
const CACHE = 'footwork-' + VERSION;

const ASSETS = [
  './',
  'index.html',
  'checks.html',
  'parent.html',
  'camera.html',
  'js/camera-lab.js', 'js/touch-counter.js', 'js/touch-stats.js',
  'js/touch-review.js', 'js/presence.js', 'js/reps.js', 'js/recorder.js', 'js/setup-check.js', 'tests.html', 'js/tests.js',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/checks.js',
  'js/sound.js',
  'js/events.js',
  'js/drills.js',
  'js/profile.js',
  'js/routine.js',
  'js/bests.js',
  'js/metrics.js',
  'js/data.js',
  'js/gate.js',
  'js/parent.js',
  'js/firebase-config.js',
  'js/sync.js',
  'js/diagram.js',
  'js/runner.js',
  'js/main.js',
  'drills.json',
  'audio/voice/clips.json',
  'audio/whistle.wav',
  'icons/icon-180-stripes.png',
  'icons/icon-192-stripes.png',
  'icons/icon-512-stripes.png',
  'icons/icon-maskable-512-stripes.png'
];

// Always download fresh copies when saving a new version. Without this, the
// browser can hand back old copies it kept for a few minutes, and the new
// version would be saved with old files.
function freshRequests(urls) {
  return urls.map((url) => new Request(url, { cache: 'reload' }));
}

// The coach's voice clips are listed in audio/voice/clips.json. Save them all.
async function saveVoiceClips(cache) {
  const res = await cache.match('audio/voice/clips.json');
  const list = res ? (await res.json()).clips || {} : {};
  const files = Object.values(list).map((f) => 'audio/voice/' + f);
  const missing = [];
  for (const f of files) if (!(await cache.match(f))) missing.push(f);
  if (missing.length) await cache.addAll(freshRequests(missing));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(freshRequests(ASSETS)).then(() => saveVoiceClips(cache)))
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
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // "Is there internet?" checks must really go to the network, never the cache.
  if (url.searchParams.has('ping')) return;

  // drills.json and the voice clip list: answer from the saved copy now,
  // refresh it in the background.
  const refreshable = ['drills.json', 'audio/voice/clips.json'].find((f) => url.pathname.endsWith('/' + f));
  if (refreshable) {
    event.respondWith(caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(refreshable);
      const fresh = fetch(req, { cache: 'no-store' })
        .then((res) => { if (res.ok) cache.put(refreshable, res.clone()); return res; })
        .catch(() => null);
      if (saved) {
        event.waitUntil(fresh);
        return saved;
      }
      return (await fresh) || Response.error();
    }));
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      // Not saved yet: get it from the internet, and save a copy for next time.
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        // Offline and not cached: for page loads, fall back to the home page.
        if (req.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      });
    })
  );
});

// Which of the ASSETS are not in the cache?
async function findMissing(cache) {
  const missing = [];
  for (const url of ASSETS) {
    if (!(await cache.match(url))) missing.push(url);
  }
  return missing;
}

// The checklist page asks "what version are you, and is everything saved?"
// If files are missing (iOS can clear them), try to download them again.
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'status') return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let missing = await findMissing(cache);
    let repaired = 0;
    if (missing.length) {
      try {
        await cache.addAll(freshRequests(missing));
        const stillMissing = await findMissing(cache);
        repaired = missing.length - stillMissing.length;
        missing = stillMissing;
      } catch (e) { /* offline: can't repair now */ }
    }
    event.source.postMessage({ type: 'status', version: VERSION, total: ASSETS.length, missing, repaired });
  })());
});
