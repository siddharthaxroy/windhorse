// Makes the app work offline. Online, the newest files are always fetched
// first, so after you edit the app a reload is enough to see the change.

const CACHE = 'quiet-bell';
// Add any new file here (npm test checks that nothing is missing).
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/art.js', 'js/bells.js', 'js/chart.js', 'js/crypto.js', 'js/paintings.js', 'js/svg.js',
  'js/stats.js', 'js/store.js', 'js/sync.js', 'js/timer.js', 'js/training.js', 'js/ui.js', 'js/workouts.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // GitHub traffic is never touched or stored here.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const fresh = fetch(request, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(request, { ignoreSearch: true });
    if (!saved) return fresh;
    const slow = new Promise((resolve) => setTimeout(resolve, 3000, saved));
    return Promise.race([fresh.catch(() => saved), slow]);
  })());
});
