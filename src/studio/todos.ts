import type { Vector3Tuple } from 'three'
import { readText, writeFile, type Folder } from '../folder/files'

export const TODOS = 'notes.json'

export type Spot = Pick<Todo, 'at' | 'object' | 'offset'>

export type Todo = {
  id: string
  text: string
  at: Vector3Tuple
  object: string | null
  offset?: Vector3Tuple
  createdAt: string
}

function isTodo(value: unknown): value is Todo {
  const todo = value as Partial<Todo> | null
  return typeof todo?.text === 'string' && Array.isArray(todo.at) && todo.at.length === 3
}

export async function readTodos(folder: Folder) {
  const parsed = await readText(folder, TODOS).then(JSON.parse).catch(() => [])
  if (!Array.isArray(parsed)) return []

  return parsed.filter(isTodo).map((todo, index) => ({ ...todo, id: todo.id ?? `todo-${index}` }))
}

export async function writeTodos(folder: Folder, todos: Todo[]) {
  await writeFile(folder, TODOS, `${JSON.stringify(todos, null, 2)}\n`)
}
