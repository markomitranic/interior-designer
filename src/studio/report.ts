import { listFiles, writeFile, type Folder } from '../folder/files'
import type { Vector3Tuple } from 'three'
import type { Log } from '../runtime/load'
import type { SceneError } from '../runtime/errors'
import type { Shelf } from '../kit/finishes'
import type { Decision, Described, Viewer } from '../viewer/viewer'
import { isCode } from '../paths'
import { isNote } from './todos'

const MOST_LISTED = 50

type Status =
  | { errors: SceneError[], logs: Log[], alwaysRemade: string[], levels: number[], decisions: Decision[], objects: Described[], surfaces: ReturnType<Viewer['surfaces']>, finishes: Record<Shelf, string[]>, storage: Pick<Described, 'name' | 'size'>[], unused: string[] }
  | { errors: SceneError[], logs: Log[] }

const toMillimetre = (_: string, value: unknown) => typeof value === 'number' ? Math.round(value * 1000) / 1000 : value

const format = (report: object) => `${JSON.stringify(report, toMillimetre, 2)}\n`

export async function writeStatus(folder: Folder, status: Status) {
  const { errors, logs, ...rest } = status
  const unlisted = errors.length - MOST_LISTED
  const report = { renderedAt: new Date().toISOString(), ok: errors.length === 0, errors: errors.slice(0, MOST_LISTED), ...(unlisted > 0 && { unlisted }), logs, ...rest }
  await writeFile(folder, '.studio/status.json', format(report))
}

export async function unusedIn(folder: Folder, served: Set<string>) {
  const used = new Set([...served].map(path => path.normalize()))
  const paths = (await listFiles(folder)).map(({ path }) => path)
  return paths.filter(path => (isCode(path) || /\.(gltf|glb|png|jpe?g|webp|avif)$/i.test(path)) && !isNote(path) && !used.has(path.normalize()))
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
