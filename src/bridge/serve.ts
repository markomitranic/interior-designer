import { readFile, type Folder } from '../folder/files'

type Mount = { root: Folder, fallback: Folder | null, modules: Map<string, string>, asked: Map<string, string | null> }

const mounts: Mount[] = []

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export const decodePath = (path: string) => path.replace(/(%[0-9a-f]{2})+/gi, decodeURIComponent)

export const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')

export const stampOf = ({ lastModified, size }: File) => `${lastModified}:${size}`

async function respond(url: string) {
  const [, , number, ...rest] = url.split('/')
  const path = decodePath(rest.join('/'))
  const mount = mounts[Number(number)]
  const module = mount?.modules.get(path)
  if (module !== undefined) return { status: 200, body: module }

  const file = mount && await readFile(mount.root, path)
    .catch(() => mount.fallback ? readFile(mount.fallback, path) : null)
    .catch(() => null)

  mount?.asked.set(path, file ? stampOf(file) : null)
  if (!file) return { status: 404, body: `${path} is not in this project.` }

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

export function mount(root: Folder, { fallback = null, modules = new Map() }: Partial<Pick<Mount, 'fallback' | 'modules'>> = {}) {
  const asked: Mount['asked'] = new Map()
  const number = mounts.push({ root, fallback, modules, asked }) - 1
  return { number, asked }
}

export const addressOf = (number: number, path: string) => `/project/${number}/${encodePath(path)}`

export const numberIn = (text = '') => Number([...text.matchAll(/\/project\/(\d+)\//g)].at(-1)?.[1] ?? NaN)
