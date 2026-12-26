import * as THREE from 'three'
import * as kit from '../kit'
import { tests } from '../kit/test'
import { addressOf, mount, numberIn } from '../bridge/serve'
import { listFiles, type Folder } from '../folder/files'
import { entriesIn } from '../paths'
import { isNote } from '../studio/todos'
import type { Sources } from '../studio/history'
import { describeError, type SceneError } from './errors'
import { createKeeper } from './keep'
import { createLinker, type Log } from './link'
import { constantsIn } from './units'

export type { Log }

type Heard = Log & { by: number }

type Failure = { test: string | null, thrown: unknown }

type Outcome = { model: THREE.Object3D | null, failures: Failure[] }

export type Loaded = { model: THREE.Object3D | null, errors: SceneError[], served: () => Set<string>, logs: Log[], alwaysRemade: string[] }

const PATIENCE_MS = 20_000

globalThis.__three = THREE
globalThis.__kit = kit

const isModel = (made: unknown): made is THREE.Object3D => (made as THREE.Object3D | null)?.isObject3D === true

function format(value: unknown) {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.message

  try {
    return JSON.stringify(value)?.slice(0, 500) ?? String(value)
  } catch {
    return String(value)
  }
}

async function inTime<Made>(work: Promise<Made>, what: string) {
  let timer: ReturnType<typeof setTimeout> | undefined

  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} didn’t finish within ${PATIENCE_MS / 1000} seconds. Something in it waits forever, often a loader without an error callback.`)), PATIENCE_MS)
  })

  return Promise.race([work, expired]).finally(() => clearTimeout(timer))
}

const open = (number: number, path: string) => import(/* @vite-ignore */ addressOf(number, path))

async function build(number: number, scene: string) {
  const { default: exported } = await open(number, scene)
  const made = typeof exported === 'function' ? await exported() : exported
  if (!isModel(made)) throw new Error(`${scene} must export default a THREE.Object3D, or a function that returns one.`)
  return made
}

async function failuresIn(number: number, files: string[], model: THREE.Object3D) {
  const failures: Failure[] = []
  const attempt = (test: string, work: () => unknown) => inTime((async () => work())(), 'It').catch(thrown => failures.push({ test, thrown }))

  tests.length = 0
  for (const file of files) await attempt(file, () => open(number, file))
  for (const { name, run } of tests) await attempt(name, () => run(model))
  return failures
}

function captureConsole(heard: Heard[]) {
  const { log, info, warn, error } = console
  const { stackTraceLimit } = Error
  Error.stackTraceLimit = Infinity

  const hear = (level: Log['level'], pass: (...values: unknown[]) => void) => (...values: unknown[]) => {
    heard.push({ level, text: values.map(format).join(' '), by: numberIn(new Error().stack) })
    pass(...values)
  }

  console.log = hear('log', log)
  console.info = hear('info', info)
  console.warn = hear('warn', warn)
  console.error = hear('error', error)

  return () => {
    Object.assign(console, { log, info, warn, error })
    Error.stackTraceLimit = stackTraceLimit
  }
}

async function run(number: number, [scene, ...testFiles]: string[], heard: Heard[], mustPass: boolean): Promise<Outcome> {
  const restore = captureConsole(heard)

  try {
    const model = await inTime(build(number, scene), 'The model')
    const failures = await failuresIn(number, testFiles, model)
    return { model: mustPass && failures.length ? null : model, failures }
  } catch (thrown) {
    return { model: null, failures: [{ test: null, thrown }] }
  } finally {
    restore()
  }
}

const errorsOf = (failures: Failure[], missing: string[]) => failures.map(({ test, thrown }) => {
  const error = describeError(thrown, missing)
  return test === null ? error : { ...error, message: `The test “${test}” failed. ${error.message}` }
})

const withoutSource = (heard: Heard[]) => heard.map(({ level, text }): Log => ({ level, text }))

export async function loadScene(root: Folder, fallback: Folder | null, mustPass = false): Promise<Loaded> {
  const { number, asked } = mount(root, { fallback })
  const entries = entriesIn((await listFiles(root)).map(({ path }) => path).filter(path => !isNote(path)))
  const heard: Heard[] = []
  const pathsWhere = (isThere: boolean) => [...asked].flatMap(([path, stamp]) => (stamp !== null) === isThere ? [path] : [])

  const { model, failures } = await run(number, entries, heard, mustPass)
  return { model, errors: errorsOf(failures, pathsWhere(false)), served: () => new Set(pathsWhere(true)), logs: withoutSource(heard), alwaysRemade: [] }
}

export function createLoader(root: Folder, hold: () => () => void) {
  const linker = createLinker(root)
  const keeper = createKeeper(hold, linker.isShared)
  globalThis.__swap = { loaded: linker.loaded, keep: keeper.keep }

  const loadWhole = async ({ message }: Error, mustPass: boolean) => ({ ...await loadScene(root, null, mustPass), alwaysRemade: [`everything, because ${message}`] })

  return async function load(sources: Sources, mustPass: boolean): Promise<Loaded> {
    const texts = new Map(sources.map(([path, text]) => [path.normalize(), text]))
    const entries = entriesIn([...texts.keys()])
    const linked = await linker.link(texts, entries).catch((error: Error) => error)
    if (linked instanceof Error) return loadWhole(linked, mustPass)

    const { number, used, reused, waits, settings, served } = linked
    const heard: Heard[] = []
    keeper.start(!waits, heard, settings)
    const { model, failures } = await run(number, entries, heard, mustPass)
    const changed = linker.forgetChanged(used)
    const isStale = changed.some(module => reused.has(module))
    keeper.finish(!isStale && model !== null)

    for (const { by, ...log } of heard) linker.madeBy(by)?.said.push(log)
    if (isStale) return load(sources, mustPass)
    const [first] = failures
    if (first?.test === null && first.thrown instanceof SyntaxError) return loadWhole(first.thrown, mustPass)

    for (const { thrown } of failures) if (thrown instanceof Error) thrown.stack = linker.whereNow(thrown.stack ?? '')
    const logs = [...used.flatMap(({ said }) => said), ...withoutSource(heard.filter(({ by }) => !linker.madeBy(by)))]
    return { model, errors: errorsOf(failures, []), served, logs, alwaysRemade: [...waits ? [`${entries[0]}: every piece, because it waits for something`] : [], ...changed.map(({ unit }) => constantsIn(unit))] }
  }
}
