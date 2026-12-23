import * as THREE from 'three'
import * as kit from '../kit'
import { mount } from '../bridge/serve'
import type { Folder } from '../folder/files'
import { describeError, type SceneError } from './errors'

export type Log = { level: 'log' | 'info' | 'warn' | 'error', text: string }

export type Loaded =
  | { ok: true, model: THREE.Object3D, served: Set<string>, logs: Log[] }
  | { ok: false, error: SceneError, logs: Log[] }

const PATIENCE_MS = 20_000

globalThis.__three = THREE
globalThis.__kit = kit

let version = 0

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

async function build(url: string) {
  const module = await import(/* @vite-ignore */ `${url}scene.js`)
  return typeof module.default === 'function' ? await module.default() : module.default
}

function captureConsole(logs: Log[]) {
  const { log, info, warn, error } = console

  console.log = (...values) => { logs.push({ level: 'log', text: values.map(format).join(' ') }); log(...values) }
  console.info = (...values) => { logs.push({ level: 'info', text: values.map(format).join(' ') }); info(...values) }
  console.warn = (...values) => { logs.push({ level: 'warn', text: values.map(format).join(' ') }); warn(...values) }
  console.error = (...values) => { logs.push({ level: 'error', text: values.map(format).join(' ') }); error(...values) }

  return () => Object.assign(console, { log, info, warn, error })
}

export async function loadScene(root: Folder, fallback: Folder | null): Promise<Loaded> {
  const { url, served, missing } = mount(++version, root, fallback)
  const logs: Log[] = []
  const restore = captureConsole(logs)
  const patience = giveUp()

  try {
    const made = await Promise.race([build(url), patience.expired])
    if (made?.isObject3D) return { ok: true, model: made, served, logs }

    const message = 'scene.js must export default a THREE.Object3D, or a function that returns one.'
    return { ok: false, error: { message, file: 'scene.js', line: null, column: null, stack: null }, logs }
  } catch (thrown) {
    return { ok: false, error: await describeError(thrown, root, missing), logs }
  } finally {
    patience.cancel()
    restore()
  }
}
