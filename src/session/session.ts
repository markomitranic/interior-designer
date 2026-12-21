import type { Object3D, Vector3Tuple } from 'three'
import { watch } from '../bridge/watch'
import type { Folder } from '../folder/files'
import { excerpt, type SceneError } from '../runtime/errors'
import { loadScene, type Log } from '../runtime/load'
import { listSnapshots, readSources, restoreSnapshot, snapshotFolder, takeSnapshot, type Snapshot } from '../studio/history'
import { readChoices, writeChoices } from '../studio/choices'
import { answerLooks, LOOK_REQUEST } from '../studio/look'
import { readNotes, writeNotes, type Note } from '../studio/notes'
import { writePhotos, writeSelection, writeStatus, writeView } from '../studio/report'
import { emptyLayout, LAYOUT, readLayout, without, writeLayout, type Layout } from '../studio/layout'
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
  selected: string[]
  group: string | null
  groupable: boolean
  movable: boolean
  notes: Note[]
  placing: boolean
  draft: Draft | null
  history: Snapshot[]
  preview: Snapshot | null
}

const REST_MS = 700
const CLICK_SLOP = 5

const affectsModel = (path: string) => path !== 'notes.json' && path !== LAYOUT && path !== LOOK_REQUEST && !path.endsWith('.md')

const sameNames = (a: string[], b: string[]) => a.length === b.length && a.every(name => b.includes(name))

function toggled(selected: string[], members: string[]) {
  if (members.every(name => selected.includes(name))) return selected.filter(name => !members.includes(name))
  return [...selected, ...members.filter(name => !selected.includes(name))]
}

function freeGroupName(groups: Layout['groups']) {
  let number = 1
  while (`Group ${number}` in groups) number++
  return `Group ${number}`
}

type Loaded = { logs: Log[], levels: number[], decisions: Decision[] }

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
    daylight: 'auto',
    plan: true,
    selection: null,
    selected: [],
    group: null,
    groupable: false,
    movable: false,
    notes: [],
    placing: false,
    draft: null,
    history: [],
    preview: null,
  })

  const viewer = createViewer(canvas)
  let layout = emptyLayout
  let written = ''
  let past: Layout[] = []
  let future: Layout[] = []
  let loaded: Loaded = { logs: [], levels: [], decisions: [] }
  let folding = false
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
    else if (changed.includes(LAYOUT)) enqueue(relayout)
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

  const groupOf = (name: string) => Object.keys(layout.groups).find(group => layout.groups[group].includes(name)) ?? null

  const isPiece = (name: string) => {
    const object = viewer.findByName(name)
    return Boolean(object && viewer.isPiece(object))
  }

  function select(names: string[], primary: Object3D | null = null, point?: Vector3Tuple | null) {
    const objects = names.flatMap(name => viewer.findByName(name) ?? [])
    const selected = objects.map(object => object.name)
    const focus = primary && selected.includes(primary.name) ? primary : objects.at(-1) ?? null
    const previous = store.get().selection
    const described = focus && viewer.describe(focus)
    const at = point === undefined && previous?.name === described?.name ? previous?.point : point
    const selection = described && { ...described, point: at ?? described.centre }
    const group = Object.keys(layout.groups).find(name => sameNames(layout.groups[name], selected)) ?? null

    viewer.highlight(objects)
    const pieces = selected.filter(isPiece).length
    store.set({ selection, selected, group, groupable: !group && pieces > 1, movable: pieces > 0 })
    return selection
  }

  const reselect = (moved = false) => select(store.get().selected, null, moved ? null : undefined)

  function adopt(next: Layout, text: string) {
    if (text === written) return false

    written = text
    layout = next
    past = []
    future = []
    return true
  }

  function setLayout(next: Layout) {
    layout = next
    viewer.arrange(next)
    reselect(true)
    enqueue(async () => { written = await writeLayout(folder, next) })
  }

  function commit(next: Layout) {
    if (store.get().preview) return

    past = [...past, layout]
    future = []
    setLayout(next)
  }

  function undo() {
    const previous = past.at(-1)
    if (!previous || store.get().preview) return

    past = past.slice(0, -1)
    future = [...future, layout]
    setLayout(previous)
  }

  function redo() {
    const next = future.at(-1)
    if (!next || store.get().preview) return

    future = future.slice(0, -1)
    past = [...past, layout]
    setLayout(next)
  }

  function group() {
    const members = store.get().selected.filter(isPiece)
    if (members.length < 2) return

    const { groups } = without({ objects: {}, groups: layout.groups }, members)
    commit({ ...layout, groups: { ...groups, [freeGroupName(groups)]: members } })
  }

  function ungroup() {
    const chosen = store.get().group
    if (!chosen) return

    commit({ ...layout, groups: Object.fromEntries(Object.entries(layout.groups).filter(([name]) => name !== chosen)) })
  }

  const stopArranging = viewer.onArranged(placements => commit({ ...layout, objects: { ...layout.objects, ...placements } }))

  function unplacedLogs(names: string[]): Log[] {
    return names.map(name => ({ level: 'warn', text: `layout.json places “${name}”, but nothing in the model has that name.` }))
  }

  async function show(root: Folder, fallback: Folder | null, preview: Snapshot | null) {
    const result = await loadScene(root, fallback)
    const read = await readLayout(root)
    await choicesReady
    if (disposed) return null

    const fail = async (error: SceneError) => {
      store.set({ error: { ...error, excerpt: await excerpt(root, error) } })
      return { ok: false as const, error, logs: result.logs }
    }

    if (!result.ok) return fail(result.error)
    if (read.error) return fail(read.error)
    if (!preview) adopt(read.layout, read.text)

    const shown = viewer.show(result.model, preview ? read.layout : layout)
    viewer.setEditable(!preview)
    result.logs.push(...unplacedLogs(shown.unplaced))
    reselect()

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

    loaded = { logs: result.logs, levels: result.levels, decisions: result.decisions }
    await record(sources, false)
  }

  async function relayout() {
    const { error, preview } = store.get()
    if (preview || !store.get().updatedAt) return

    const read = await readLayout(folder)
    if (read.error || error) return reload()

    if (adopt(read.layout, read.text)) {
      const unplaced = viewer.arrange(layout)
      loaded = { ...loaded, logs: [...loaded.logs.filter(log => !log.text.startsWith('layout.json places')), ...unplacedLogs(unplaced)] }
      reselect(true)
    }

    await record(await readSources(folder), true)
  }

  async function record(sources: Awaited<ReturnType<typeof readSources>>, arranged: boolean) {
    await historyReady
    const photograph = () => viewer.photograph('overview', 480, 'image/jpeg')
    const [latest] = store.get().history
    const history = await takeSnapshot(folder, sources, photograph, store.get().history, arranged && folding)
    const added = history.length > 0 && !store.get().history.includes(history[0])
    folding = arranged && (added || (folding && history[0] === latest))
    store.set({ history })

    await writePhotos(folder, viewer)
    await writeStatus(folder, { ok: true, ...loaded, objects: viewer.inventory() })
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

  function click(clientX: number, clientY: number, adding: boolean) {
    const hit = viewer.pick(clientX, clientY)

    if (store.get().placing) {
      if (hit) store.set({ placing: false, draft: { at: hit.point, object: hit.object?.name ?? null } })
      return
    }

    if (!hit?.object) {
      if (!adding) select([])
      return
    }

    const { object, point } = hit
    const { selected } = store.get()
    const inGroup = groupOf(object.name)
    const alone = selected.length === 1 && selected[0] === object.name
    const members = inGroup && !alone ? layout.groups[inGroup] : [object.name]
    const selection = select(adding ? toggled(selected, members) : members, object, point)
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
    click(event.clientX, event.clientY, event.shiftKey)
  }

  function focus(event: MouseEvent) {
    const hit = viewer.pick(event.clientX, event.clientY)
    if (!hit?.object) return

    if (store.get().plan) select([hit.object.name], hit.object, hit.point)
    else viewer.focus(hit.object)
  }

  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', track)
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('dblclick', focus)

  return {
    store,
    viewer,

    clearSelection: () => select([]),
    undo,
    redo,
    group,
    ungroup,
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
      const kept = store.get().choices[decision]
      const gone = viewer.piecesLeftOut(decision, kept)

      await acceptOption(folder, decision, kept)
      if (gone.length) setLayout(without(layout, gone))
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
      stopArranging()
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointermove', track)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('dblclick', focus)
      viewer.dispose()
    },
  }
}

export type Session = ReturnType<typeof createSession>
