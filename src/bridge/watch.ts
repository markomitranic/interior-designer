import type { Folder } from '../folder/files'

export type Seen = { changed: string[], isEditing: boolean }

export function watch(folder: Folder, onChange: (seen: Seen) => void) {
  const worker = new Worker(new URL('./watcher.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<Seen>) => onChange(data)
  worker.postMessage(folder)
  return () => worker.terminate()
}
