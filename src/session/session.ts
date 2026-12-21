import type { Object3D, Vector3Tuple } from 'three'
import { watch } from '../bridge/watch'
import type { Folder } from '../folder/files'
import { excerpt, type SceneError } from '../runtime/errors'
import { loadScene } from '../runtime/load'
import { listSnapshots, readSources, restoreSnapshot, snapshotFolder, takeSnapshot, type Snapshot } from '../studio/history'
import { readChoices, writeChoices } from '../studio/choices'
import { answerLooks, LOOK_REQUEST } from '../studio/look'
import { readNotes, writeNotes, type Note } from '../studio/notes'
import { writePhotos, writeSelection, writeStatus, writeView } from '../studio/report'
import { chosenIn } from '../viewer/decisions'
import { createViewer, type Choices, type Daylight, type Decision, type Described, type WallMode } from '../viewer/viewer'
import { createStore } from './store'

export type Selection = Described & { point: Vector3Tuple }

export type Draft = { at: Vector3Tuple, object: string | null }

export type ShownError = SceneError & { excerpt: { number: number, text: string }[] | null }

export type SessionState = {
  updatedAt: number | null
  error: ShownError | null
  levels: number[]
  levelNames: Record<number, string>
  level: number | null
  hasWalls: boolean
  decisions: Decision[]
  choices: Choices
  walls: WallMode
  daylight: Daylight
  plan: boolean
  selection: Selection | null
  notes: Note[]
  placing: boolean
  draft: Draft | null
  history: Snapshot[]
  preview: Snapshot | null
}

const REST_MS = 700
const CLICK_SLOP = 5

const affectsModel = (path: string) => path !== 'notes.json' && path !== LOOK_REQUEST && !path.endsWith('.md')

export function createSession(folder: Folder, canvas: HTMLCanvasElement) {
  const store = createStore<SessionState>({
    updatedAt: null,
    error: null,
    levels: [],
    levelNames: {},
    level: null,
    hasWalls: false,
    decisions: [],
    choices: {},
    walls: 'cutaway',
    daylight: 'day',
    plan: false,
    selection: null,
    notes: [],
    placing: false,
    draft: null,
    history: [],
    preview: null,
  })

  const viewer = createViewer(canvas)
  let queue: Promise<unknown> = Promise.resolve()
  let disposed = false
  let rest: ReturnType<typeof setTimeout> | undefined

  const enqueue = (task: () => Promise<unknown>) => {
    queue = queue.then(task).catch(error => console.error(error))
    return queue
  }

  const historyReady = listSnapshots(folder).then(history => store.set({ history }))

  let saved: Choices = {}
  const choicesReady = readChoices(folder).then(read => {
    saved = read
    viewer.setChoices(saved)
  })

  const stopWatching = watch(folder, changed => {
    if (changed.includes('notes.json')) enqueue(refreshNotes)
    if (changed.some(affectsModel)) enqueue(reload)
    if (changed.includes(LOOK_REQUEST)) enqueue(() => answerLooks(folder, viewer))
  })

  const stopListening = viewer.onCameraChange(() => {
    clearTimeout(rest)
    rest = setTimeout(() => {
      const { error, updatedAt, preview } = store.get()
      if (error || !updatedAt || preview) return
      enqueue(() => writeView(folder, viewer))
    }, REST_MS)
  })

  async function refreshNotes() {
    store.set({ notes: await readNotes(folder) })
  }

  function select(picked: { object: Object3D | null, point: Vector3Tuple } | null) {
    const selection = picked?.object ? { ...viewer.describe(picked.object), point: picked.point } : null

    viewer.highlight(picked?.object ?? null)
    store.set({ selection })
    return selection
  }

  async function show(root: Folder, fallback: Folder | null, preview: Snapshot | null) {
    const result = await loadScene(root, fallback)
    await choicesReady
    if (disposed) return null

    if (!result.ok) {
      store.set({ error: { ...result.error, excerpt: await excerpt(root, result.error) } })
      return result
    }

    const shown = viewer.show(result.model)
    const previous = store.get().selection
    select(previous && { object: viewer.findByName(previous.name), point: previous.point })

    store.set({
      error: null,
      updatedAt: Date.now(),
      preview,
      levels: shown.levels,
      levelNames: shown.levelNames,
      level: shown.level,
      hasWalls: shown.hasWalls,
      decisions: shown.decisions,
      choices: chosenIn(shown.decisions, saved),
    })

    return { ...result, levels: shown.levels, decisions: shown.decisions }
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
    await writeStatus(folder, { ok: true, logs: result.logs, levels: result.levels, decisions: result.decisions, objects: viewer.inventory() })
  }

  function choose(decision: string, option: string) {
    saved = { ...saved, [decision]: option }
    viewer.setChoices(saved)
    store.set(state => ({ choices: chosenIn(state.decisions, saved) }))

    enqueue(async () => {
      await writeChoices(folder, store.get().choices)
      const { error, preview } = store.get()
      if (!error && !preview) await writePhotos(folder, viewer)
    })
  }

  async function preview(snapshot: Snapshot) {
    await show(await snapshotFolder(folder, snapshot), folder, snapshot)
  }

  function click(clientX: number, clientY: number) {
    const hit = viewer.pick(clientX, clientY)

    if (store.get().placing) {
      if (hit) store.set({ placing: false, draft: { at: hit.point, object: hit.object?.name ?? null } })
      return
    }

    const selection = select(hit)
    if (selection) enqueue(() => writeSelection(folder, selection))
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

  let travel = 0

  function press() {
    travel = 0
  }

  function track(event: PointerEvent) {
    if (event.buttons) travel += Math.hypot(event.movementX, event.movementY)
  }

  function release(event: PointerEvent) {
    if (event.button !== 0 || travel > CLICK_SLOP) return
    click(event.clientX, event.clientY)
  }

  function focus(event: MouseEvent) {
    const hit = viewer.pick(event.clientX, event.clientY)
    if (hit?.object) viewer.focus(hit.object)
  }

  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', track)
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('dblclick', focus)

  return {
    store,
    viewer,

    clearSelection: () => select(null),
    setWalls(walls: WallMode) {
      viewer.setWalls(walls)
      store.set({ walls })
    },
    setLevel(level: number | null) {
      viewer.setLevel(level)
      store.set({ level })
    },
    setDaylight(daylight: Daylight) {
      viewer.setDaylight(daylight)
      store.set({ daylight })
    },
    tryOption(decision: string, option: string | null) {
      viewer.setChoices(option ? { ...saved, [decision]: option } : saved)
    },
    choose,
    accept: async (decision: string) => {
      const { acceptOption } = await import('../studio/accept')
      return acceptOption(folder, decision, store.get().choices[decision])
    },
    setPlan(plan: boolean) {
      viewer.setPlan(plan)
      store.set({ plan })
    },

    startNote: () => store.set({ placing: true, draft: null }),
    noteAtSelection() {
      const selection = store.get().selection
      if (selection) store.set({ placing: false, draft: { at: selection.point, object: selection.name } })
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

    dispose() {
      disposed = true
      clearTimeout(rest)
      stopWatching()
      stopListening()
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointermove', track)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('dblclick', focus)
      viewer.dispose()
    },
  }
}

export type Session = ReturnType<typeof createSession>
