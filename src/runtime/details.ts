import * as THREE from 'three'

const OWN_KEEPING = new Set(['parent', 'matrix', 'matrixWorld', 'matrixWorldNeedsUpdate', 'modelViewMatrix', 'normalMatrix', 'castShadow', 'receiveShadow', 'boundingBox', 'boundingSphere', '_listeners'])

const measures = [THREE.Vector2, THREE.Vector3, THREE.Vector4, THREE.Quaternion, THREE.Euler, THREE.Matrix3, THREE.Matrix4, THREE.Color]

export const isMeasure = (value: unknown): value is THREE.Vector3 => measures.some(kind => value instanceof kind)

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype)

export const isObject = (value: unknown): value is THREE.Object3D => (value as THREE.Object3D | null)?.isObject3D === true

const isLook = (value: unknown) => (value as THREE.Material | null)?.isMaterial === true || (value as THREE.Texture | null)?.isTexture === true

const isGeometry = (value: unknown): value is THREE.BufferGeometry => (value as THREE.BufferGeometry | null)?.isBufferGeometry === true

export const isCollection = (value: unknown): value is Map<unknown, unknown> | Set<unknown> => value instanceof Map || value instanceof Set

const isBuffer = (value: unknown): value is THREE.BufferAttribute | THREE.InterleavedBufferAttribute =>
  value instanceof THREE.BufferAttribute || value instanceof THREE.InterleavedBufferAttribute

function partsOf(value: object): unknown[] {
  if (isBuffer(value)) return [value instanceof THREE.InterleavedBufferAttribute ? value.data.version : value.version]
  if (isGeometry(value)) return [value.index, ...Object.values(value.attributes), value.groups, value.drawRange]
  if (isCollection(value)) return [...value.keys(), ...value.values()]
  return Object.entries(value).flatMap(([key, part]) => OWN_KEEPING.has(key) || (key === 'version' && isLook(value)) ? [] : [part])
}

export function detailsOf(value: unknown, seen = new Set<unknown>()): unknown[] {
  if (typeof value !== 'object' || value === null || value instanceof THREE.Loader || seen.has(value)) return [value]
  if (isMeasure(value)) return value.toArray()
  seen.add(value)

  const isOpen = (part: unknown) => isRecord(value) || isCollection(value) || isRecord(part) || isCollection(part) || isMeasure(part) || isLook(part) || isGeometry(part) || isBuffer(part) || isObject(part)
  const details = partsOf(value).flatMap(part => isOpen(part) ? detailsOf(part, seen) : [part])
  return isObject(value) ? [value, value.parent, ...details] : [value, ...details]
}

export const isSame = (one: unknown[], other: unknown[]) => one.length === other.length && one.every((detail, at) => Object.is(detail, other[at]))
