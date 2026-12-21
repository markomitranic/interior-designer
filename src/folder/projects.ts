import { hasPermission, listFiles, type Folder } from './files'
import { findRecent, listRecents, rememberRecent } from './recents'
import { copyDemo, resetGuide } from './templates'

export type Opened = { folder: Folder, name: string, fresh: boolean }

type Found = 'empty' | 'project' | 'other'

const DEMO = 'Demo room'

const agentSettings = [
  '.agents', '.claude', '.clinerules', '.codex', '.cursor', '.cursorrules', '.gemini', '.github', '.kiro', '.mcp.json',
  '.roo', '.vscode', '.windsurf', '.windsurfrules', 'AGENT.md', 'CLAUDE.local.md', 'GEMINI.md', 'opencode.json',
]

export async function inspect(folder: Folder) {
  const files = await listFiles(folder)

  const settings: string[] = []
  for await (const name of folder.keys()) if (agentSettings.includes(name)) settings.push(name)

  const guides = files.map(file => file.path).filter(path => /\/(AGENTS?|CLAUDE|GEMINI)\.md$/.test(path))

  const hasScene = files.some(file => file.path === 'scene.js')
  const found: Found = hasScene ? 'project' : files.length || settings.length ? 'other' : 'empty'

  return { found, known: Boolean(await findRecent(folder)), agentFiles: [...settings.sort(), ...guides] }
}

async function prepare(folder: Folder) {
  await resetGuide(folder)
  await rememberRecent(folder)
}

export async function startProject(folder: Folder): Promise<Opened> {
  await copyDemo(folder, { replace: false })
  await prepare(folder)
  return { folder, name: folder.name, fresh: true }
}

export async function resumeProject(folder: Folder): Promise<Opened> {
  if (!await hasPermission(folder, true)) throw new Error(`Interior Designer needs permission to edit “${folder.name}”.`)
  if (await isDemo(folder)) await copyDemo(folder, { replace: true })
  await prepare(folder)
  return { folder, name: folder.name, fresh: false }
}

export function canUseBrowserStorage() {
  return typeof navigator.storage?.getDirectory === 'function' && window.isSecureContext
}

async function isDemo(folder: Folder) {
  if (!canUseBrowserStorage()) return false

  const storage = await navigator.storage.getDirectory()
  const demo = await storage.getDirectoryHandle(DEMO).catch(() => null)
  return Boolean(demo && await demo.isSameEntry(folder))
}

export async function listProjects() {
  const recents = await listRecents()
  const demos = await Promise.all(recents.map(recent => isDemo(recent.handle)))
  return recents.filter((_, index) => !demos[index])
}

export async function openDemo(): Promise<Opened> {
  const storage = await navigator.storage.getDirectory()
  const folder = await storage.getDirectoryHandle(DEMO, { create: true })
  await copyDemo(folder, { replace: true })
  await prepare(folder)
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
