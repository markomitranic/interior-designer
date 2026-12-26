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

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('message', event => event.data === 'claim' && self.clients.claim())

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== location.origin || !url.pathname.startsWith('/project/')) return

  event.respondWith(serve(event.clientId, url.pathname))
})

async function serve(clientId, path) {
  const client = await self.clients.get(clientId)
  if (!client) return new Response('No open tab serves this project.', { status: 404 })

  const channel = new MessageChannel()
  const answer = new Promise(resolve => {
    channel.port1.onmessage = ({ data }) => resolve(data)
  })

  client.postMessage({ path }, [channel.port2])
  const { status, body } = await answer
  const extension = path.split('.').pop().toLowerCase()

  return new Response(body, {
    status,
    headers: {
      'content-type': types[extension] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    },
  })
}
