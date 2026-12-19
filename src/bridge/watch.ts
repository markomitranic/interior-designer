import type { Folder } from '../folder/files'
import type { Listing } from './watcher'

export type Changes = { changed: string[], files: string[] }

export function watch(folder: Folder, onChange: (changes: Changes) => void) {
  const worker = new Worker(new URL('./watcher.ts', import.meta.url), { type: 'module' })
  let known = new Map<string, string>()

  worker.onmessage = ({ data }: MessageEvent<Listing>) => {
    const next = new Map(data.map(([path, modified, size]) => [path, `${modified}:${size}`]))
    const paths = new Set([...known.keys(), ...next.keys()])
    const changed = [...paths].filter(path => known.get(path) !== next.get(path))

    known = next
    onChange({ changed, files: [...next.keys()] })
  }

  worker.postMessage(folder)
  return () => worker.terminate()
}
