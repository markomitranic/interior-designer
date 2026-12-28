import { LOOK_REQUEST, readText, removeEntry, writeFile, type Folder } from '../folder/files'
import { daylightOf, SEASONS, WEATHERS } from '../viewer/sun'
import type { Look } from '../viewer/viewer'
import { createWorkshop, type WorkshopLook } from '../workshop/workshop'

type Request = Look | WorkshopLook

type Answer = Partial<Request> & { picture?: string, error?: string }

function requested(text: string): Request[] | string {
  try {
    return [JSON.parse(text)].flat()
  } catch (error) {
    return `look.json isn’t valid JSON: ${(error as Error).message}`
  }
}

function refuse(look: Request) {
  if ('traced' in look) throw new Error('There are no traced pictures anymore. Leave out traced, and set light to day or evening.')
  if (daylightOf(look.light) === null) throw new Error('light is dawn, day, dusk, evening or a time like "14:30".')
  if (look.season !== undefined && !SEASONS.includes(look.season)) throw new Error('season is spring, summer, autumn or winter.')
  if (look.weather !== undefined && !WEATHERS.includes(look.weather)) throw new Error('weather is sunny or cloudy.')
}

export async function answerLooks(folder: Folder, lookAtHouse: (look: Look) => Promise<Blob>) {
  const text = await readText(folder, LOOK_REQUEST).catch(() => null)
  if (text === null) return

  const looks = requested(text)
  const answers: Answer[] = []
  const workshop = createWorkshop(folder)

  if (typeof looks === 'string') answers.push({ error: looks })
  else for (const [index, look] of looks.entries()) {
    const picture = `look-${index + 1}.png`

    try {
      refuse(look)
      await writeFile(folder, `.studio/${picture}`, await ('workshop' in look ? workshop.look(look) : lookAtHouse(look)))
      answers.push({ ...look, picture })
    } catch (error) {
      answers.push({ ...look, error: (error as Error).message })
    }
  }

  workshop.close()
  await writeFile(folder, '.studio/looked.json', `${JSON.stringify({ lookedAt: new Date().toISOString(), pictures: answers }, null, 2)}\n`)
  await removeEntry(folder, LOOK_REQUEST).catch(() => null)
}
