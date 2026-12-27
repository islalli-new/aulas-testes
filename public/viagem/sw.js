// Guarda só esta página, para ela abrir mesmo sem sinal na estrada.
const CACHE = 'viagem-v2'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icon.png'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('viagem-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
))
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return
  e.respondWith(caches.match('./').then((r) => r || fetch(e.request)))
})
