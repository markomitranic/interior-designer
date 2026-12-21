import type { Vector3Tuple } from 'three'
import { readText, writeFile, type Folder } from '../folder/files'
import type { SceneError } from '../runtime/errors'

export const LAYOUT = 'layout.json'

export type Placement = { at: Vector3Tuple, turn: number }

export type Layout = {
  objects: Record<string, Placement>
  groups: Record<string, string[]>
}

export const emptyLayout: Layout = { objects: {}, groups: {} }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function isPlacement(value: unknown): value is Placement {
  if (!isRecord(value)) return false

  const { at, turn } = value
  return Array.isArray(at) && at.length === 3 && at.every(Number.isFinite) && (turn === undefined || Number.isFinite(turn))
}

function parseLayout(text: string): Layout {
  const parsed = JSON.parse(text)
  if (!isRecord(parsed)) throw new Error('layout.json must be an object with “objects” and “groups”.')

  const objects = isRecord(parsed.objects) ? parsed.objects : {}
  const groups = isRecord(parsed.groups) ? parsed.groups : {}

  return {
    objects: Object.fromEntries(Object.entries(objects)
      .filter((entry): entry is [string, Placement] => isPlacement(entry[1]))
      .map(([name, { at, turn }]) => [name, { at, turn: turn ?? 0 }])),
    groups: Object.fromEntries(Object.entries(groups)
      .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].every(member => typeof member === 'string'))),
  }
}

function located(text: string, message: string) {
  const line = message.match(/line (\d+) column (\d+)/)
  if (line) return { line: Number(line[1]), column: Number(line[2]) }

  const position = message.match(/position (\d+)/)
  if (!position) return { line: null, column: null }

  const before = text.slice(0, Number(position[1])).split('\n')
  return { line: before.length, column: before.at(-1)!.length + 1 }
}

function failed(text: string, thrown: unknown): SceneError {
  const message = thrown instanceof Error ? thrown.message : String(thrown)
  return { message: `layout.json can’t be read: ${message}`, file: LAYOUT, ...located(text, message), stack: null }
}

export async function readLayout(folder: Folder) {
  const text = await readText(folder, LAYOUT).catch(() => null)
  if (text === null) return { layout: emptyLayout, text: '', error: null }

  try {
    return { layout: parseLayout(text), text, error: null }
  } catch (thrown) {
    return { layout: emptyLayout, text, error: failed(text, thrown) }
  }
}

export function without({ objects, groups }: Layout, names: string[]): Layout {
  return {
    objects: Object.fromEntries(Object.entries(objects).filter(([name]) => !names.includes(name))),
    groups: Object.fromEntries(Object.entries(groups)
      .map(([group, members]) => [group, members.filter(member => !names.includes(member))] as const)
      .filter(([, members]) => members.length > 1)),
  }
}

const millimetres = (value: number) => Math.round(value * 1000) / 1000

const tenths = (value: number) => Math.round(value * 10) / 10 || 0

export function placement(at: Vector3Tuple, turn: number): Placement {
  const degrees = ((turn % 360) + 540) % 360 - 180
  return { at: [millimetres(at[0]), millimetres(at[1]), millimetres(at[2])], turn: tenths(degrees === -180 ? 180 : degrees) }
}

const name = (value: string) => JSON.stringify(value)

function formatLayout({ objects, groups }: Layout) {
  const placed = Object.entries(objects).map(([object, { at, turn }]) => `    ${name(object)}: { "at": [${at.join(', ')}], "turn": ${turn} }`)
  const grouped = Object.entries(groups).map(([group, members]) => `    ${name(group)}: [${members.map(name).join(', ')}]`)

  const section = (lines: string[]) => lines.length ? `{\n${lines.join(',\n')}\n  }` : '{}'
  return `{\n  "objects": ${section(placed)},\n  "groups": ${section(grouped)}\n}\n`
}

export async function writeLayout(folder: Folder, layout: Layout) {
  const text = formatLayout(layout)
  await writeFile(folder, LAYOUT, text)
  return text
}
