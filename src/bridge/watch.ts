import type { Folder } from '../folder/files'

export function watch(folder: Folder, onChange: (changed: string[]) => void) {
  const worker = new Worker(new URL('./watcher.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<string[]>) => onChange(data)
  worker.postMessage(folder)
  return () => worker.terminate()
}
