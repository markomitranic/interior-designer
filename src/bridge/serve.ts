import { strip } from '../check/checker'
import { readFile, type Folder } from '../folder/files'
import { decodePath, encodePath, isCode } from '../paths'

type Mount = { root: Folder, fallback: Folder | null, modules: Map<string, string>, isRemote: boolean, asked: Map<string, string | null> }

const mounts: Mount[] = []

const TAB = crypto.randomUUID()

const libraries: Record<string, string> = { three: '/three/three.js', 'interior-designer': '/interior-designer.js' }

const withoutImportMap = (code: string) => code.replace(/(\b(?:from|import)\s*\(?\s*)(['"])(three|interior-designer|three\/addons\/[^'"]+)\2/g, (_, before, quote, name) => `${before}${quote}${libraries[name] ?? `/${name}`}${quote}`)

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export const stampOf = ({ lastModified, size }: File) => `${lastModified}:${size}`

async function respond(url: string) {
  const [, , number, ...rest] = url.split('/')
  const path = decodePath(rest.join('/'))
  const mount = mounts[parseInt(number)]
  const module = mount?.modules.get(path)
  if (module !== undefined) return { status: 200, body: module }

  const file = mount && await readFile(mount.root, path)
    .catch(() => mount.fallback ? readFile(mount.fallback, path) : null)
    .catch(() => null)

  mount?.asked.set(path, file ? stampOf(file) : null)
  if (!file) return { status: 404, body: `${path} is not in this project.` }

  if (!isCode(path)) return { status: 200, body: await file.arrayBuffer() }
  const code = await strip(path, await file.text())
  return { status: 200, body: mount.isRemote ? withoutImportMap(code) : code }
}

async function answer({ data, ports: [port] }: MessageEvent<{ path: string }>) {
  const [, tab = TAB] = data.path.split('/')[2].split('@')
  if (tab !== TAB) return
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

export function mount(root: Folder, { fallback = null, modules = new Map(), isRemote = false }: Partial<Omit<Mount, 'root' | 'asked'>> = {}) {
  const asked: Mount['asked'] = new Map()
  const number = mounts.push({ root, fallback, modules, isRemote, asked }) - 1
  return { number, asked }
}

export const missingFrom = (asked: Mount['asked']) => [...asked].flatMap(([path, stamp]) => stamp ? [] : [path])

export const addressOf = (number: number, path: string) => `/project/${number}${mounts[number].isRemote ? `@${TAB}` : ''}/${encodePath(path)}`

export const numberIn = (text = '') => Number([...text.matchAll(/\/project\/(\d+)\//g)].at(-1)?.[1] ?? NaN)
