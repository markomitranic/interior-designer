import type { Vector3Tuple } from 'three'
import type { Viewpoint } from '../viewer/viewer'
import { openFolder, readFile, readText, removeEntry, writeFile, type Folder } from '../folder/files'
import { stamp } from './stamp'

const NOTES = 'notes'
const HEARTBEAT = '.studio/listening'

export const NEW_PIECE = 'New piece for the library: '
export const NEW_FINISH = { walls: 'New wall finish: ', floors: 'New floor finish: ' }

export type Spot = { at: Vector3Tuple, object: string | null, offset?: Vector3Tuple, standing?: boolean }

export type Attachment = { file: File, label: string }

export type Message = { file: string, number: number, author: 'you' | 'ai', text: string, sentAt: number }

export type TodoState = 'waiting' | 'working' | 'answered' | 'inactive' | 'done'

export type Todo = { id: string, pin: Spot | null, messages: Message[], state: TodoState, startedAt: number | null, doing: string, kept: string, unread: boolean }

export type View = Viewpoint & { level: number, selected: string[] }

export type Draft = { text: string, attachments: Attachment[], view: View | null, picture: Blob | null }

const readMark = (id: string) => `read ${id}`

export function markRead(todo: Todo): Todo {
  localStorage.setItem(readMark(todo.id), todo.messages.at(-1)!.file)
  return { ...todo, unread: false }
}

export const activeIn = (todos: Todo[]) => todos.filter(({ state }) => state !== 'inactive')

export const isNote = (path: string) => path.startsWith(`${NOTES}/`)

export const pathOf = (id: string, name: string) => `${NOTES}/${id}/${name}`

function isSpot(value: unknown): value is Spot {
  const spot = value as Partial<Spot> | null
  return Array.isArray(spot?.at) && spot.at.length === 3 && spot.at.every(Number.isFinite)
}

async function readPin(note: Folder) {
  const pin: unknown = await readText(note, 'pin.json').then(JSON.parse).catch(() => null)
  return isSpot(pin) ? { at: pin.at, object: typeof pin.object === 'string' ? pin.object : null, offset: pin.offset, standing: pin.standing } : null
}

const writePin = (folder: Folder, id: string, pin: Spot) => writeFile(folder, pathOf(id, 'pin.json'), `${JSON.stringify(pin, null, 2)}\n`)

async function readTodo(note: Folder): Promise<Todo> {
  const names: string[] = []
  for await (const name of note.keys()) names.push(name)

  const messages: Message[] = []
  for (const name of names) {
    const [, number, author] = name.match(/^(\d+)-(you|ai)\.md$/) ?? []
    if (!number) continue

    const file = await readFile(note, name).catch(() => null)
    const text = (await file?.text().catch(() => ''))?.trim()
    if (file && text) messages.push({ file: name, number: Number(number), author: author as Message['author'], text, sentAt: file.lastModified })
  }

  messages.sort((a, b) => a.number - b.number || a.author.localeCompare(b.author))

  const claim = names.includes('working') ? await readFile(note, 'working').catch(() => null) : null
  const answeredAt = messages.findLast(({ author }) => author === 'ai')?.sentAt ?? 0
  const working = claim !== null && claim.lastModified > answeredAt
  const state = names.includes('done') ? 'done' : names.includes('inactive') ? 'inactive' : messages.at(-1)?.author === 'ai' ? 'answered' : working ? 'working' : 'waiting'

  const doing = state === 'working' ? (await claim?.text().catch(() => '') ?? '').trim() : ''
  const kept = state === 'done' ? (await readText(note, 'done').catch(() => '')).trim() : ''

  const unread = state === 'answered' && localStorage.getItem(readMark(note.name)) !== messages.at(-1)!.file

  return { id: note.name, pin: await readPin(note), messages, state, startedAt: claim?.lastModified ?? null, doing, kept, unread }
}

async function readAll(folder: Folder) {
  const notes = await openFolder(folder, NOTES).catch(() => null)
  if (!notes) return []

  const found: Todo[] = []
  for await (const handle of notes.values()) {
    const todo = handle.kind === 'directory' ? await readTodo(handle as Folder).catch(() => null) : null
    if (todo) found.push(todo)
  }

  return found.sort((a, b) => a.id.localeCompare(b.id))
}

export async function readTodos(folder: Folder) {
  const asked = (await readAll(folder)).filter(({ messages }) => messages.some(({ author }) => author === 'you'))
  return { todos: asked.filter(({ state }) => state !== 'done'), settled: asked.filter(({ state }) => state === 'done') }
}

const receipt = (id: string) => `note ${id}`
const words = (messages: Pick<Message, 'author' | 'text'>[]) => messages.filter(({ author }) => author === 'you').map(({ text }) => text).join('\n')
const isMine = ({ id, messages }: Todo) => localStorage.getItem(receipt(id)) === words(messages)
const claimAsMine = (id: string, messages: Pick<Message, 'author' | 'text'>[]) => localStorage.setItem(receipt(id), words(messages))

export const plain = (name: string) => name.replace(/[^\p{L}\p{N}. _-]/gu, '-')

export async function sendMessage(folder: Folder, { id, messages }: Pick<Todo, 'id' | 'messages'>, { text, attachments, view, picture }: Draft) {
  const number = (messages.at(-1)?.number ?? 0) + 1
  const links: string[] = []

  if (picture) await writeFile(folder, pathOf(id, `${number}.0-view.jpg`), picture)
  if (view) await writeFile(folder, pathOf(id, `${number}.0-view.json`), `${JSON.stringify(view)}\n`)
  for (const [index, { file, label }] of attachments.entries()) {
    const name = `${number}.${index + 1}-${plain(file.name)}`
    await writeFile(folder, pathOf(id, name), file)
    links.push(`[${label.replace(/[[\]\n]/g, ' ')}](<${name}>)`)
  }

  const written = [text.trim(), links.join('\n')].filter(Boolean).join('\n\n')
  claimAsMine(id, [...messages, { author: 'you', text: written }])
  await writeFile(folder, pathOf(id, `${number}-you.md`), `${written}\n`)
}

export async function startTodo(folder: Folder, pin: Spot | null, draft: Draft) {
  const id = stamp(new Date())
  if (pin) await writePin(folder, id, pin)
  await sendMessage(folder, { id, messages: [] }, draft)
  return id
}

export const markDone = (folder: Folder, id: string, kept: string) => writeFile(folder, pathOf(id, 'done'), kept)

export const unmarkDone = (folder: Folder, id: string) => removeEntry(folder, pathOf(id, 'done'))

export async function deleteTodo(folder: Folder, id: string) {
  await removeEntry(folder, `${NOTES}/${id}`)
  localStorage.removeItem(receipt(id))
  localStorage.removeItem(readMark(id))
}

export async function reactivate(folder: Folder, { id, pin, messages }: Todo) {
  if (pin) await writePin(folder, id, pin)
  else await removeEntry(folder, pathOf(id, 'pin.json')).catch(() => null)
  claimAsMine(id, messages)
  await removeEntry(folder, pathOf(id, 'inactive'))
}

export async function readHeartbeat(folder: Folder) {
  return readFile(folder, HEARTBEAT).then(file => file.lastModified, () => null)
}

export async function deactivateUnknown(folder: Folder, samples: string[]) {
  for (const todo of await readAll(folder)) {
    if (todo.state === 'done') await deleteTodo(folder, todo.id)
    else if (todo.state !== 'inactive' && !isMine(todo) && !samples.includes(words(todo.messages))) await writeFile(folder, pathOf(todo.id, 'inactive'), '')
  }
}
