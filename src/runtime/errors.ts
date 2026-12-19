import { listFiles, readText, type Folder } from '../folder/files'

export type SceneError = {
  message: string
  file: string | null
  line: number | null
  column: number | null
  stack: string | null
}

const projectUrl = /(?:https?:\/\/[^/\s]+)?\/project\/\d+\//g
const frame = /\/project\/\d+\/([^\s:()]+):(\d+):(\d+)/
const isModule = (path: string) => /\.m?js$/.test(path)

export class ShapeError extends Error {
  constructor() {
    super('scene.js must export default a THREE.Object3D, or a function that returns one.')
  }
}

function cleanStack(stack: string) {
  return stack
    .split('\n')
    .filter((line, index) => index === 0 || frame.test(line))
    .join('\n')
    .replace(projectUrl, '')
}

async function findSyntaxError(root: Folder) {
  const { parse } = await import('acorn')

  for (const { path, file } of await listFiles(root)) {
    if (!isModule(path)) continue

    try {
      parse(await file.text(), { ecmaVersion: 'latest', sourceType: 'module' })
    } catch (error) {
      const location = (error as { loc?: { line: number, column: number } }).loc
      if (location) return { file: path, line: location.line, column: location.column + 1 }
    }
  }

  return null
}

export async function describeError(thrown: unknown, root: Folder, missing: Set<string>): Promise<SceneError> {
  const error = thrown instanceof Error ? thrown : new Error(String(thrown))
  const stack = error.stack ? cleanStack(error.stack) : null
  const message = error.message.replace(projectUrl, '')

  const missingModule = [...missing].find(isModule)
  if (missingModule === 'scene.js') {
    return { message: 'There is no scene.js in this folder yet.', file: null, line: null, column: null, stack: null }
  }

  if (missingModule) {
    return { message: `Can't find ${missingModule}. Check the path it is imported with.`, file: null, line: null, column: null, stack: null }
  }

  if (error instanceof ShapeError) {
    return { message, file: 'scene.js', line: null, column: null, stack: null }
  }

  const located = error.stack?.match(frame)
  if (located) {
    return { message, file: located[1], line: Number(located[2]), column: Number(located[3]), stack }
  }

  if (error instanceof SyntaxError) {
    const found = await findSyntaxError(root)
    return { message, file: found?.file ?? null, line: found?.line ?? null, column: found?.column ?? null, stack: null }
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
