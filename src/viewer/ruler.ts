import * as THREE from 'three'

export type Measured = { from: THREE.Vector3Tuple, to: THREE.Vector3Tuple }

export type Ruler = { from: THREE.Vector3Tuple | null }

export const lengthOf = ({ from, to }: Measured) => Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])

const insideEdges: ((at: THREE.Vector4) => number)[] = [
  ({ x, w }) => w + x,
  ({ x, w }) => w - x,
  ({ y, w }) => w + y,
  ({ y, w }) => w - y,
  ({ z, w }) => w + z,
  ({ z, w }) => w - z,
]

export function visiblePart({ from, to }: Measured, camera: THREE.Camera) {
  const seenBy = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const start = new THREE.Vector4(...from, 1).applyMatrix4(seenBy)
  const end = new THREE.Vector4(...to, 1).applyMatrix4(seenBy)
  let enters = 0
  let leaves = 1

  for (const inside of insideEdges) {
    const atStart = inside(start)
    const atEnd = inside(end)
    if (atStart < 0 && atEnd < 0) return null
    if (atStart < 0) enters = Math.max(enters, atStart / (atStart - atEnd))
    if (atEnd < 0) leaves = Math.min(leaves, atStart / (atStart - atEnd))
  }

  return enters > leaves ? null : { enters, leaves, from: start.clone().lerp(end, enters), to: start.clone().lerp(end, leaves) }
}

function longestSide({ x, y, z }: THREE.Vector3) {
  const longest = Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
  if (Math.abs(x) === longest) return new THREE.Vector3(x, 0, 0)
  if (Math.abs(z) === longest) return new THREE.Vector3(0, 0, z)
  return new THREE.Vector3(0, y, 0)
}

export function measureTo(from: THREE.Vector3, point: THREE.Vector3, flat: boolean, straight: boolean) {
  const step = point.clone().sub(from)
  if (flat) step.y = 0
  return from.clone().add(straight ? longestSide(step) : step)
}
