import { Box3, Vector3, type InstancedMesh, type Mesh, type Object3D } from 'three'
import { ownType } from './types'

const SMALLEST_FLOOR = 1
const LEVEL_ENOUGH = 0.99
export const SUNK = 0.05
const GARDEN = 0.5

const own = (object: Object3D) => typeof object.userData.level === 'number' ? object.userData.level as number : null

export function levelOf(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) {
    const level = own(current)
    if (level !== null) return level
  }

  return null
}

function findLevels(model: Object3D) {
  const levels = new Set([0])

  model.traverse(object => {
    const level = own(object)
    if (level !== null) levels.add(level)
  })

  return [...levels].sort((a, b) => a - b)
}

export function isRoof(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) {
    if (ownType(current) === 'roof') return true
  }

  return false
}

export const followsLevel = (object: Object3D) => own(object) !== null || ownType(object) === 'roof'

export function levelShows(object: Object3D, active: number) {
  const level = own(object)
  return ownType(object) !== 'roof' && (level === null || level <= active)
}

export function levelNames(model: Object3D) {
  const names: Record<number, string> = {}

  model.traverse(object => {
    const level = own(object)
    const name = object.userData.levelName
    if (level !== null && typeof name === 'string' && !(level in names)) names[level] = name
  })

  return names
}

export type Storey = { level: number, line: number, from: number, to: number }

function lineOf(model: Object3D, level: number, isBuilt: (object: Object3D) => boolean) {
  const around = new Box3()
  const areas = new Map<number, { area: number, height: number }>()
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  const facing = new Vector3()
  const footprint = new Vector3()

  model.traverse(node => {
    const mesh = node as Mesh
    if (!mesh.isMesh || levelOf(mesh) !== level || !isBuilt(mesh)) return
    const box = new Box3().setFromObject(mesh)
    around.union(box)
    box.getSize(footprint)
    if ((mesh as InstancedMesh).isInstancedMesh || isRoof(mesh) || footprint.x * footprint.z < SMALLEST_FLOOR) return

    const { index, attributes: { position } } = mesh.geometry
    const corner = (at: number, into: Vector3) => into.fromBufferAttribute(position, index ? index.getX(at) : at).applyMatrix4(mesh.matrixWorld)

    for (let at = 0; at < (index ?? position).count; at += 3) {
      corner(at, a)
      facing.subVectors(corner(at + 1, b), a).cross(corner(at + 2, c).sub(a))
      const area = facing.length() / 2
      if (facing.y / 2 < area * LEVEL_ENOUGH) continue

      const centimetre = Math.round(a.y * 100)
      const known = areas.get(centimetre) ?? { area: 0, height: a.y }
      areas.set(centimetre, { area: known.area + area, height: Math.max(known.height, a.y) })
    }
  })

  if (around.isEmpty()) return null
  return [...areas.values()].reduce((one, other) => other.area > one.area ? other : one, { area: 0, height: around.min.y }).height
}

export function findStoreys(model: Object3D, isBuilt: (object: Object3D) => boolean): Storey[] {
  model.updateMatrixWorld(true)

  const lines = findLevels(model).flatMap(level => {
    const line = level === 0 ? 0 : lineOf(model, level, isBuilt)
    return line === null ? [] : [{ level, line, from: line - (level === 0 ? GARDEN : SUNK) }]
  })

  return lines.map((storey, index) => ({
    ...storey,
    from: index === 0 ? -Infinity : storey.from,
    to: lines[index + 1]?.from ?? Infinity,
  }))
}

export const storeyAt = (storeys: Storey[], height: number) => storeys.findLast(({ from }) => from <= height) ?? storeys[0]
