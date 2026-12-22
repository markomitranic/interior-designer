import { writeFile, type Folder } from '../folder/files'
import type { Vector3Tuple } from 'three'
import type { Log } from '../runtime/load'
import type { SceneError } from '../runtime/errors'
import type { Decision, Described, Viewer } from '../viewer/viewer'

type Status =
  | { ok: true, logs: Log[], levels: number[], decisions: Decision[], objects: Described[], storage: Pick<Described, 'name' | 'size'>[] }
  | { ok: false, error: SceneError, logs: Log[] }

const toMillimetre = (_: string, value: unknown) => typeof value === 'number' ? Math.round(value * 1000) / 1000 : value

const format = (report: object) => `${JSON.stringify(report, toMillimetre, 2)}\n`

export async function writeStatus(folder: Folder, status: Status) {
  const report = { renderedAt: new Date().toISOString(), ...status }
  await writeFile(folder, '.studio/status.json', format(report))
}

export async function writeView(folder: Folder, viewer: Viewer) {
  await writeFile(folder, '.studio/view.png', await viewer.photograph('view'))
}

export async function writePhotos(folder: Folder, viewer: Viewer) {
  await writeView(folder, viewer)
  await writeFile(folder, '.studio/overview.png', await viewer.photograph('overview'))
  await writeFile(folder, '.studio/top.png', await viewer.photograph('top'))
}

export async function writeSelection(folder: Folder, selection: Described & { point: Vector3Tuple }) {
  const report = { pickedAt: new Date().toISOString(), ...selection }
  await writeFile(folder, '.studio/selection.json', format(report))
}
