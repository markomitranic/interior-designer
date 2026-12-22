import { readText, writeFile, type Folder } from '../folder/files'
import { axes, type Anchor, type Tape } from '../viewer/ruler'

const PATH = '.studio/measurements.json'

const isPoint = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)

function isAnchor(value: unknown) {
  const anchor = value as Partial<Anchor> | null
  return value === undefined || (typeof anchor?.object === 'string' && isPoint(anchor.offset))
}

function isTape(value: unknown): value is Tape {
  const tape = value as Partial<Tape> | null
  return typeof tape?.id === 'string' && typeof tape.level === 'number' && isPoint(tape.from) && isPoint(tape.to)
    && isAnchor(tape.fromOn) && isAnchor(tape.toOn) && (tape.axis === undefined || axes.includes(tape.axis))
}

export async function readTapes(folder: Folder) {
  const parsed = await readText(folder, PATH).then(JSON.parse).catch(() => [])
  return Array.isArray(parsed) ? parsed.filter(isTape) : []
}

export async function writeTapes(folder: Folder, tapes: Tape[]) {
  await writeFile(folder, PATH, `${JSON.stringify(tapes, null, 2)}\n`)
}
