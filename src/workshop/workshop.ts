import { addressOf, missingFrom, mount } from '../bridge/serve'
import type { Folder } from '../folder/files'
import type { Props } from '../kit/adjustable'
import { describeError } from '../runtime/errors'
import type { Aim } from '../viewer/aim'
import type { Look } from '../viewer/viewer'

export type WorkshopLook = Aim & { workshop: string, props?: Props, light?: Look['light'], season?: Look['season'], weather?: Look['weather'] }

export type Question = { address: string, look: WorkshopLook }

export type Answer = { picture: Blob } | { error: unknown }

const PATIENCE_MS = 20_000

function start(root: Folder) {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return { worker, ...mount(root, { isRemote: true }) }
}

export function createWorkshop(root: Folder) {
  let started: ReturnType<typeof start> | null = null

  function close() {
    started?.worker.terminate()
    started = null
  }

  async function look(look: WorkshopLook) {
    const { worker, number, asked } = started ??= start(root)

    const answer = await new Promise<Answer>(resolve => {
      const fail = (message: string) => {
        close()
        resolve({ error: new Error(message) })
      }
      const timer = setTimeout(() => fail(`${look.workshop} didn’t finish within ${PATIENCE_MS / 1000} seconds.`), PATIENCE_MS)
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        clearTimeout(timer)
        resolve(data)
      }
      worker.onerror = () => fail('The workshop didn’t start. Ask the person to reload the page.')
      worker.postMessage({ address: addressOf(number, look.workshop), look } satisfies Question)
    })

    if ('picture' in answer) return answer.picture

    const { message, file, line } = describeError(answer.error, missingFrom(asked))
    throw new Error(file ? `${message} (${file}:${line})` : message)
  }

  return { look, close }
}
