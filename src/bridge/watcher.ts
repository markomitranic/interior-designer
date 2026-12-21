import { listFiles, readFile, type Folder, type ProjectFile } from '../folder/files'

type Stamps = Map<string, string>

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const stampsOf = (files: ProjectFile[]): Stamps => new Map(files.map(({ path, file }) => [path, `${file.lastModified}:${file.size}`]))

const differences = (before: Stamps, after: Stamps) =>
  [...new Set([...before.keys(), ...after.keys()])].filter(path => before.get(path) !== after.get(path))

const LOOK_REQUEST = '.studio/look.json'

async function filesOf(folder: Folder) {
  const look = await readFile(folder, LOOK_REQUEST).then(file => [{ path: LOOK_REQUEST, file }], () => [])
  return [...await listFiles(folder), ...look]
}

onmessage = async ({ data: folder }: MessageEvent<Folder>) => {
  let known: Stamps = new Map()
  let previous: Stamps = new Map()

  for (;;) {
    const files = await filesOf(folder).catch(() => null)
    const current = files ? stampsOf(files) : previous

    if (!differences(previous, current).length) {
      const changed = differences(known, current)
      if (changed.length) postMessage(changed)
      known = current
    }

    previous = current
    await sleep(200)
  }
}
