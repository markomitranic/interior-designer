import { isTyped } from '../paths'
import type { Log } from '../runtime/link'
import type { Sources } from '../studio/history'

export type Problem = { file: string, line: number, column: number, message: string }

export type Checked = { errors: Problem[], logs: Log[], used: string[] }

type Questions = {
  strip: { asks: { text: string }, gets: string }
  check: { asks: { sources: Sources }, gets: Checked }
}

export type Question = { [Ask in keyof Questions]: { ask: Ask } & Questions[Ask]['asks'] }[keyof Questions]

export type Answer = { id: number, answer: Questions[keyof Questions]['gets'] } | { id: number, error: string }

const waiting = new Map<number, { resolve: (answer: never) => void, reject: (error: Error) => void }>()

let worker: Worker | null = null
let asked = 0

function start() {
  const started = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })

  started.onmessage = ({ data }: MessageEvent<Answer>) => {
    const { resolve, reject } = waiting.get(data.id)!
    waiting.delete(data.id)
    if ('error' in data) reject(new Error(data.error))
    else resolve(data.answer as never)
  }

  started.onerror = () => {
    for (const { reject } of waiting.values()) reject(new Error('The part of the app that reads TypeScript didn’t load. Check your connection and reload the page.'))
    waiting.clear()
    started.terminate()
    worker = null
  }

  return started
}

function put<Ask extends keyof Questions>(ask: Ask, asks: Questions[Ask]['asks']) {
  worker ??= start()
  const id = ++asked
  worker.postMessage({ id, ask, ...asks })
  return new Promise<Questions[Ask]['gets']>((resolve, reject) => waiting.set(id, { resolve, reject }))
}

export const strip = async (path: string, text: string) => isTyped(path) ? put('strip', { text }) : text

export const check = (sources: Sources) => put('check', { sources })
