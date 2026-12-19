import type { Object3D } from 'three'

const own = (object: Object3D) => typeof object.userData.level === 'number' ? object.userData.level as number : null

export function levelOf(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) {
    const level = own(current)
    if (level !== null) return level
  }

  return null
}

export function findLevels(model: Object3D) {
  const levels = new Set<number>()

  model.traverse(object => {
    const level = own(object)
    if (level !== null) levels.add(level)
  })

  return [...levels].sort((a, b) => a - b)
}

export function showLevel(model: Object3D, active: number | null) {
  model.traverse(object => {
    const level = own(object)
    if (level !== null) object.visible = active === null || level <= active
  })
}
