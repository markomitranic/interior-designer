import type { Object3D, Vector3Tuple } from 'three'
import { stampOf } from '../bridge/serve'
import { watch } from '../bridge/watch'
import { CHECK_REQUEST, listFiles, LOOK_REQUEST, MANIFEST, readFile, removeEntry, writeFile } from '../folder/files'
import type { Opened } from '../folder/projects'
import { entriesIn } from '../paths'
import type { Fields, Value } from '../kit/adjustable'
import { excerpt, type SceneError } from '../runtime/errors'
import { check } from '../check/checker'
import { holders } from '../kit/flags'
import { createLoader, type Loaded as Built, type Log } from '../runtime/load'
import { hasReplaced, keepReplaced, replacedBy } from '../studio/replaced'
import { readSources, type Sources } from '../studio/sources'
import { readChoices, writeChoices } from '../studio/choices'
import { photoFileOf, requestFor, type Product } from '../studio/ikea'
import { answerLooks } from '../studio/look'
import { activeIn, deleteTodo, isNote, markDone, markRead, NEW_FINISH, NEW_PIECE, pathOf, reactivate, readHeartbeat, readTodos, sendMessage, startTodo, unmarkDone, type Attachment, type Spot, type Todo } from '../studio/todos'
import { readTapes, writeTapes } from '../studio/tapes'
import { createThumbnails } from '../studio/thumbnails'
import { unusedIn, writePhotos, writeSelection, writeStatus, writeView } from '../studio/report'
import { emptyLayout, freeCopyName, freeGroupName, LAYOUT, isSame, placement as placed, readLayout, stowed, withChanges, without, writeLayout, type Layout, type Placement } from '../studio/layout'
import { chosenIn } from '../viewer/decisions'
import type { Shelf } from '../kit/finishes'
import { startClock, type Pace } from './clock'
import { COPENHAGEN, whenAt, type Place, type Season, type Weather, type When } from '../viewer/sun'
import { createViewer, FIELD_OF_VIEW, type Arranged, type Choices, type Daylight, type Decision, type Described, type Finish, type Item, type Level, type Look, type WallMode } from '../viewer/viewer'
import { lengthOf, type Keys, type Ruler, type Tape } from '../viewer/ruler'
import { createStore } from './store'

export type Selection = Described & { point: Vector3Tuple, fields: Fields | null }

export type ShownError = SceneError & { excerpt: { number: number, text: string }[] | null }

export type Mode = 'edit' | 'view'

export type Tool = 'pan' | 'select' | 'measure' | 'note' | 'paint'

export type Brush = { finish: string | null, on: Shelf }

export type Panel = 'library' | 'finishes' | 'camera' | 'todo' | 'help'

export type Presence = 'away' | 'listening' | 'working' | 'quiet'

export type Talk = ({ at: 'list' } | { at: 'piece' } | { at: 'finish', on: Shelf } | { at: 'product', product: Product } | { at: 'placing' } | { at: 'spot', spot: Spot } | { at: 'todo', id: string } | { at: 'decision', name: string }) & { quiet?: boolean }

export type Compose = { text: string, attachments: Attachment[] }

type Stamps = Record<string, string>

export type SessionState = {
  updatedAt: number | null
  building: boolean
  error: ShownError | null
  levels: number[]
  levelNames: Record<number, string>
  level: number
  decisions: Decision[]
  choices: Choices
  walls: WallMode
  daylight: Daylight
  season: Season
  weather: Weather
  pace: Pace
  when: When
  place: Place | null
  flat: boolean
  wantFlat: boolean
  panning: boolean
  mode: Mode
  framing: boolean
  panel: Panel
  inside: boolean
  items: Item[]
  item: string | null
  finishes: Finish[]
  brush: Brush | null
  sidebarOpen: boolean
  fieldOfView: number
  quality: Level | null
  selection: Selection | null
  selected: string[]
  group: string | null
  groupable: boolean
  movable: boolean
  todos: Todo[]
  settled: Todo[]
  settling: string[]
  talk: Talk
  composing: Record<string, Compose>
  drawing: boolean
  presence: Presence
  isEditing: boolean
  changed: boolean
  canUndo: boolean
  canRedo: boolean
  ruler: Ruler | null
  tapes: Tape[]
  tape: string | null
  isNew: boolean
}

const SIDEBAR_OPEN = 'sidebar-open'
const QUALITY = 'quality'
const CLOCK = 'clock'

const keptQuality = () => ([1, 2, 3] as const).find(level => String(level) === localStorage.getItem(QUALITY)) ?? null
const REST_MS = 700
const CLICK_SLOP = 5
const DOUBLE_CLICK_MS = 400
const PRESENCE_MS = 2000
const HEARTBEAT_FRESH = 30_000
const BETWEEN_TODOS = 60_000
const QUIET_AFTER = 180_000
const SHORTEST_TAPE = 0.005

const LIST: Talk = { at: 'list' }
const ASIDE: Talk = { at: 'list', quiet: true }
const nothing: Compose = { text: '', attachments: [] }

export const openTodoIn = ({ talk }: SessionState) => talk.at === 'todo' ? talk.id : null

export function attachedIn({ talk, selected }: SessionState) {
  const pinned = talk.at === 'spot' ? talk.spot.object : null
  return pinned ? [pinned, ...selected.filter(name => name !== pinned)] : selected
}

export const looseIn = ({ decisions, todos }: Pick<SessionState, 'decisions' | 'todos'>) => decisions.filter(({ todo }) => !activeIn(todos).some(({ id }) => id === todo))

export const waitingIn = (state: SessionState) =>
  state.todos.filter(({ unread }) => unread).length + looseIn(state).filter(({ name }) => state.talk.at !== 'decision' || state.talk.name !== name).length

export const settlingName = (todo: string | null, decisions: Decision[]) => todo ?? decisions[0].name

export const inTodoPanel = ({ panel, sidebarOpen }: SessionState) => panel === 'todo' && sidebarOpen

export const isWritingInModel = (state: SessionState) => state.talk.at === 'spot' || (state.talk.at === 'todo' && !inTodoPanel(state))

function boxOf({ talk }: SessionState) {
  if (talk.at === 'todo') return talk.id
  if (talk.at === 'product') return talk.product.number
  if (talk.at === 'decision') return `decision ${talk.name}`
  return 'new'
}

export const composedIn = (state: SessionState) => state.composing[boxOf(state)] ?? nothing

export function canSend(state: SessionState) {
  const { text, attachments } = composedIn(state)
  return Boolean(text.trim() || attachments.length || state.talk.at === 'product')
}

function worded(talk: Talk, text: string) {
  if (talk.at === 'piece') return `${NEW_PIECE}${text}`
  if (talk.at === 'finish') return `${NEW_FINISH[talk.on]}${text}`
  if (talk.at === 'product') return `${requestFor(talk.product)}\n\n${text}`
  if (talk.at === 'decision') return `About the decision “${talk.name}”: ${text}`
  return text
}

export const activeTool = ({ ruler, brush, talk, panning }: SessionState): Tool =>
  panning ? 'pan' : brush ? 'paint' : ruler ? 'measure' : talk.at === 'placing' ? 'note' : 'select'

function createQueue() {
  let last: Promise<unknown> = Promise.resolve()

  return (task: () => Promise<unknown>) => {
    last = last.then(task).catch(error => console.error(error))
    return last
  }
}

const affectsModel = (path: string) => !isNote(path) && path !== LAYOUT && !path.startsWith('.studio/') && !path.endsWith('.md')

const sameNames = (a: string[], b: string[]) => a.length === b.length && a.every(name => b.includes(name))

function toggled(selected: string[], members: string[]) {
  if (members.every(name => selected.includes(name))) return selected.filter(name => !members.includes(name))
  return [...selected, ...members.filter(name => !selected.includes(name))]
}

type Loaded = { errors: SceneError[], logs: Log[], alwaysRemade: string[], levels: number[], decisions: Decision[], served: () => Set<string> }

export function createSession({ folder, demo }: Pick<Opened, 'folder' | 'demo'>, canvas: HTMLCanvasElement) {
  const store = createStore<SessionState>({
    updatedAt: null,
    building: true,
    error: null,
    levels: [],
    levelNames: {},
    level: 0,
    decisions: [],
    choices: {},
    walls: 'cutaway',
    daylight: 'auto',
    season: 'summer',
    weather: 'sunny',
    pace: localStorage.getItem(CLOCK) === 'paused' ? 'paused' : 'normal',
    when: whenAt(COPENHAGEN, 'summer', 11),
    place: null,
    flat: false,
    wantFlat: false,
    panning: false,
    mode: 'edit',
    framing: false,
    panel: 'todo',
    inside: false,
    items: [],
    item: null,
    finishes: [],
    brush: null,
    sidebarOpen: localStorage.getItem(SIDEBAR_OPEN) !== 'no',
    fieldOfView: FIELD_OF_VIEW,
    quality: keptQuality(),
    selection: null,
    selected: [],
    group: null,
    groupable: false,
    movable: false,
    todos: [],
    settled: [],
    settling: [],
    talk: LIST,
    composing: {},
    drawing: false,
    presence: 'away',
    isEditing: false,
    changed: false,
    canUndo: false,
    canRedo: false,
    ruler: null,
    tapes: [],
    tape: null,
    isNew: true,
  })

  const viewer = createViewer(canvas)
  viewer.onTime(when => store.set({ when }))
  const stopClock = startClock(() => store.get().pace, () => store.get().when, hours => {
    viewer.setDaylight(hours)
    store.set({ daylight: hours })
  })
  viewer.chooseQuality(store.get().quality)
  const loadLive = createLoader(folder, viewer.hold)
  let layout = emptyLayout
  let filed = { layout: emptyLayout, text: '' }
  let past: Layout[] = []
  let future: Layout[] = []
  let loaded: Loaded = { errors: [], logs: [], alwaysRemade: [], levels: [], decisions: [], served: () => new Set() }
  let checked: { errors: SceneError[], logs: Log[], used: string[] } = { errors: [], logs: [], used: [] }
  let shown: Stamps = {}
  let reported: Stamps = {}
  let findings: Arranged = { unplaced: [], guessed: {}, misfits: {} }
  let live: Sources = []
  let arranging = false
  let settlements = 0
  let disposed = false
  let rest: ReturnType<typeof setTimeout> | undefined
  let changedAt = 0
  let brokenAt = 0
  let codeSavedAt = 0

  const enqueue = createQueue()
  const enqueueTodo = createQueue()
  const enqueueLooks = createQueue()
  const thumbnails = createThumbnails(folder, viewer, createQueue(), () => codeSavedAt)

  const lookAtHouse = (look: Look) => new Promise<Blob>((resolve, reject) => enqueue(async () => {
    if (store.get().error) return reject(new Error('Your last save isn’t in the model yet, because .studio/status.json lists errors in it. Fix those first, or this shows you the version before.'))
    await viewer.look(look).then(resolve, reject)
  }))

  const attempt = (task: () => Promise<unknown>) => new Promise<string | null>(resolve => enqueueTodo(() => task().then(
    () => resolve(null),
    error => {
      console.error(error)
      resolve((error as Error).message)
    },
  )))

  hasReplaced(folder).then(has => has && store.set({ isNew: false }))

  readTapes(folder).then(tapes => store.set({ tapes }))

  let saved: Choices = {}
  const choicesReady = readChoices(folder).then(read => {
    saved = read
    viewer.setChoices(saved)
  })

  const stopWatching = watch(folder, changed => {
    changedAt = Date.now()
    if (changed.some(isNote)) refreshTodos()
    enqueue(follow)
    if (changed.includes(LOOK_REQUEST)) enqueueLooks(() => answerLooks(folder, lookAtHouse))
    enqueue(answerCheck)
  })

  let switchedAt = 0
  const justSwitched = () => performance.now() - switchedAt < DOUBLE_CLICK_MS

  const stopListening = viewer.onCameraChange(() => {
    const inside = viewer.isInside()
    const mode = viewer.isWalking() ? 'view' : 'edit'
    const flat = viewer.isFlat()
    const wantFlat = viewer.wantFlat()
    const before = store.get()
    if (mode !== before.mode) switchedAt = performance.now()
    if (flat !== before.flat || mode !== before.mode) viewer.refresh()
    if (viewer.level() !== before.level) standOn(viewer.level())
    if (inside !== before.inside || mode !== before.mode || flat !== before.flat || wantFlat !== before.wantFlat) {
      store.set({ inside, mode, flat, wantFlat })
    }

    clearTimeout(rest)
    rest = setTimeout(() => {
      const { error, updatedAt, mode } = store.get()
      if (error || !updatedAt || mode === 'view') return
      enqueue(() => writeView(folder, viewer))
    }, REST_MS)
  })

  let reading = 0

  async function refreshTodos() {
    const current = ++reading
    const { todos, settled } = await readTodos(folder)
    if (disposed || current !== reading) return

    const open = openTodoIn(store.get())
    store.set(({ talk }) => ({
      todos: todos.map(todo => todo.id === open ? markRead(todo) : todo),
      settled,
      talk: open && !todos.some(({ id }) => id === open) ? LIST : talk,
    }))
    await refreshPresence()
  }

  async function refreshPresence() {
    const heartbeat = await readHeartbeat(folder) ?? 0
    const { todos } = store.get()
    const now = Date.now()
    const working = todos.find(({ state }) => state === 'working')
    const answeredAt = Math.max(0, ...todos.flatMap(({ messages }) => messages.filter(({ author }) => author === 'ai').map(({ sentAt }) => sentAt)))

    const presence: Presence = working
      ? now - Math.max(working.startedAt ?? 0, changedAt) > QUIET_AFTER ? 'quiet' : 'working'
      : now - heartbeat < HEARTBEAT_FRESH || (heartbeat > 0 && now - answeredAt < BETWEEN_TODOS) ? 'listening' : 'away'

    if (!disposed && presence !== store.get().presence) store.set({ presence })
  }

  const todosReady = refreshTodos()
  const ticking = setInterval(() => {
    refreshPresence()
    if (store.get().isEditing && Date.now() - brokenAt > QUIET_AFTER) store.set({ isEditing: false })
  }, PRESENCE_MS)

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
    const selection = described && { ...described, point: at ?? described.centre, fields: viewer.fieldsOf(focus) }
    const group = Object.keys(layout.groups).find(name => sameNames(layout.groups[name], selected)) ?? null

    viewer.highlight(objects)
    const pieces = selected.filter(isPiece).length
    const item = selection && viewer.originalOf(selection.name)
    store.set({ selection, selected, group, groupable: !group && pieces > 1, movable: pieces > 0, item, ...(selected.length > 0 && { ruler: null, brush: null }) })
    return selection
  }

  function reselect(moved = false) {
    const { selected, selection, item } = store.get()
    const items = viewer.items()
    const kept = select(selected, selection && viewer.findByName(selection.name), moved ? null : undefined)
    store.set({ items })
    if (!kept && items.some(({ name }) => name === item)) store.set({ item })
  }

  function adopt(next: Layout, text: string) {
    if (text === filed.text) return false

    const before = filed.layout
    const rebase = (steps: Layout[]) => steps
      .map(step => withChanges(step, before, next))
      .filter((step, at, all) => !isSame(step, all[at + 1] ?? layout))

    layout = withChanges(next, before, layout)
    filed = { layout: next, text }
    if (!isSame(layout, next)) enqueue(saveLayout)
    past = rebase(past)
    future = rebase(future)
    store.set({ canUndo: past.length > 0, canRedo: future.length > 0 })
    return true
  }

  function rearrange() {
    findings = viewer.arrange(layout)
    reselect(true)
    thumbnails.refresh()
  }

  async function saveLayout() {
    const read = await readLayout(folder)
    if (read.error) return
    if (adopt(read.layout, read.text)) rearrange()
    if (isSame(layout, filed.layout)) return

    const next = layout
    filed = { layout: next, text: await writeLayout(folder, next) }
  }

  function setLayout(next: Layout) {
    layout = next
    rearrange()
    store.set({ changed: true, canUndo: past.length > 0, canRedo: future.length > 0 })
    enqueue(saveLayout)
  }

  function commit(next: Layout) {
    past = [...past, layout]
    future = []
    setLayout(next)
  }

  function undo() {
    const previous = past.at(-1)
    if (!previous) return

    past = past.slice(0, -1)
    future = [...future, layout]
    setLayout(previous)
  }

  function redo() {
    const next = future.at(-1)
    if (!next) return

    future = future.slice(0, -1)
    past = [...past, layout]
    setLayout(next)
  }

  function group() {
    const members = store.get().selected.filter(isPiece)
    if (members.length < 2) return

    const { groups } = without({ ...layout, objects: {} }, members)
    commit({ ...layout, groups: { ...groups, [freeGroupName(groups)]: members } })
  }

  function ungroup() {
    const chosen = store.get().group
    if (!chosen) return

    commit({ ...layout, groups: Object.fromEntries(Object.entries(layout.groups).filter(([name]) => name !== chosen)) })
  }

  function place(name: string, placement: Placement) {
    const { stowed: _, ...kept } = layout.objects[name] ?? {}
    commit({ ...layout, objects: { ...layout.objects, [name]: { ...kept, ...placement } } })
    showPiece(name)
    select([name])
  }

  function duplicate() {
    const names = store.get().selected.filter(isPiece)
    if (!names.length) return

    const { x, z } = viewer.beside()
    const objects = { ...layout.objects }
    const props = { ...layout.props }
    const copies = names.map(name => {
      const { at, ...from } = objects[name]
      const original = from.copyOf ?? name
      const copy = freeCopyName(objects, original)
      objects[copy] = { ...from, ...placed([at[0] + x, at[1], at[2] + z], from.turn), copyOf: original }
      if (name in props) props[copy] = props[name]
      return copy
    })

    const groups = copies.length > 1 && store.get().group ? { ...layout.groups, [freeGroupName(layout.groups)]: copies } : layout.groups
    commit({ ...layout, objects, groups, props })
    select(copies)
  }

  function stow() {
    const names = store.get().selected.filter(isPiece)
    if (names.length) commit(stowed(layout, names))
  }

  function takeOut(item: string) {
    const { at, turn } = layout.objects[item]
    place(item, { at, turn })
  }

  function showItem(item: string) {
    const standing = Object.keys(layout.objects).filter(name => viewer.originalOf(name) === item && isPiece(name))
    const [first] = standing
    if (!standing.some(name => store.get().selected.includes(name))) {
      if (first) showPiece(first)
      select(first ? [first] : [])
    }
    store.set({ item })
  }

  function carry(item: string) {
    setPanning(false)
    store.set({ brush: null })

    viewer.carry(item, placement => {
      if (!placement) return
      const inUse = !layout.objects[item].stowed
      const name = inUse ? freeCopyName(layout.objects, item) : item
      place(name, { ...placement, ...(inUse && { copyOf: item }) })
    })
  }

  const stopArranging = viewer.onArranged(placements => commit({
    ...layout,
    objects: { ...layout.objects, ...Object.fromEntries(Object.entries(placements).map(([name, placement]) => [name, { ...layout.objects[name], ...placement }])) },
  }))

  function arrangedLogs({ unplaced, guessed, misfits }: Arranged): Log[] {
    const missing = unplaced.map((name): Log => {
      const original = layout.objects[name]?.copyOf
      const text = original
        ? `layout.json places “${name}” as a copy of “${original}”, but nothing in the model has that name.`
        : `layout.json places “${name}”, but nothing in the model has that name.`
      return { level: 'warn', text }
    })

    const unfit = Object.values(misfits).flat().map((text): Log => ({ level: 'warn', text }))
    const guesses = Object.entries(guessed).map(([name, held]) => `“${name}”: '${held}'`)
    if (!guesses.length) return [...missing, ...unfit]
    return [...missing, ...unfit, { level: 'warn', text: `userData.heldBy is missing or isn’t one of ${holders.map(holder => `'${holder}'`).join(', ')}, so the app guessed. Set the right one in the code of each piece: ${guesses.join(', ')}.` }]
  }

  const finishesOn = (side: Shelf) => store.get().finishes.filter(({ on }) => on === side).map(({ name }) => name)

  const strayLogs = () => viewer.strays().map((text): Log => ({ level: 'warn', text }))

  const paintLogs = () => viewer.unpaintable().map((text): Log => ({ level: 'warn', text }))

  const looseLogs = () => looseIn({ decisions: loaded.decisions, todos: store.get().todos }).map(({ name }): Log =>
    ({ level: 'warn', text: `The decision “${name}” belongs to no open to-do. Give it the folder name of the to-do it answers, decide('${name}', { … }, { todo: '…' }), or build one option without decide.` }))

  function twinLogs(names: string[]) {
    const twins = Object.keys(layout.objects).filter(name => names.indexOf(name) !== names.lastIndexOf(name))
    return twins.map((name): Log => ({ level: 'warn', text: `More than one thing in the model is called “${name}”, and layout.json moves only the first. Give each its own name, or build it once and add copies to layout.json with copyOf.` }))
  }

  async function show(load: () => Promise<Built>) {
    store.set({ building: true })
    try {
      return await build(load)
    } finally {
      requestAnimationFrame(() => requestAnimationFrame(() => store.set({ building: false })))
    }
  }

  async function build(load: () => Promise<Built>) {
    const settlementsBefore = settlements
    const [read] = await Promise.all([readLayout(folder), choicesReady, todosReady])
    if (read.error) return { model: null, errors: [read.error], logs: [] }
    const result = await load()
    if (disposed) return null
    if (!result.model) return { ...result, model: null }
    adopt(read.layout, read.text)

    const shown = viewer.show(result.model, layout)
    findings = shown.arranged
    reselect()

    const isOutdated = settlements !== settlementsBefore
    const decisions = isOutdated ? store.get().decisions : shown.decisions

    store.set(({ talk, todos, brush }) => ({
      error: null,
      isEditing: false,
      updatedAt: Date.now(),
      levels: shown.levels,
      levelNames: shown.levelNames,
      level: shown.level,
      place: shown.place,
      decisions,
      finishes: shown.finishes,
      brush: brush && (brush.finish === null || shown.finishes.some(({ name, on }) => name === brush.finish && on === brush.on)) ? brush : null,
      choices: chosenIn(decisions, saved),
      talk: talk.at === 'decision' && !looseIn({ decisions, todos }).some(({ name }) => name === talk.name) ? LIST : talk,
    }))

    const bent = shown.bentMirrors.map((name): Log => ({ level: 'warn', text: `userData.mirror only works on flat glass, but part of “${name}” that has it is curved or thicker than 2 cm. Give the glass its own mesh and material.` }))
    return { ...result, logs: [...result.logs, ...bent], levels: shown.levels, decisions: shown.decisions }
  }

  const stamps = async (): Promise<Stamps> => Object.fromEntries((await listFiles(folder)).flatMap(({ path, file }) => path === LAYOUT || affectsModel(path) ? [[path, stampOf(file)]] : []))

  const isCurrent = async (seen: Stamps) => isSame(await stamps(), seen)

  const unchecked = ({ message }: Error) => ({ errors: [{ message: `The check couldn’t run. ${message} Reload the page to try again.`, file: null, line: null, column: null }], logs: [], used: [] })

  const withExcerpt = async ([error]: SceneError[]) => ({ ...error, excerpt: await excerpt(folder, error) })

  async function report(seen: Stamps, status: Parameters<typeof writeStatus>[1]) {
    if (!await isCurrent(seen)) return
    await writeStatus(folder, status)
    reported = seen
    await answerCheck()
  }

  const requestedAt = () => readFile(folder, CHECK_REQUEST).then(stampOf, () => null)

  async function answerCheck() {
    const asked = await requestedAt()
    if (asked && await isCurrent(reported) && asked === await requestedAt()) await removeEntry(folder, CHECK_REQUEST).catch(() => null)
  }

  async function holdBack(seen: Stamps, errors: SceneError[], logs: Log[]) {
    brokenAt ||= Date.now()
    const isEditing = store.get().updatedAt !== null && errors[0].file !== LAYOUT && Date.now() - brokenAt < QUIET_AFTER
    store.set({ error: await withExcerpt(errors), isEditing })
    await report(seen, { errors, logs })
  }

  async function reload() {
    const mustPass = store.get().updatedAt !== null
    const seen = await stamps()
    const sources = await readSources(folder)
    const checking = check(sources).catch(unchecked)
    if (mustPass) {
      const { errors, logs } = await checking
      if (errors.length) return holdBack(seen, errors, logs)
    }

    codeSavedAt = Math.max(0, ...Object.entries(codeIn(seen)).map(([path, stamp]) => path === MANIFEST ? 0 : parseInt(stamp)))
    const result = await show(() => loadLive(sources, mustPass))
    const found = await checking
    if (!result || disposed) return
    if (!result.model) return holdBack(seen, found.errors.length ? found.errors : result.errors, [...result.logs, ...found.logs])

    brokenAt = 0
    shown = seen
    checked = found
    loaded = result
    await writePhotos(folder, viewer)
    await describe(seen, sources)
  }

  const codeIn = ({ [LAYOUT]: _, ...code }: Stamps) => code

  const usedByHouse = () => new Set([...loaded.served(), ...checked.used].map(path => path.normalize()))

  function touchesHouse(seen: Stamps) {
    const used = usedByHouse()
    const paths = Object.keys({ ...shown, ...seen }).filter(path => path !== LAYOUT && seen[path] !== shown[path])
    return paths.some(path => used.has(path.normalize()) || entriesIn([path]).includes(path))
  }

  async function follow() {
    const seen = await stamps()
    if (isSame(seen, reported)) return

    const read = await readLayout(folder)
    const isSameCode = isSame(codeIn(seen), codeIn(reported))
    if (read.error || store.get().error || touchesHouse(seen)) return reload()

    const sources = await readSources(folder)
    if (!isSameCode) checked = await check(sources).catch(unchecked)
    if (checked.errors.length) return reload()
    if (seen[LAYOUT] === reported[LAYOUT]) return describe(seen, sources)

    if (adopt(read.layout, read.text)) rearrange()
    await writePhotos(folder, viewer)
    await describe(seen, sources)
  }

  async function keepOlder(sources: Sources) {
    const replaced = replacedBy(sources, live)
    live = sources
    if (!replaced.length) return

    const isArranged = replaced.every(([path]) => path === LAYOUT)
    if (!isArranged || !arranging) await keepReplaced(folder, replaced)
    arranging = isArranged
    store.set({ isNew: false })
  }

  async function describe(seen: Stamps, sources: Sources) {
    await keepOlder(sources)
    const { alwaysRemade, levels, decisions } = loaded
    const objects = viewer.inventory()
    await report(seen, {
      alwaysRemade,
      levels,
      decisions,
      errors: [...checked.errors, ...loaded.errors],
      logs: [...loaded.logs, ...checked.logs, ...arrangedLogs(findings), ...twinLogs(objects.map(({ name }) => name)), ...strayLogs(), ...paintLogs(), ...looseLogs()],
      objects,
      surfaces: viewer.surfaces(),
      finishes: { walls: finishesOn('walls'), floors: finishesOn('floors') },
      storage: viewer.stored(),
      unused: await unusedIn(folder, usedByHouse()),
    })
  }

  function choose(decision: string, option: string) {
    saved = { ...saved, [decision]: option }
    viewer.setChoices(saved)

    const { selected } = store.get()
    const left = selected.filter(viewer.isShowing)
    if (left.length < selected.length) select(left)

    store.set(state => ({ choices: chosenIn(state.decisions, saved), items: viewer.items(), changed: true }))

    enqueue(async () => {
      await writeChoices(folder, store.get().choices)
      if (!store.get().error) await writePhotos(folder, viewer)
    })
  }

  function setTapes(tapes: Tape[]) {
    store.set({ tapes, tape: null, changed: true })
    enqueue(() => writeTapes(folder, tapes))
  }

  const addTape = (tape: Tape) => setTapes([...store.get().tapes, tape])

  function measure({ from }: Ruler, clientX: number, clientY: number, keys: Keys) {
    const reading = viewer.measure(clientX, clientY, from, keys)
    if (!reading) return

    const { end, axis } = reading
    if (!from) return store.set({ ruler: { from: end } })
    if (lengthOf({ from: from.at, to: end.at }) < SHORTEST_TAPE) return

    const onOnePiece = from.on !== undefined && from.on.object === end.on?.object
    addTape({ id: crypto.randomUUID(), level: store.get().level, from: from.at, to: end.at, fromOn: from.on, toOn: end.on, axis: onOnePiece ? undefined : axis })
    store.set({ ruler: { from: null } })
  }

  function pickBrush({ finish, on }: Brush) {
    const { brush } = store.get()
    if (brush?.finish === finish && brush.on === on) return store.set({ brush: null })
    if (viewer.isWalking()) viewer.stopWalking()
    setPanning(false)
    select([])
    putTalkAside()
    store.set({ brush: { finish, on }, ruler: null })
  }

  function paint({ finish, on }: Brush, clientX: number, clientY: number, wholeRoom: boolean) {
    const next = viewer.painted(viewer.brushAt(clientX, clientY, on, wholeRoom), finish)
    if (JSON.stringify(next) !== JSON.stringify(layout.paint)) commit({ ...layout, paint: next })
  }

  function click({ clientX, clientY, shiftKey: shift, ctrlKey }: PointerEvent) {
    const { ruler, brush, tape, panning } = store.get()
    if (tape) store.set({ tape: null })
    if (panning) return
    if (brush) return paint(brush, clientX, clientY, shift)
    if (ruler) return measure(ruler, clientX, clientY, { shiftKey: shift, ctrlKey })

    const hit = viewer.pick(clientX, clientY)

    if (store.get().talk.at === 'placing') {
      if (hit) store.set({ talk: { at: 'spot', spot: spotAt(hit.point, hit.part?.name ?? null) } })
      return
    }

    const { selected } = store.get()
    const outside = !hit?.object || !selected.includes(hit.object.name)
    if (!shift && outside && selected.length) return select([])
    if (!hit?.object) return select([])

    const { object, point } = hit
    const inGroup = groupOf(object.name)
    const alone = selected.length === 1 && selected[0] === object.name
    const members = inGroup && !alone ? layout.groups[inGroup] : [object.name]
    const selection = select(shift ? toggled(selected, members) : members, object, point)
    if (selection) enqueue(() => writeSelection(folder, selection))
  }

  function spotAt(at: Vector3Tuple, object: string | null): Spot {
    const offset = object && viewer.offsetIn(object, at)
    return { at, object, ...(offset && { offset }) }
  }

  function compose(change: Partial<Compose>) {
    store.set(state => ({ composing: { ...state.composing, [boxOf(state)]: { ...composedIn(state), ...change } } }))
  }

  function spotIn({ talk, selection, updatedAt }: SessionState): Spot | null {
    if (talk.at === 'spot') return talk.spot
    if (talk.at !== 'list' || !updatedAt) return null
    return selection ? spotAt(selection.point, selection.name) : { at: viewer.standing(), object: null, standing: true }
  }

  function detachObject(name: string) {
    const { talk, selected } = store.get()
    if (talk.at === 'spot' && talk.spot.object === name) store.set({ talk: { at: 'spot', spot: { at: viewer.pointOf(talk.spot), object: null } } })
    if (selected.includes(name)) select(selected.filter(other => other !== name))
  }

  async function send() {
    const state = store.get()
    const { talk } = state
    const composed = composedIn(state)
    const text = composed.text.trim()
    if (!canSend(state)) return null

    const box = boxOf(state)
    const spot = spotIn(state)
    const photograph = state.updatedAt ? viewer.photograph('view', 1280, 'image/jpeg') : null
    const view = state.updatedAt ? { ...viewer.viewpoint(), level: state.level, selected: state.selected } : null
    const { [box]: _, ...composing } = state.composing
    store.set({ composing })

    const problem = await attempt(async () => {
      const photo = talk.at === 'product' ? await photoFileOf(talk.product) : null
      const attachments = [...photo ? [{ file: photo, label: 'IKEA’s photo' }] : [], ...composed.attachments]
      const message = { text: worded(talk, text), attachments, view, picture: await photograph }
      const next: Talk = talk.at === 'todo' ? { ...talk, quiet: false } : LIST

      if (talk.at === 'todo') {
        const open = (await readTodos(folder)).todos.find(({ id }) => id === talk.id)
        if (!open) throw new Error('This to-do isn’t in the folder anymore.')
        await sendMessage(folder, open, message)
      } else {
        await startTodo(folder, spot, message)
      }

      await refreshTodos()
      if (store.get().talk === talk) store.set({ talk: next })
    })

    if (problem) store.set(({ composing }) => ({ composing: { [box]: composed, ...composing } }))
    return problem
  }

  async function settle(todo: string | null, decisions: Decision[]) {
    const { accept } = await import('../studio/accept')
    const { choices } = store.get()
    const before = await readSources(folder)
    let after = before
    for (const { name } of decisions) after = await accept(after, name, choices[name])
    const user = todo && after.find(([, text]) => text.includes(pathOf(todo, '')))
    if (user) throw new Error(`${user[0]} still uses a file from this to-do. Ask your AI to copy it into the project first.`)

    const edits = after.flatMap(([path, text], index) => text === before[index][1] ? [] : [{ path, text, was: before[index][1] }])
    const gone = decisions.flatMap(({ name }) => viewer.piecesLeftOut(name, choices[name]))
    const standing = layout

    for (const { path, text } of edits) await writeFile(folder, path, text)
    if (gone.length) setLayout(without(layout, gone))
    if (edits.length) {
      settlements++
      const isKept = (name: string) => decisions.some(decision => decision.name === name)
      store.set(({ decisions: open, talk }) => ({
        changed: true,
        decisions: open.filter(({ name }) => !isKept(name)),
        talk: talk.at === 'decision' && isKept(talk.name) ? LIST : talk,
      }))
    }
    if (todo) await markDone(folder, todo, decisions.map(({ name }) => choices[name]).join(', '))
    await refreshTodos()
    const arranged = layout

    return async () => {
      const now = new Map(await readSources(folder))
      const isUntouched = edits.every(({ path, text }) => now.get(path) === text) && (!gone.length || layout === arranged)
      if (!isUntouched) throw new Error('The model has changed since. Ask your AI to put it back.')

      if (gone.length) setLayout(standing)
      for (const { path, was } of edits) await writeFile(folder, path, was)
      if (edits.length) {
        settlements++
        const reopened = [...store.get().decisions.filter(({ name }) => !decisions.some(decision => decision.name === name)), ...decisions]
        store.set({ decisions: reopened, choices: chosenIn(reopened, saved) })
      }
      if (todo) await unmarkDone(folder, todo)
      await refreshTodos()
    }
  }

  function showFloorOf(object: Object3D) {
    const floor = viewer.levelOf(object) ?? 0
    if (floor !== store.get().level) viewer.setLevel(floor)
  }

  function showPiece(name: string) {
    const piece = viewer.findByName(name)
    if (piece) showFloorOf(piece)
  }

  function openTodo(id: string, quiet = false) {
    store.set(({ todos }) => ({ talk: { at: 'todo', id, quiet }, todos: todos.map(todo => todo.id === id ? markRead(todo) : todo) }))
  }

  function goToTodo(todo: Todo) {
    openTodo(todo.id, true)
    if (!todo.pin || todo.pin.standing) return

    const object = todo.pin.object ? viewer.findByName(todo.pin.object) : null
    if (object) showFloorOf(object)
    if (object && viewer.isRoof(object)) setWalls('roof')
    viewer.goTo(viewer.pointOf(todo.pin), object)
  }

  let travel = 0
  let pressed = false

  function press() {
    travel = 0
    pressed = !viewer.isHolding() && !viewer.isWalking()
    if (viewer.isWalking() && !justSwitched()) viewer.stopWalking()
  }

  function track(event: PointerEvent) {
    if (event.buttons) travel += Math.hypot(event.movementX, event.movementY)
  }

  function release(event: PointerEvent) {
    const clicked = pressed && travel <= CLICK_SLOP
    pressed = false
    if (!clicked) return
    if (event.button === 0) click(event)
    if (event.button === 2) setMode('view')
  }

  function focus(event: MouseEvent) {
    if (viewer.isWalking() || store.get().ruler || store.get().brush || store.get().panning) return

    const hit = viewer.pick(event.clientX, event.clientY)
    if (hit?.object) select([hit.object.name], hit.object, hit.point)
  }

  function setWalls(walls: WallMode) {
    viewer.setWalls(walls)
    store.set({ walls })
  }

  function standOn(level: number) {
    store.set({ level })
    const { selected } = store.get()
    const stays = selected.filter(name => (viewer.levelOf(viewer.findByName(name)!) ?? 0) === level)
    if (stays.length < selected.length) select(stays)
  }

  function putTalkAside() {
    if (!['todo', 'list'].includes(store.get().talk.at)) store.set({ talk: ASIDE })
  }

  function setPanning(panning: boolean) {
    viewer.setPanning(panning)
    if (panning) viewer.putBack()
    if (store.get().panning !== panning) store.set({ panning })
  }

  function setFlat(flat: boolean) {
    if (viewer.isWalking()) viewer.stopWalking()
    viewer.setFlat(flat)
  }

  function beginTodo() {
    setPanning(false)
    if (demo) return showTodoList()
    store.set({ talk: { at: 'placing' }, ruler: null, brush: null })
  }

  function openCamera() {
    if (viewer.pauseWalking()) store.set({ framing: true })
  }

  function closeCamera() {
    store.set({ framing: false })
    viewer.resumeWalking()
  }

  function toggleRuler() {
    if (store.get().ruler) return store.set({ ruler: null })
    if (viewer.isWalking()) viewer.stopWalking()
    setPanning(false)
    select([])
    putTalkAside()
    store.set({ ruler: { from: null }, brush: null })
  }

  function setTool(tool: Tool) {
    if (viewer.isWalking()) viewer.stopWalking()

    if (tool === 'measure') {
      setPanning(false)
      toggleRuler()
      return
    }

    if (tool === 'note') {
      setPanning(false)
      if (store.get().talk.at === 'placing') return store.set({ talk: LIST })
      beginTodo()
      return
    }

    store.set({ ruler: null, brush: null })
    putTalkAside()
    setPanning(tool === 'pan')
  }

  function setMode(mode: Mode) {
    if (mode === 'edit') return viewer.stopWalking()

    if (!store.get().updatedAt || justSwitched()) return

    viewer.putBack()
    setPanning(false)
    select([])
    putTalkAside()
    store.set({ ruler: null, brush: null })
    viewer.standUp()
    viewer.walk()
  }

  function setPanel(panel: Panel) {
    store.set(({ talk }) => ({ panel, brush: null, talk: ['todo', 'decision', 'piece', 'finish', 'product'].includes(talk.at) ? LIST : talk }))
  }

  function openSidebar(sidebarOpen: boolean) {
    localStorage.setItem(SIDEBAR_OPEN, sidebarOpen ? 'yes' : 'no')
    const open = store.get().todos.find(({ id }) => id === openTodoIn(store.get()))
    store.set({ sidebarOpen, ...(!sidebarOpen && open && (!open.pin || open.pin.standing) && { talk: LIST }) })
  }

  function showTodos() {
    if (viewer.isWalking()) viewer.stopWalking()
    if (!store.get().sidebarOpen) openSidebar(true)
    if (store.get().panel !== 'todo') setPanel('todo')
  }

  function showTodoList() {
    showTodos()
    if (['todo', 'decision'].includes(store.get().talk.at)) store.set({ talk: ASIDE })
  }

  function setQuality(quality: Level | null) {
    if (quality) localStorage.setItem(QUALITY, String(quality))
    else localStorage.removeItem(QUALITY)
    viewer.chooseQuality(quality)
    store.set({ quality })
  }

  function setFieldOfView(fieldOfView: number) {
    viewer.setFieldOfView(fieldOfView)
    store.set({ fieldOfView })
  }

  function adjust(key: string, value: Value) {
    const { selection } = store.get()
    if (!selection) return true

    const { name, props } = selection
    const misfits = viewer.setProps({ ...layout.props, [name]: { ...props, [key]: value } })[name]
    store.set({ selection: { ...selection, ...viewer.describe(viewer.findByName(name)!) } })
    return misfits.length === 0
  }

  function keepProps() {
    const { selection } = store.get()
    if (!selection?.fields) return

    const { name, fields, props = {} } = selection
    const { [name]: before = {}, ...others } = layout.props
    const changed = Object.fromEntries(Object.entries(props).filter(([key, value]) => value !== fields[key].default))
    if (JSON.stringify(changed) === JSON.stringify(before)) return

    commit({ ...layout, props: Object.keys(changed).length ? { ...others, [name]: changed } : others })
  }

  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', track)
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('dblclick', focus)

  return {
    store,
    viewer,
    thumbnails: thumbnails.store,
    wantThumbnail: thumbnails.want,

    clearSelection: () => select([]),
    detachObject,
    undo,
    redo,
    group,
    ungroup,
    duplicate,
    stow,
    takeOut,
    showItem,
    carry,
    setWalls,
    setLevel: viewer.setLevel,
    setDaylight(daylight: Daylight) {
      viewer.setDaylight(daylight)
      store.set({ daylight, ...(store.get().pace === 'fast' && { pace: 'normal' }) })
    },
    setPace(pace: Pace) {
      store.set({ pace })
      if (pace === 'paused') localStorage.setItem(CLOCK, 'paused')
      else localStorage.removeItem(CLOCK)
    },
    setSeason(season: Season) {
      viewer.setSeason(season)
      store.set({ season })
    },
    setWeather(weather: Weather) {
      viewer.setWeather(weather)
      store.set({ weather })
    },
    tryOption(decision: string, option: string | null) {
      viewer.setChoices(option ? { ...saved, [decision]: option } : saved)
    },
    choose,
    setMode,
    setTool,
    setPanning,
    setFlat,
    setPanel,
    setFieldOfView,
    setQuality,
    openCamera,
    closeCamera,
    resetCamera() {
      setFieldOfView(FIELD_OF_VIEW)
      viewer.resetCamera()
    },
    adjust,
    keepProps,
    toggleSidebar: () => openSidebar(!store.get().sidebarOpen),
    pickTab(panel: Panel) {
      const { panel: current, sidebarOpen } = store.get()
      openSidebar(panel !== current || !sidebarOpen)
      if (panel !== current) setPanel(panel)
    },

    showTodos: showTodoList,
    startTodo: beginTodo,
    todoAtSelection() {
      if (demo) return showTodoList()
      const selection = store.get().selection
      if (selection) store.set({ talk: { at: 'spot', spot: spotAt(selection.point, selection.name) } })
    },
    closeTodo: () => store.set({ talk: LIST }),

    toggleRuler,
    dropRuler: () => store.set({ ruler: store.get().ruler?.from ? { from: null } : null }),
    addTape,
    removeTape: ({ id }: Tape) => setTapes(store.get().tapes.filter(tape => tape.id !== id)),
    openTape(tape: string | null) {
      select([])
      store.set({ tape })
    },

    goToTodo,
    leaveTodo: () => store.set({ talk: ASIDE }),
    openDecision: (name: string) => store.set({ talk: { at: 'decision', name } }),
    openTodo: (id: string) => openTodo(id),
    write: (text: string) => compose({ text }),
    attach(attachments: Attachment[]) {
      const { talk } = store.get()
      if (demo) return showTodoList()
      if (talk.at !== 'spot' && talk.at !== 'todo' && talk.at !== 'product') showTodos()
      compose({ attachments: [...composedIn(store.get()).attachments, ...attachments] })
    },
    detach: (attachment: Attachment) => compose({ attachments: composedIn(store.get()).attachments.filter(other => other !== attachment) }),
    draw: (drawing: boolean) => store.set(({ talk }) => ({ drawing, talk: { ...talk, quiet: false } })),
    showTodo(todo: Todo) {
      showTodos()
      goToTodo(todo)
    },
    askFor(talk: Talk) {
      select([])
      showTodos()
      store.set({ talk, brush: null })
    },
    pickBrush,
    askForProduct(product: Product) {
      if (demo) return showTodoList()
      select([])
      store.set({ talk: { at: 'product', product } })
    },
    send,
    async settle(todo: string | null, decisions: Decision[]) {
      let undo = async () => {}
      const name = settlingName(todo, decisions)
      store.set(({ settling }) => ({ settling: [...settling, name] }))
      const problem = await attempt(async () => { undo = await settle(todo, decisions) })
      store.set(({ settling }) => ({ settling: settling.filter(other => other !== name) }))
      return { problem, undo: () => attempt(undo) }
    },
    deleteTodo: (id: string) => attempt(async () => {
      await deleteTodo(folder, id)
      await refreshTodos()
    }),
    reactivateTodo: (todo: Todo) => attempt(async () => {
      await reactivate(folder, todo)
      await refreshTodos()
    }),
    fileOf: (todo: string, name: string) => readFile(folder, pathOf(todo, name)).catch(() => null),

    settled: () => enqueue(async () => {}),

    dispose() {
      disposed = true
      stopClock()
      clearTimeout(rest)
      clearInterval(ticking)
      stopWatching()
      stopListening()
      stopArranging()
      thumbnails.dispose()
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointermove', track)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('dblclick', focus)
      viewer.dispose()
    },
  }
}

export type Session = ReturnType<typeof createSession>
