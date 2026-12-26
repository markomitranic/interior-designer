import { readText, type Folder } from '../folder/files'
import { isCode } from '../paths'

export type SceneError = {
  message: string
  file: string | null
  line: number | null
  column: number | null
  stack?: string
}

const projectUrl = /(?:https?:\/\/[^/\s]+)?\/project\/[^/]+\//g
const frame = /\/project\/[^/]+\/([^\s:()?]+)(?:\?import)?:(\d+):(\d+)/

function cleanStack(stack: string) {
  return stack
    .split('\n')
    .filter((line, index) => index === 0 || frame.test(line))
    .join('\n')
    .replace(projectUrl, '')
    .replaceAll('?import:', ':')
}

export function describeError(thrown: unknown, missing: string[]): SceneError {
  const error = thrown instanceof Error ? thrown : new Error(String(thrown))
  const stack = error.stack ? cleanStack(error.stack) : undefined
  const message = error.message.replace(projectUrl, '')

  const missingModule = missing.find(isCode)
  if (missingModule === 'scene.ts') {
    return { message: 'There is no scene.ts in this folder yet.', file: null, line: null, column: null }
  }

  if (missingModule) {
    return { message: `Can’t find ${missingModule}. Check the path it is imported with.`, file: null, line: null, column: null }
  }

  const located = error.stack?.match(frame)
  if (located) {
    return { message, file: located[1], line: Number(located[2]), column: Number(located[3]), stack }
  }

  return { message, file: null, line: null, column: null, stack }
}

export async function excerpt(root: Folder, error: SceneError) {
  if (!error.file || !error.line) return null

  const source = await readText(root, error.file).catch(() => null)
  if (source === null) return null

  const lines = source.split('\n')
  const first = Math.max(1, error.line - 2)
  const last = Math.min(lines.length, error.line + 2)

  return lines.slice(first - 1, last).map((text, index) => ({ number: first + index, text }))
}
