import { Box3, type Object3D } from 'three'

const own = (object: Object3D) => typeof object.userData.level === 'number' ? object.userData.level as number : null

export function levelOf(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) {
    const level = own(current)
    if (level !== null) return level
  }

  return null
}

export function findLevels(model: Object3D) {
  const levels = new Set([0])

  model.traverse(object => {
    const level = own(object)
    if (level !== null) levels.add(level)
  })

  return [...levels].sort((a, b) => a - b)
}

export function floorToSee(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) {
    if (current.userData.roof === true) return null
  }

  return levelOf(object) ?? 0
}

export const followsLevel = (object: Object3D) => own(object) !== null || object.userData.roof === true

export function levelShows(object: Object3D, active: number | null) {
  if (active === null) return true

  const level = own(object)
  return object.userData.roof !== true && (level === null || level <= active)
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

export function floorOf(model: Object3D, level: number) {
  const box = new Box3()

  model.traverse(object => {
    if (own(object) === level) box.expandByObject(object)
  })

  return box.isEmpty() ? null : box.min.y
}
