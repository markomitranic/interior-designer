import { readFile, writeFile, type Folder } from './files'

const sources = import.meta.glob<string>('../templates/**/*', { query: '?raw', import: 'default', eager: true })

export type Template = 'new' | 'demo'

export async function seed(folder: Folder, template: Template) {
  for (const [source, content] of Object.entries(sources)) {
    const [, , set, ...parts] = source.split('/')
    const path = parts.join('/')
    if (set !== template) continue

    const exists = await readFile(folder, path).then(() => true, () => false)
    if (template === 'demo' || !exists) await writeFile(folder, path, content)
  }
}

export async function resetGuide(folder: Folder) {
  const response = await fetch('/llms.txt', { cache: 'no-cache' })
  if (!response.ok) throw new Error('Couldn’t load the guide for agents. Check your connection and try again.')

  await writeFile(folder, 'AGENTS.md', await response.text())
  await writeFile(folder, 'CLAUDE.md', '@AGENTS.md\n')
}
