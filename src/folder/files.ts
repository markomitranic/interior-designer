export type Folder = FileSystemDirectoryHandle

export const MANIFEST = 'interior-designer.json'

export const LOOK_REQUEST = '.studio/look.json'

export const CHECK_REQUEST = '.studio/check.request'

export type ProjectFile = { path: string, file: File }

async function locate(folder: Folder, path: string, create = false) {
  const parts = path.split('/').filter(Boolean)
  const name = parts.pop() ?? ''
  return { directory: await openFolder(folder, parts.join('/'), create), name }
}

export async function readFile(folder: Folder, path: string) {
  const { directory, name } = await locate(folder, path)
  const handle = await directory.getFileHandle(name)
  return handle.getFile()
}

export async function readText(folder: Folder, path: string) {
  const read = async () => (await readFile(folder, path)).text()
  return read().catch(error => {
    if ((error as DOMException).name === 'NotReadableError') return read()
    throw error
  })
}

export async function writeFile(folder: Folder, path: string, content: Blob | string) {
  const { directory, name } = await locate(folder, path, true)
  const handle = await directory.getFileHandle(name, { create: true })
  const writable = await handle.createWritable()
  await writable.write(content)
  await writable.close()
}

export async function removeEntry(folder: Folder, path: string) {
  const { directory, name } = await locate(folder, path)
  await directory.removeEntry(name, { recursive: true })
}

export async function openFolder(folder: Folder, path: string, create = false) {
  let directory = folder
  for (const part of path.split('/').filter(Boolean)) directory = await directory.getDirectoryHandle(part, { create })
  return directory
}

const skipped = (name: string) => name.startsWith('.') || name.endsWith('.crswap') || name === 'node_modules'

export async function listFiles(folder: Folder, prefix = ''): Promise<ProjectFile[]> {
  const found: ProjectFile[] = []

  for await (const [name, handle] of folder.entries()) {
    if (skipped(name)) continue

    if (handle.kind === 'directory') {
      found.push(...await listFiles(handle as Folder, `${prefix}${name}/`).catch(() => []))
    } else {
      const file = await (handle as FileSystemFileHandle).getFile().catch(() => null)
      if (file) found.push({ path: `${prefix}${name}`, file })
    }
  }

  return found.sort((a, b) => a.path.localeCompare(b.path))
}

export async function hasPermission(folder: Folder, ask = false) {
  const mode = { mode: 'readwrite' } as const
  const state = await folder.queryPermission?.(mode) ?? 'granted'
  if (state === 'granted' || !ask) return state === 'granted'

  return await folder.requestPermission?.(mode) === 'granted'
}
