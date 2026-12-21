import { readText, removeEntry, writeFile, type Folder } from '../folder/files'
import type { Look, Viewer } from '../viewer/viewer'

export const LOOK_REQUEST = '.studio/look.json'

type Answer = Look & { picture?: string, error?: string }

function requested(text: string): Look[] | string {
  try {
    return [JSON.parse(text)].flat()
  } catch (error) {
    return `look.json isn’t valid JSON: ${(error as Error).message}`
  }
}

export async function answerLooks(folder: Folder, viewer: Viewer) {
  const text = await readText(folder, LOOK_REQUEST).catch(() => null)
  if (text === null) return

  const looks = requested(text)
  const answers: Answer[] = []

  if (typeof looks === 'string') answers.push({ error: looks })
  else for (const [index, look] of looks.entries()) {
    const picture = `look-${index + 1}.png`

    try {
      await writeFile(folder, `.studio/${picture}`, await viewer.look(look))
      answers.push({ ...look, picture })
    } catch (error) {
      answers.push({ ...look, error: (error as Error).message })
    }
  }

  await writeFile(folder, '.studio/looked.json', `${JSON.stringify({ lookedAt: new Date().toISOString(), pictures: answers }, null, 2)}\n`)
  await removeEntry(folder, LOOK_REQUEST).catch(() => null)
}
