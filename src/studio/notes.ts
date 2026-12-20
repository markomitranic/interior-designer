import type { Vector3Tuple } from 'three'
import { readText, writeFile, type Folder } from '../folder/files'

export type Note = {
  id: string
  text: string
  at: Vector3Tuple
  object: string | null
  createdAt: string
}

function isNote(value: unknown): value is Note {
  const note = value as Partial<Note> | null
  return typeof note?.text === 'string' && Array.isArray(note.at) && note.at.length === 3
}

export async function readNotes(folder: Folder) {
  const parsed = await readText(folder, 'notes.json').then(JSON.parse).catch(() => [])
  if (!Array.isArray(parsed)) return []

  return parsed.filter(isNote).map((note, index) => ({ ...note, id: note.id ?? `note-${index}` }))
}

export async function writeNotes(folder: Folder, notes: Note[]) {
  await writeFile(folder, 'notes.json', `${JSON.stringify(notes, null, 2)}\n`)
}
