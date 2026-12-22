import { readText, writeFile, type Folder } from '../folder/files'
import type { Measured } from '../viewer/ruler'

const PATH = '.studio/measurements.json'

export type Tape = Measured & { id: string, level: number }

const isPoint = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)

function isTape(value: unknown): value is Tape {
  const tape = value as Partial<Tape> | null
  return typeof tape?.id === 'string' && typeof tape.level === 'number' && isPoint(tape.from) && isPoint(tape.to)
}

export async function readTapes(folder: Folder) {
  const parsed = await readText(folder, PATH).then(JSON.parse).catch(() => [])
  return Array.isArray(parsed) ? parsed.filter(isTape) : []
}

export async function writeTapes(folder: Folder, tapes: Tape[]) {
  await writeFile(folder, PATH, `${JSON.stringify(tapes, null, 2)}\n`)
}
