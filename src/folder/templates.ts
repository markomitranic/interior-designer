import { writeTapes } from '../studio/tapes'
import { removeEntry, writeFile, type Folder } from './files'
import listen from './listen.sh?raw'
import say from './say.sh?raw'

const sources = import.meta.glob<string>('../demo/**/*.{js,json,md}', { query: '?raw', import: 'default', eager: true })
const assets = import.meta.glob<string>('../demo/**/*.{jpg,png,webp,glb}', { query: '?url', import: 'default', eager: true })

const pathOf = (source: string) => source.slice('../demo/'.length)

export const sampleWords = Object.entries(sources).filter(([source]) => source.endsWith('-you.md')).map(([, text]) => text.trim())

async function download(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Couldn’t copy the demo’s pictures. Check your connection and try again.')
  return response.blob()
}

export async function copyDemo(folder: Folder) {
  const pictures = await Promise.all(Object.entries(assets).map(async ([source, url]) => [pathOf(source), await download(url)] as const))
  const code = Object.entries(sources).map(([source, text]) => [pathOf(source), text] as const)

  await removeEntry(folder, 'notes').catch(() => null)
  for (const [path, content] of [...pictures, ...code]) await writeFile(folder, path, content)
  await writeTapes(folder, [])
}

export async function resetGuide(folder: Folder) {
  const response = await fetch('/llms.txt', { cache: 'no-cache' })
  if (!response.ok) throw new Error('Couldn’t load the guide for agents. Check your connection and try again.')

  await writeFile(folder, 'AGENTS.md', await response.text())
  await writeFile(folder, 'CLAUDE.md', '@AGENTS.md\n')
  await writeFile(folder, '.studio/listen', listen)
  await writeFile(folder, '.studio/say', say)
}
