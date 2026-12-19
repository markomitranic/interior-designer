import { listFiles, type Folder } from '../folder/files'

export type Listing = [path: string, modified: number, size: number][]

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

onmessage = async ({ data: folder }: MessageEvent<Folder>) => {
  let previous = ''
  let posted = ''

  for (;;) {
    const files = await listFiles(folder).catch(() => null)
    const signature = files ? JSON.stringify(files.map(({ path, file }) => [path, file.lastModified, file.size])) : previous

    if (signature === previous && signature !== posted) {
      posted = signature
      postMessage(JSON.parse(signature))
    }

    previous = signature
    await sleep(200)
  }
}
