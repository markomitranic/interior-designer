import { readFile, writeFile, type Folder } from './files'

const sources = import.meta.glob<string>('../templates/**/*', { query: '?raw', import: 'default', eager: true })

export type Template = 'new' | 'demo'

export async function seed(folder: Folder, template: Template) {
  for (const [source, content] of Object.entries(sources)) {
    const [, , set, ...parts] = source.split('/')
    const path = parts.join('/')
    if (set !== 'guide' && set !== template) continue

    const exists = await readFile(folder, path).then(() => true, () => false)
    if (!exists) await writeFile(folder, path, content)
  }
}
