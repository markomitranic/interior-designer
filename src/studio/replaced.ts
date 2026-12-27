import { stamp } from './stamp'
import { openFolder, removeEntry, writeFile, type Folder } from '../folder/files'
import type { Sources } from './sources'

const LIMIT = 100
const ROOT = '.studio/replaced'

export const hasReplaced = (folder: Folder) => openFolder(folder, ROOT).then(() => true, () => false)

export function replacedBy(next: Sources, before: Sources): Sources {
  const texts = new Map(next)
  return before.filter(([path, text]) => texts.get(path) !== text)
}

export async function keepReplaced(folder: Folder, files: Sources) {
  const saves = await openFolder(folder, ROOT, true)
  const save = stamp(new Date())
  for (const [path, text] of files) await writeFile(saves, `${save}/${path}`, text)

  const kept: string[] = []
  for await (const [name] of saves.entries()) kept.push(name)
  for (const old of kept.sort().slice(0, -LIMIT)) await removeEntry(saves, old).catch(() => null)
}
