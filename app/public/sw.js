// Smart Store service worker: keeps a copy of the app on the phone so it opens with no internet.
// Only the app itself is cached here (pages, scripts, styles, icons). Store data is kept by the
// app (see src/offline.ts), and requests to Supabase always go to the network.
// Replaced with the build id when the app is built, so each deploy installs a fresh copy on phones.
const BUILD = 'dev'
const CACHE = `smart-store-app-${BUILD}`
// Some servers add "Vary" headers to these files; the saved copy is still the right one.
const MATCH = { ignoreVary: true }
const SHELL = ['/', '/index.html', '/logo.svg', '/favicon.png', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest']

/** Cache the page and every script/style it loads, so the very first visit is enough. */
async function cacheShell() {
  const cache = await caches.open(CACHE)
  await cache.addAll(SHELL)
  const html = await (await fetch('/index.html', { cache: 'no-cache' })).text()
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
  await cache.addAll(assets)
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  // The update check must always ask the server.
  if (url.pathname === '/version.json' || url.pathname === '/sw.js') return

  // Pages: try the network (to get updates), fall back to the saved app.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone()
          void caches.open(CACHE).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html', MATCH)),
    )
    return
  }

  // Built files have their content hash in the name, so a saved copy is always right.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(url.pathname, MATCH).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone()
            void caches.open(CACHE).then((c) => c.put(req, copy))
            return res
          }),
      ),
    )
    return
  }

  // Everything else (icons, manifest): saved copy first, refresh it in the background.
  event.respondWith(
    caches.match(req, MATCH).then((hit) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            void caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        })
        .catch(() => hit)
      return hit || fresh
    }),
  )
})
