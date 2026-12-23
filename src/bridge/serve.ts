import { readFile, type Folder } from '../folder/files'

type Mount = { root: Folder, fallback: Folder | null, served: Set<string>, missing: Set<string> }

const mounts = new Map<number, Mount>()

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const decode = (part: string) => part.replace(/(%[0-9a-f]{2})+/gi, decodeURIComponent)

async function respond(path: string) {
  const [, , version, ...rest] = path.split('/')
  const relative = rest.map(decode).join('/')
  const mount = mounts.get(Number(version))

  const file = mount && await readFile(mount.root, relative)
    .catch(() => mount.fallback ? readFile(mount.fallback, relative) : null)
    .catch(() => null)

  if (!file) {
    mount?.missing.add(relative)
    return { status: 404, body: `${relative} is not in this project.` }
  }

  mount.served.add(relative)
  return { status: 200, body: await file.arrayBuffer() }
}

async function answer({ data, ports: [port] }: MessageEvent<{ path: string }>) {
  const reply = await respond(data.path).catch(() => ({ status: 500, body: `${data.path} could not be read.` }))
  port.postMessage(reply, typeof reply.body === 'string' ? [] : [reply.body])
}

export async function startServing() {
  if (!('serviceWorker' in navigator)) throw new Error('This browser has no service workers, which the viewer needs to load your model.')

  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  navigator.serviceWorker.onmessage = answer

  for (let tries = 0; !navigator.serviceWorker.controller; tries++) {
    if (tries > 100) throw new Error('The viewer could not start its file server. Reload the page to try again.')
    registration.active?.postMessage('claim')
    await sleep(50)
  }
}

export function mount(version: number, root: Folder, fallback: Folder | null = null) {
  const served = new Set<string>()
  const missing = new Set<string>()
  mounts.set(version, { root, fallback, served, missing })
  return { url: `/project/${version}/`, served, missing }
}
