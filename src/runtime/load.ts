import * as THREE from 'three'
import * as kit from '../kit'
import { mount, numberIn } from '../bridge/serve'
import type { Folder } from '../folder/files'
import { describeError, type SceneError } from './errors'
import { createKeeper } from './keep'
import { createLinker, type Log } from './link'
import { constantsIn } from './units'

export type { Log }

type Heard = Log & { by: number }

type Outcome = { made: unknown } | { thrown: unknown }

type Result = { ok: true, model: THREE.Object3D } | { ok: false, error: SceneError }

export type Loaded = Result & { served: () => Set<string>, logs: Log[], alwaysRemade: string[] }

const PATIENCE_MS = 20_000

globalThis.__three = THREE
globalThis.__kit = kit

function format(value: unknown) {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.message

  try {
    return JSON.stringify(value)?.slice(0, 500) ?? String(value)
  } catch {
    return String(value)
  }
}

function giveUp() {
  let timer: ReturnType<typeof setTimeout> | undefined

  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`scene.js didn’t finish within ${PATIENCE_MS / 1000} seconds. Something in it waits forever, often a loader without an error callback.`)), PATIENCE_MS)
  })

  return { expired, cancel: () => clearTimeout(timer) }
}

async function build(number: number) {
  const module = await import(/* @vite-ignore */ `/project/${number}/scene.js`)
  return typeof module.default === 'function' ? await module.default() : module.default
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

async function run(number: number, heard: Heard[]): Promise<Outcome> {
  const restore = captureConsole(heard)
  const patience = giveUp()

  try {
    return { made: await Promise.race([build(number), patience.expired]) }
  } catch (thrown) {
    return { thrown }
  } finally {
    patience.cancel()
    restore()
  }
}

const isModel = (made: unknown): made is THREE.Object3D => (made as THREE.Object3D | null)?.isObject3D === true

async function resultOf(outcome: Outcome, root: Folder, missing: string[]): Promise<Result> {
  if ('thrown' in outcome) return { ok: false, error: await describeError(outcome.thrown, root, missing) }
  if (isModel(outcome.made)) return { ok: true, model: outcome.made }

  const message = 'scene.js must export default a THREE.Object3D, or a function that returns one.'
  return { ok: false, error: { message, file: 'scene.js', line: null, column: null, stack: null } }
}

const withoutSource = (heard: Heard[]) => heard.map(({ level, text }): Log => ({ level, text }))

export async function loadScene(root: Folder, fallback: Folder | null): Promise<Loaded> {
  const { number, asked } = mount(root, { fallback })
  const heard: Heard[] = []
  const pathsWhere = (isThere: boolean) => [...asked].flatMap(([path, stamp]) => (stamp !== null) === isThere ? [path] : [])

  const outcome = await run(number, heard)
  return { ...await resultOf(outcome, root, pathsWhere(false)), served: () => new Set(pathsWhere(true)), logs: withoutSource(heard), alwaysRemade: [] }
}

export function createLoader(root: Folder, hold: () => () => void) {
  const linker = createLinker(root)
  const keeper = createKeeper(hold, linker.isShared)
  globalThis.__swap = { loaded: linker.loaded, keep: keeper.keep }

  const loadWhole = async ({ message }: Error) => ({ ...await loadScene(root, null), alwaysRemade: [`everything, because ${message}`] })

  return async function load(): Promise<Loaded> {
    const linked = await linker.link().catch((error: Error) => error)
    if (linked instanceof Error) return loadWhole(linked)

    const { number, used, reused, waits, settings, served } = linked
    const heard: Heard[] = []
    keeper.start(!waits, heard, settings)
    const outcome = await run(number, heard)
    const changed = linker.forgetChanged(used)
    const isStale = changed.some(module => reused.has(module))
    keeper.finish(!isStale && 'made' in outcome && isModel(outcome.made))

    for (const { by, ...log } of heard) linker.madeBy(by)?.said.push(log)
    if (isStale) return load()
    if ('thrown' in outcome && outcome.thrown instanceof SyntaxError) return loadWhole(outcome.thrown)

    if ('thrown' in outcome && outcome.thrown instanceof Error) outcome.thrown.stack = linker.whereNow(outcome.thrown.stack ?? '')
    const logs = [...used.flatMap(({ said }) => said), ...withoutSource(heard.filter(({ by }) => !linker.madeBy(by)))]
    return { ...await resultOf(outcome, root, []), served, logs, alwaysRemade: [...waits ? ['scene.js: every piece, because it waits for something'] : [], ...changed.map(({ unit }) => constantsIn(unit))] }
  }
}
