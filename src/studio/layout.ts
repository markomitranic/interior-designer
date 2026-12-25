import type { Vector3Tuple } from 'three'
import { readText, writeFile, type Folder } from '../folder/files'
import type { Props, Value } from '../kit/adjustable'
import type { SceneError } from '../runtime/errors'

export const LAYOUT = 'layout.json'

export type Placement = { at: Vector3Tuple, turn: number, copyOf?: string, stowed?: true }

export type Paint = Record<string, string>

export type Layout = {
  objects: Record<string, Placement>
  groups: Record<string, string[]>
  props: Record<string, Props>
  paint: Paint
}

export const emptyLayout: Layout = { objects: {}, groups: {}, props: {}, paint: {} }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isPoint = (value: unknown): value is Vector3Tuple => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)

function readPlacement(value: unknown): Placement | null {
  if (!isRecord(value)) return null

  const { at, turn = 0, copyOf, stowed } = value
  if (!isPoint(at) && (at !== undefined || stowed !== true)) return null
  if (typeof turn !== 'number' || !Number.isFinite(turn)) return null

  return {
    at: at ?? [0, 0, 0],
    turn,
    ...(typeof copyOf === 'string' && { copyOf }),
    ...(stowed === true && { stowed }),
  }
}

function readProps(value: Record<string, unknown>): Props {
  return Object.fromEntries(Object.entries(value)
    .filter((entry): entry is [string, Value] => ['boolean', 'number', 'string'].includes(typeof entry[1])))
}

const readDimmed = (lights: Record<string, unknown>): Layout['props'] =>
  Object.fromEntries(Object.entries(lights).flatMap(([name, share]) => typeof share === 'number' ? [[name, { brightness: Math.round(share * 100) }]] : []))

function parseLayout(text: string): Layout {
  const parsed = JSON.parse(text)
  if (!isRecord(parsed)) throw new Error('layout.json must be an object with “objects” and “groups”.')

  const objects = isRecord(parsed.objects) ? parsed.objects : {}
  const groups = isRecord(parsed.groups) ? parsed.groups : {}
  const props = isRecord(parsed.props) ? parsed.props : {}
  const lights = isRecord(parsed.lights) ? parsed.lights : {}
  const paint = isRecord(parsed.paint) ? parsed.paint : {}

  return {
    objects: Object.fromEntries(Object.entries(objects)
      .map(([name, value]) => [name, readPlacement(value)] as const)
      .filter((entry): entry is [string, Placement] => entry[1] !== null)),
    groups: Object.fromEntries(Object.entries(groups)
      .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].every(member => typeof member === 'string'))),
    props: {
      ...readDimmed(lights),
      ...Object.fromEntries(Object.entries(props).flatMap(([name, value]) => isRecord(value) ? [[name, readProps(value)]] : [])),
    },
    paint: Object.fromEntries(Object.entries(paint).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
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
  let text = ''

  try {
    text = await readText(folder, LAYOUT)
    return { layout: parseLayout(text), text, error: null }
  } catch (thrown) {
    const isMissing = (thrown as DOMException).name === 'NotFoundError'
    return { layout: emptyLayout, text, error: isMissing ? null : failed(text, thrown) }
  }
}

function leave(groups: Layout['groups'], stays: (name: string) => boolean): Layout['groups'] {
  return Object.fromEntries(Object.entries(groups)
    .map(([group, members]) => [group, members.filter(stays)] as const)
    .filter(([, members]) => members.length > 1))
}

export function without({ objects, groups, props, paint }: Layout, names: string[]): Layout {
  const goes = (name: string) => names.includes(name) || names.includes(objects[name]?.copyOf ?? '')

  return {
    objects: Object.fromEntries(Object.entries(objects).filter(([name]) => !goes(name))),
    groups: leave(groups, name => !goes(name)),
    props: Object.fromEntries(Object.entries(props).filter(([name]) => !goes(name))),
    paint,
  }
}

export function stowed({ objects, groups, props, paint }: Layout, names: string[]): Layout {
  const isDeleted = (name: string) => names.includes(name) && Boolean(objects[name]?.copyOf)

  return {
    objects: Object.fromEntries(Object.entries(objects)
      .filter(([name]) => !isDeleted(name))
      .map(([name, place]) => [name, names.includes(name) ? { ...place, stowed: true as const } : place])),
    groups: leave(groups, name => !names.includes(name)),
    props: Object.fromEntries(Object.entries(props).filter(([name]) => !isDeleted(name))),
    paint,
  }
}

export const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other)

export function withChanges<Part>(theirs: Part, before: Part, after: Part): Part {
  if (isSame(before, after)) return theirs
  if (!isRecord(theirs) || !isRecord(after)) return after
  const was: Record<string, unknown> = isRecord(before) ? before : {}

  return Object.fromEntries(Object.keys({ ...theirs, ...after }).flatMap(key => {
    const value = withChanges(theirs[key], was[key], after[key])
    return value === undefined ? [] : [[key, value]]
  })) as Part
}

export function freeGroupName(groups: Layout['groups']) {
  let number = 1
  while (`Group ${number}` in groups) number++
  return `Group ${number}`
}

export function freeCopyName(objects: Layout['objects'], original: string) {
  let number = 2
  while (`${original} (${number})` in objects) number++
  return `${original} (${number})`
}

const millimetres = (value: number) => Math.round(value * 1000) / 1000

const tenths = (value: number) => Math.round(value * 10) / 10 || 0

export function placement(at: Vector3Tuple, turn: number): Placement {
  const degrees = ((turn % 360) + 540) % 360 - 180
  return { at: [millimetres(at[0]), millimetres(at[1]), millimetres(at[2])], turn: tenths(degrees === -180 ? 180 : degrees) }
}

const name = (value: string) => JSON.stringify(value)

function formatLayout({ objects, groups, props, paint }: Layout) {
  const placed = Object.entries(objects).map(([object, { at, turn, copyOf, stowed }]) => {
    const fields = [
      `"at": [${at.join(', ')}]`,
      `"turn": ${turn}`,
      ...(copyOf ? [`"copyOf": ${name(copyOf)}`] : []),
      ...(stowed ? ['"stowed": true'] : []),
    ]
    return `    ${name(object)}: { ${fields.join(', ')} }`
  })
  const grouped = Object.entries(groups).map(([group, members]) => `    ${name(group)}: [${members.map(name).join(', ')}]`)
  const adjusted = Object.entries(props).map(([object, values]) =>
    `    ${name(object)}: { ${Object.entries(values).map(([key, value]) => `${name(key)}: ${JSON.stringify(value)}`).join(', ')} }`)

  const painted = Object.entries(paint).map(([surface, finish]) => `    ${name(surface)}: ${name(finish)}`)

  const section = (lines: string[]) => lines.length ? `{\n${lines.join(',\n')}\n  }` : '{}'
  const optional = (title: string, lines: string[]) => lines.length ? `,\n  "${title}": ${section(lines)}` : ''
  return `{\n  "objects": ${section(placed)},\n  "groups": ${section(grouped)}${optional('props', adjusted)}${optional('paint', painted)}\n}\n`
}

export async function writeLayout(folder: Folder, layout: Layout) {
  const text = formatLayout(layout)
  await writeFile(folder, LAYOUT, text)
  return text
}
