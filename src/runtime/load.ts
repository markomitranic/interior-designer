import type { Object3D } from 'three'
import { mount } from '../bridge/serve'
import type { Folder } from '../folder/files'
import { describeError, ShapeError, type SceneError } from './errors'

export type Log = { level: 'log' | 'info' | 'warn' | 'error', text: string }

export type Loaded =
  | { ok: true, model: Object3D, logs: Log[] }
  | { ok: false, error: SceneError, logs: Log[] }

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

function captureConsole(logs: Log[]) {
  const { log, info, warn, error } = console

  console.log = (...values) => { logs.push({ level: 'log', text: values.map(format).join(' ') }); log(...values) }
  console.info = (...values) => { logs.push({ level: 'info', text: values.map(format).join(' ') }); info(...values) }
  console.warn = (...values) => { logs.push({ level: 'warn', text: values.map(format).join(' ') }); warn(...values) }
  console.error = (...values) => { logs.push({ level: 'error', text: values.map(format).join(' ') }); error(...values) }

  return () => Object.assign(console, { log, info, warn, error })
}

export async function loadScene(root: Folder, fallback: Folder | null): Promise<Loaded> {
  const { url, missing } = mount(++version, root, fallback)
  const logs: Log[] = []
  const restore = captureConsole(logs)

  try {
    const module = await import(/* @vite-ignore */ `${url}scene.js`)
    const made = typeof module.default === 'function' ? await module.default() : module.default
    if (!made?.isObject3D) throw new ShapeError()

    return { ok: true, model: made, logs }
  } catch (thrown) {
    return { ok: false, error: await describeError(thrown, root, missing), logs }
  } finally {
    restore()
  }
}
