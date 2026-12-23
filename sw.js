const prefix = 'more-xq-' + self.registration.scope + '-v'
const cacheName = prefix + '6'
const assets = [
  './',
  'index.html',
  'style.css',
  'app.webmanifest',
  'small.png',
  'icon.png',
  'ink.woff',
  'maple.webp',
  'dark.webp',
  'red.webp',
  'landscape.png',
  'app.js',
  'game.js',
  'rules.js',
  'adjudicate.js',
  'ai.js',
  'worker.js',
  'task.js',
  'audio.js',
  'calls.js',
  'storage.js',
  'icons.js',
  'board.js',
  'puzzles.js',
]
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll(
          assets.map((path) => new Request(new URL(path, self.registration.scope), { cache: 'reload' })),
        ),
      )
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(prefix) && k !== cacheName).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  e.respondWith(
    caches
      .open(cacheName)
      .then((c) => c.match(e.request, { ignoreSearch: true }))
      .then((r) => r || fetch(e.request)),
  )
})

self.addEventListener('message', (event) => {
  if (event.data !== 'check-more-xq') return
  event.waitUntil(
    caches.open(cacheName).then(async (cache) => {
      const files = new Set((await cache.keys()).map((request) => request.url))
      const ready = assets.every((path) => files.has(new URL(path, self.registration.scope).href))
      event.source?.postMessage({ type: 'more-xq-cache', ready })
    }),
  )
})
