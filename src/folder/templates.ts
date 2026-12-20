import { readFile, writeFile, type Folder } from './files'

const demo = import.meta.glob<string>('../demo/**/*', { query: '?raw', import: 'default', eager: true })

export async function copyDemo(folder: Folder, { replace }: { replace: boolean }) {
  for (const [source, content] of Object.entries(demo)) {
    const path = source.slice('../demo/'.length)
    const exists = await readFile(folder, path).then(() => true, () => false)
    if (replace || !exists) await writeFile(folder, path, content)
  }
}

export async function resetGuide(folder: Folder) {
  const response = await fetch('/llms.txt', { cache: 'no-cache' })
  if (!response.ok) throw new Error('Couldn’t load the guide for agents. Check your connection and try again.')

  await writeFile(folder, 'AGENTS.md', await response.text())
  await writeFile(folder, 'CLAUDE.md', '@AGENTS.md\n')
}
