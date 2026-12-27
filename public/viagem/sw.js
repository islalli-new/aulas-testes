// Guarda só esta página, para ela abrir mesmo sem sinal na estrada.
const CACHE = 'viagem-v6'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icon.png'].map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith('viagem-') && k !== CACHE)
  await Promise.all(old.map((k) => caches.delete(k)))
  await self.clients.claim()
  // Só para quem está na v1 ou v2, que não têm gravação para interromper: já mostra a tela nova.
  if (!old.some((k) => k === 'viagem-v1' || k === 'viagem-v2')) return
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {})
})()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return
  e.respondWith(caches.match('./').then((r) => r || fetch(e.request)))
})
