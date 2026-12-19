import { hasPermission, listFiles, readFile, type Folder } from './files'
import { findRecent, rememberRecent } from './recents'
import { seed } from './templates'

export type Opened = { folder: Folder, name: string, fresh: boolean }

export type Found = 'empty' | 'project' | 'other'

const DEMO = 'Demo room'

export async function inspect(folder: Folder) {
  const hasScene = await readFile(folder, 'scene.js').then(() => true, () => false)
  const files = hasScene ? [] : await listFiles(folder)
  const found: Found = hasScene ? 'project' : files.length ? 'other' : 'empty'

  return { found, known: Boolean(await findRecent(folder)) }
}

export async function startProject(folder: Folder): Promise<Opened> {
  await seed(folder, 'new')
  await rememberRecent(folder)
  return { folder, name: folder.name, fresh: true }
}

export async function resumeProject(folder: Folder): Promise<Opened> {
  if (!await hasPermission(folder, true)) throw new Error(`Interior Designer needs permission to edit “${folder.name}”.`)
  await readFile(folder, 'scene.js').catch(() => seed(folder, 'new'))
  await rememberRecent(folder)
  return { folder, name: folder.name, fresh: false }
}

export function canUseBrowserStorage() {
  return typeof navigator.storage?.getDirectory === 'function' && window.isSecureContext
}

export async function openDemo(): Promise<Opened> {
  const storage = await navigator.storage.getDirectory()
  const folder = await storage.getDirectoryHandle(DEMO, { create: true })
  await seed(folder, 'demo')
  await rememberRecent(folder)
  return { folder, name: DEMO, fresh: false }
}

export async function pickFolder() {
  try {
    return await window.showDirectoryPicker!({ id: 'projects', mode: 'readwrite' })
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return null
    throw error
  }
}
