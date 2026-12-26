import { listFiles, openFolder, readFile, writeFile, type Folder } from '../folder/files'
import { createStore } from '../session/store'
import type { Viewer } from '../viewer/viewer'
import { plain } from './todos'

const ROOT = '.studio/thumbnails'

const pathOf = (name: string) => `${ROOT}/${plain(name)}.webp`

export const thumbnailsIn = async (folder: Folder) => listFiles(await openFolder(folder, ROOT), `${ROOT}/`)

export function createThumbnails(folder: Folder, viewer: Viewer, enqueue: (task: () => Promise<unknown>) => Promise<unknown>, codeSavedAt: () => number) {
  const store = createStore<Record<string, string>>({})
  const opened = new Map<string, Promise<void>>()
  const pictured = new Map<string, string>()

  function show(name: string, picture: Blob) {
    const before = store.get()[name]
    store.set({ [name]: URL.createObjectURL(picture) })
    if (before) URL.revokeObjectURL(before)
  }

  async function open(name: string) {
    const look = viewer.lookOf(name)
    const file = await readFile(folder, pathOf(name)).catch(() => null)
    if (!file?.size) return
    show(name, file)
    if (file.lastModified >= codeSavedAt() && !viewer.isAdjustable(name)) pictured.set(name, look)
  }

  async function renew(name: string) {
    const look = viewer.lookOf(name)
    if (pictured.get(name) === look) return
    const picture = await viewer.portrait(name)
    if (!picture) return
    show(name, picture)
    pictured.set(name, look)
    await writeFile(folder, pathOf(name), picture)
  }

  async function want(name: string) {
    if (!opened.has(name)) opened.set(name, open(name))
    await opened.get(name)
    enqueue(() => renew(name))
  }

  const refresh = () => [...opened.keys()].forEach(want)

  return { store, want, refresh, dispose: () => Object.values(store.get()).forEach(URL.revokeObjectURL) }
}
