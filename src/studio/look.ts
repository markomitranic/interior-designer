import { LOOK_REQUEST, readText, removeEntry, writeFile, type Folder } from '../folder/files'
import type { Look, Viewer } from '../viewer/viewer'

type Answer = Look & { picture?: string, error?: string }

function requested(text: string): Look[] | string {
  try {
    return [JSON.parse(text)].flat()
  } catch (error) {
    return `look.json isn’t valid JSON: ${(error as Error).message}`
  }
}

const OUTDATED = 'Your last save isn’t in the model yet, because .studio/status.json lists errors in it. Fix those first, or this shows you the version before.'

export async function answerLooks(folder: Folder, viewer: Viewer, isOutdated: boolean) {
  const text = await readText(folder, LOOK_REQUEST).catch(() => null)
  if (text === null) return

  const looks = requested(text)
  const answers: Answer[] = []

  if (typeof looks === 'string') answers.push({ error: looks })
  else if (isOutdated) answers.push(...looks.map(look => ({ ...look, error: OUTDATED })))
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
