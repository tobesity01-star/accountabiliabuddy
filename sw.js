// Keeps the app opening when the signal is bad. Pages and code are fetched
// fresh when online (so updates land straight away) and served from the cache
// when not. Supabase traffic is never cached.
const CACHE = 'accountabiliabuddy-v4';

const SHELL = [
  './',
  'index.html',
  'app.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/actions.js',
  'js/activities.js',
  'js/config.js',
  'js/dates.js',
  'js/format.js',
  'js/pb-week.js',
  'js/state.js',
  'js/stats.js',
  'js/tally.js',
  'js/ui.js',
  'js/views/amount-sheet.js',
  'js/views/daily.js',
  'js/views/hang.js',
  'js/views/pbs.js',
  'js/store/index.js',
  'js/store/demo.js',
  'js/store/supabase.js',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
];

const CACHEABLE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(request));
  } else if (CACHEABLE_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    // no-cache: always check the server for a newer copy, so updates show up.
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return cache.match('index.html');
    throw new Error('Offline and not cached');
  }
}

// Fonts and the pinned Supabase library never change at a given URL.
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}
