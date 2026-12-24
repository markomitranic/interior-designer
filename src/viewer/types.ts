import type { Object3D } from 'three'

export const types = ['wall', 'roof', 'fixture', 'backdrop'] as const

export type Type = typeof types[number]

export const ownType = ({ userData }: Object3D): Type | null => types.find(type => type === userData.type) ?? null

export function typeOf(object: Object3D) {
  let nearest: Type | null = null

  for (let current: Object3D | null = object; current; current = current.parent) {
    const type = ownType(current)
    if (type === 'backdrop') return type
    nearest ??= type
  }

  return nearest
}

export const inBackdrop = (object: Object3D) => typeOf(object) === 'backdrop'

export const isFixture = (object: Object3D) => ownType(object) === 'fixture' && object.name !== ''

export function unknownTypes(model: Object3D) {
  const unknown: string[] = []
  model.traverse(({ name, userData: { type } }) => {
    if (type !== undefined && !types.includes(type)) unknown.push(`“${name}”: ${JSON.stringify(type)}`)
  })
  return unknown
}
