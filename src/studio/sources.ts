import { isNote } from './todos'
import { listFiles, MANIFEST, type Folder } from '../folder/files'
import { isCode } from '../paths'

export type Sources = [path: string, text: string][]

const isSource = (path: string) => (isCode(path) || path.endsWith('.json')) && !isNote(path) && path !== MANIFEST

export async function readSources(folder: Folder): Promise<Sources> {
  const files = (await listFiles(folder)).filter(({ path }) => isSource(path))
  return Promise.all(files.map(async ({ path, file }) => [path, await file.text()] as [string, string]))
}
