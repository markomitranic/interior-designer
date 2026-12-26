const types = {
  js: 'text/javascript',
  mjs: 'text/javascript',
  ts: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  wasm: 'application/wasm',
  txt: 'text/plain',
  md: 'text/markdown',
}

const confinement = "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; connect-src 'self' blob: data:; worker-src 'self' blob:"

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('message', event => event.data === 'claim' && self.clients.claim())

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== location.origin) return
  if (event.request.destination === 'worker') event.respondWith(confined(event.request))
  if (url.pathname.startsWith('/project/')) event.respondWith(serve(event.clientId, url.pathname))
})

async function confined(request) {
  const response = await fetch(request)
  const headers = new Headers(response.headers)
  headers.set('content-security-policy', confinement)
  return new Response(response.body, { status: response.status, headers })
}

const ask = (tab, path) => new Promise(resolve => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = ({ data }) => resolve(data)
  tab.postMessage({ path }, [port2])
})

async function serve(clientId, path) {
  const isFromWorker = path.split('/')[2].includes('@')
  const tabs = isFromWorker ? await self.clients.matchAll() : [await self.clients.get(clientId)].filter(Boolean)
  if (!tabs.length) return new Response('No open tab serves this project.', { status: 404 })

  const { status, body } = await Promise.race(tabs.map(tab => ask(tab, path)))
  const extension = path.split('.').pop().toLowerCase()

  return new Response(body, {
    status,
    headers: {
      'content-type': types[extension] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    },
  })
}
