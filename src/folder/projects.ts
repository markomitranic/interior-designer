import { readChoices, writeChoices } from '../studio/choices'
import { readTapes, writeTapes } from '../studio/tapes'
import { deactivateUnknown, isNote } from '../studio/todos'
import { hasPermission, listFiles, MANIFEST, readFile, readText, writeFile, type Folder } from './files'
import { findRecent, listRecents, rememberRecent } from './recents'
import { copyDemo, resetGuide } from './templates'

export type Opened = { folder: Folder, name: string, fresh: boolean, demo: boolean }

type Found = 'empty' | 'project' | 'other'

const DEMO = 'Demo room'

const agentSettings = [
  '.agents', '.claude', '.clinerules', '.codex', '.cursor', '.cursorrules', '.gemini', '.github', '.kiro', '.mcp.json',
  '.roo', '.vscode', '.windsurf', '.windsurfrules', 'AGENT.md', 'CLAUDE.local.md', 'GEMINI.md', 'opencode.json',
]

const clutter = ['.DS_Store', '.localized', 'Thumbs.db', 'desktop.ini']

const has = (folder: Folder, path: string) => readFile(folder, path).then(() => true, () => false)

async function isMarked(folder: Folder) {
  const manifest = await readText(folder, MANIFEST).then(JSON.parse).catch(() => null)
  return typeof manifest?.version === 'number'
}

const isFromBeforeManifests = async (folder: Folder) => await has(folder, 'scene.js') && await has(folder, '.studio/status.json')

export async function recognise(folder: Folder): Promise<Found> {
  const names: string[] = []
  for await (const name of folder.keys()) if (!clutter.includes(name)) names.push(name)

  if (!names.length) return 'empty'
  return await isMarked(folder) || await isFromBeforeManifests(folder) ? 'project' : 'other'
}

export const isKnown = async (folder: Folder) => Boolean(await findRecent(folder))

export async function agentFilesIn(folder: Folder) {
  const settings: string[] = []
  for await (const name of folder.keys()) if (agentSettings.includes(name)) settings.push(name)

  const guides = (await listFiles(folder)).map(file => file.path).filter(path => /\/(AGENTS?|CLAUDE|GEMINI)\.md$/.test(path))
  return [...settings.sort(), ...guides]
}

async function prepare(folder: Folder) {
  await deactivateUnknown(folder)
  await resetGuide(folder)
  await writeFile(folder, MANIFEST, `${JSON.stringify({ version: 1 }, null, 2)}\n`)
  await rememberRecent(folder)
}

export async function startProject(folder: Folder): Promise<Opened> {
  await copyDemo(folder)
  await prepare(folder)
  return { folder, name: folder.name, fresh: true, demo: false }
}

export async function resumeProject(folder: Folder): Promise<Opened> {
  if (!await hasPermission(folder, true)) throw new Error(`Interior Designer needs permission to edit “${folder.name}”.`)
  if (await isDemo(folder)) await copyDemo(folder)
  else if (await recognise(folder) !== 'project') throw new Error(`“${folder.name}” isn’t an Interior Designer project anymore.`)

  await prepare(folder)
  return { folder, name: folder.name, fresh: false, demo: await isDemo(folder) }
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
  await copyDemo(folder)
  await prepare(folder)
  return { folder, name: DEMO, fresh: false, demo: true }
}

export async function saveDemo(demo: Folder, target: Folder): Promise<Opened> {
  if (await recognise(target) !== 'empty') throw new Error(`“${target.name}” already has files in it. Make a new, empty folder for your project.`)

  for (const { path, file } of await listFiles(demo)) if (!isNote(path)) await writeFile(target, path, file)
  await writeChoices(target, await readChoices(demo))
  await writeTapes(target, await readTapes(demo))
  await prepare(target)
  return { folder: target, name: target.name, fresh: true, demo: false }
}

export const canPick = typeof window.showDirectoryPicker === 'function'

export async function pickFolder() {
  try {
    return await window.showDirectoryPicker!({ id: 'projects', mode: 'readwrite' })
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return null
    throw error
  }
}
