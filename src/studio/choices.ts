import { readText, writeFile, type Folder } from '../folder/files'
import type { Choices } from '../viewer/viewer'

const PATH = '.studio/decisions.json'

export async function readChoices(folder: Folder): Promise<Choices> {
  const parsed = await readText(folder, PATH).then(JSON.parse).catch(() => ({}))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

  return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

export async function writeChoices(folder: Folder, choices: Choices) {
  await writeFile(folder, PATH, `${JSON.stringify(choices, null, 2)}\n`)
}
