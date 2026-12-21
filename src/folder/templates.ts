import { readFile, writeFile, type Folder } from './files'

const sources = import.meta.glob<string>('../demo/**/*.{js,json}', { query: '?raw', import: 'default', eager: true })
const assets = import.meta.glob<string>('../demo/**/*.{jpg,png,webp,glb}', { query: '?url', import: 'default', eager: true })

const pathOf = (source: string) => source.slice('../demo/'.length)

async function download(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Couldn’t copy the demo’s pictures. Check your connection and try again.')
  return response.blob()
}

export async function copyDemo(folder: Folder, { replace }: { replace: boolean }) {
  const files = [
    ...Object.entries(sources).map(([source, text]) => [pathOf(source), () => Promise.resolve(text)] as const),
    ...Object.entries(assets).map(([source, url]) => [pathOf(source), () => download(url)] as const),
  ]

  for (const [path, content] of files) {
    const exists = await readFile(folder, path).then(() => true, () => false)
    if (replace || !exists) await writeFile(folder, path, await content())
  }
}
export async function resetGuide(folder: Folder) {
  const response = await fetch('/llms.txt', { cache: 'no-cache' })
  if (!response.ok) throw new Error('Couldn’t load the guide for agents. Check your connection and try again.')

  await writeFile(folder, 'AGENTS.md', await response.text())
  await writeFile(folder, 'CLAUDE.md', '@AGENTS.md\n')
}
