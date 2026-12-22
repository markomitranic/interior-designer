import { TODOS } from './todos'
import { listFiles, MANIFEST, openFolder, readFile, readText, removeEntry, writeFile, type Folder } from '../folder/files'

export type Snapshot = { id: string, createdAt: number, hash: string, thumb: string | null }

const LIMIT = 40
const ROOT = '.studio/history'

const isSource = (path: string) => /\.(m?js|json)$/.test(path) && path !== TODOS && path !== MANIFEST

const pad = (value: number, length = 2) => String(value).padStart(length, '0')

function stamp(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}-${pad(date.getMilliseconds(), 3)}`
}

async function fingerprint(sources: Sources) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(JSON.stringify(sources)))
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function listSnapshots(folder: Folder) {
  const history = await openFolder(folder, ROOT).catch(() => null)
  if (!history) return []

  const found: Snapshot[] = []
  for await (const [id, handle] of history.entries()) {
    if (handle.kind !== 'directory') continue

    const meta = await readText(handle as Folder, 'meta.json').then(JSON.parse).catch(() => null)
    if (!meta) continue

    const thumb = await readFile(handle as Folder, 'thumb.jpg').then(URL.createObjectURL).catch(() => null)
    found.push({ id, createdAt: meta.createdAt, hash: meta.hash, thumb })
  }

  return found.sort((a, b) => b.createdAt - a.createdAt)
}

export type Sources = [path: string, text: string][]

export async function readSources(folder: Folder): Promise<Sources> {
  const files = (await listFiles(folder)).filter(({ path }) => isSource(path))
  return Promise.all(files.map(async ({ path, file }) => [path, await file.text()] as [string, string]))
}

export async function takeSnapshot(folder: Folder, sources: Sources, photograph: () => Promise<Blob>, history: Snapshot[], fold = false) {
  const hash = await fingerprint(sources)
  if (history[0]?.hash === hash) return history

  const [latest, ...older] = history
  const base = fold && latest ? older : history
  if (fold && latest) await removeEntry(folder, `${ROOT}/${latest.id}`).catch(() => null)
  if (base[0]?.hash === hash) return base

  const thumb = await photograph()
  const createdAt = Date.now()
  const id = stamp(new Date(createdAt))
  const target = await openFolder(folder, `${ROOT}/${id}`, true)

  for (const [path, text] of sources) await writeFile(target, `files/${path}`, text)
  await writeFile(target, 'thumb.jpg', thumb)
  await writeFile(target, 'meta.json', `${JSON.stringify({ createdAt, hash, files: sources.map(([path]) => path) }, null, 2)}\n`)

  const next = [{ id, createdAt, hash, thumb: URL.createObjectURL(thumb) }, ...base]
  for (const old of next.slice(LIMIT)) await removeEntry(folder, `${ROOT}/${old.id}`).catch(() => null)

  return next.slice(0, LIMIT)
}

export function snapshotFolder(folder: Folder, snapshot: Snapshot) {
  return openFolder(folder, `${ROOT}/${snapshot.id}/files`)
}

export async function restoreSnapshot(folder: Folder, snapshot: Snapshot) {
  const files = await snapshotFolder(folder, snapshot)
  for (const { path, file } of await listFiles(files)) await writeFile(folder, path, file)
}
