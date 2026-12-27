// Guarda só esta página, para ela abrir mesmo sem sinal na estrada.
const CACHE = 'viagem-v1'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('./')).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return
  e.respondWith(caches.match('./').then((r) => r || fetch(e.request)))
})
