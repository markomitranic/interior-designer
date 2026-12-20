import type { Object3D } from 'three'
import { watch } from '../bridge/watch'
import type { Folder } from '../folder/files'
import { excerpt, type SceneError } from '../runtime/errors'
import { loadScene } from '../runtime/load'
import { listSnapshots, readSources, restoreSnapshot, snapshotFolder, takeSnapshot, type Snapshot } from '../studio/history'
import { readNotes, writeNotes, type Note } from '../studio/notes'
import { writePhotos, writeSelection, writeStatus, writeView } from '../studio/report'
import { createViewer, type Described, type WallMode } from '../viewer/viewer'
import { createStore } from './store'

export type Selection = Described & { point: number[] | null }

export type Draft = { at: number[], object: string | null }

export type ShownError = SceneError & { excerpt: { number: number, text: string }[] | null }

export type SessionState = {
  phase: 'loading' | 'live' | 'error'
  updatedAt: number | null
  reloads: number
  hasModel: boolean
  error: ShownError | null
  levels: number[]
  levelNames: Record<number, string>
  level: number | null
  hasWalls: boolean
  walls: WallMode
  plan: boolean
  selection: Selection | null
  notes: Note[]
  placing: boolean
  draft: Draft | null
  history: Snapshot[]
  preview: Snapshot | null
}

const REST_MS = 700

const affectsModel = (path: string) => path !== 'notes.json' && !path.endsWith('.md')

export function createSession(folder: Folder, canvas: HTMLCanvasElement) {
  const store = createStore<SessionState>({
    phase: 'loading',
    updatedAt: null,
    reloads: 0,
    hasModel: false,
    error: null,
    levels: [],
    levelNames: {},
    level: null,
    hasWalls: false,
    walls: 'cutaway',
    plan: false,
    selection: null,
    notes: [],
    placing: false,
    draft: null,
    history: [],
    preview: null,
  })

  const viewer = createViewer(canvas)
  let selected: Object3D | null = null
  let queue: Promise<unknown> = Promise.resolve()
  let disposed = false
  let rest: ReturnType<typeof setTimeout> | undefined

  const enqueue = (task: () => Promise<unknown>) => {
    queue = queue.then(task).catch(error => console.error(error))
    return queue
  }

  const historyReady = listSnapshots(folder).then(history => store.set({ history }))

  const stopWatching = watch(folder, ({ changed }) => {
    if (changed.includes('notes.json')) enqueue(refreshNotes)
    if (changed.some(affectsModel)) enqueue(reload)
  })

  const stopListening = viewer.onCameraChange(() => {
    clearTimeout(rest)
    rest = setTimeout(() => {
      if (store.get().phase !== 'live' || store.get().preview) return
      enqueue(() => writeView(folder, viewer))
    }, REST_MS)
  })

  async function refreshNotes() {
    store.set({ notes: await readNotes(folder) })
  }

  function select(object: Object3D | null, point: number[] | null = null) {
    selected = object
    viewer.highlight(object)
    store.set({ selection: object ? { ...viewer.describe(object), point } : null })
  }

  async function show(root: Folder, fallback: Folder | null, preview: Snapshot | null) {
    const result = await loadScene(root, fallback)
    if (disposed) return null

    if (!result.ok) {
      store.set({ phase: 'error', error: { ...result.error, excerpt: await excerpt(root, result.error) } })
      return result
    }

    const shown = viewer.show(result.model)
    const keep = selected?.name ? viewer.findByName(selected.name) : null
    select(keep, keep ? store.get().selection?.point ?? null : null)

    store.set(state => ({
      phase: 'live',
      error: null,
      updatedAt: Date.now(),
      reloads: state.reloads + 1,
      hasModel: true,
      preview,
      levels: shown.levels,
      levelNames: shown.levelNames,
      level: shown.level,
      hasWalls: shown.hasWalls,
    }))

    return { ...result, levels: shown.levels }
  }

  async function reload() {
    const sources = await readSources(folder)
    const result = await show(folder, null, null)
    if (!result) return

    if (!result.ok) {
      await writeStatus(folder, { ok: false, error: result.error, logs: result.logs })
      return
    }

    await historyReady
    const photograph = () => viewer.photograph('overview', 480, 'image/jpeg')
    store.set({ history: await takeSnapshot(folder, sources, photograph, store.get().history) })

    await writePhotos(folder, viewer)
    await writeStatus(folder, { ok: true, logs: result.logs, levels: result.levels, objects: viewer.inventory() })
  }

  async function preview(snapshot: Snapshot) {
    await show(await snapshotFolder(folder, snapshot), folder, snapshot)
  }

  function click(clientX: number, clientY: number) {
    const hit = viewer.pick(clientX, clientY)
    const point = hit ? hit.point.toArray().map(value => Math.round(value * 1000) / 1000) : null

    if (store.get().placing) {
      if (point) store.set({ placing: false, draft: { at: point, object: hit?.object?.name ?? null } })
      return
    }

    select(hit?.object ?? null, point)
    const selection = store.get().selection
    if (selection?.point) enqueue(() => writeSelection(folder, { ...selection, point: selection.point! }))
  }

  async function saveNote(text: string) {
    const draft = store.get().draft
    if (!draft || !text.trim()) return

    const note: Note = { id: crypto.randomUUID(), text: text.trim(), at: draft.at, object: draft.object, createdAt: new Date().toISOString() }
    const notes = [...await readNotes(folder), note]
    store.set({ notes, draft: null })
    await writeNotes(folder, notes)
  }

  async function deleteNote(id: string) {
    const notes = (await readNotes(folder)).filter(note => note.id !== id)
    store.set({ notes })
    await writeNotes(folder, notes)
  }

  return {
    store,
    viewer,

    click,
    focus: (clientX: number, clientY: number) => {
      const hit = viewer.pick(clientX, clientY)
      if (hit?.object) viewer.focus(hit.object)
    },
    clearSelection: () => select(null),
    frame: () => viewer.frame(),
    resetCamera: () => viewer.resetCamera(),
    setWalls(walls: WallMode) {
      viewer.setWalls(walls)
      store.set({ walls })
    },
    setLevel(level: number) {
      viewer.setLevel(level)
      store.set({ level })
    },
    setPlan(plan: boolean) {
      viewer.setPlan(plan)
      store.set({ plan })
    },

    startNote: () => store.set({ placing: true, draft: null }),
    noteAtSelection() {
      const selection = store.get().selection
      if (selection?.point) store.set({ placing: false, draft: { at: selection.point, object: selection.name } })
    },
    cancelNote: () => store.set({ placing: false, draft: null }),
    saveNote: (text: string) => enqueue(() => saveNote(text)),
    deleteNote: (id: string) => enqueue(() => deleteNote(id)),

    preview: (snapshot: Snapshot) => enqueue(() => preview(snapshot)),
    backToLive: () => enqueue(reload),
    restore: (snapshot: Snapshot) => enqueue(async () => {
      await restoreSnapshot(folder, snapshot)
      await reload()
    }),

    screenshot: () => viewer.screenshot(),

    dispose() {
      disposed = true
      clearTimeout(rest)
      stopWatching()
      stopListening()
      viewer.dispose()
    },
  }
}

export type Session = ReturnType<typeof createSession>
