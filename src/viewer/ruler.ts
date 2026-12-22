import * as THREE from 'three'

export type Measured = { from: THREE.Vector3Tuple, to: THREE.Vector3Tuple }

export const axes = ['x', 'y', 'z'] as const

export type Axis = typeof axes[number]

export type Anchor = { object: string, offset: THREE.Vector3Tuple }

export type End = { at: THREE.Vector3Tuple, on?: Anchor }

export type Tape = Measured & { id: string, level: number, fromOn?: Anchor, toOn?: Anchor, axis?: Axis }

export type Ruler = { from: End | null }

export type Reading = { end: End, axis?: Axis, caught: { kind: 'corner' | 'edge', at: THREE.Vector3Tuple } | null }

export type Keys = Pick<MouseEvent, 'shiftKey' | 'ctrlKey'>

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

function longestAxis({ x, y, z }: THREE.Vector3): Axis {
  const longest = Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
  if (Math.abs(x) === longest) return 'x'
  return Math.abs(z) === longest ? 'z' : 'y'
}

export function measureTo(from: THREE.Vector3, point: THREE.Vector3, flat: boolean, straight: boolean) {
  const to = flat ? point.clone().setY(from.y) : point.clone()
  if (!straight) return { to }

  const axis = longestAxis(to.clone().sub(from))
  return { axis, to: from.clone().setComponent(axes.indexOf(axis), to[axis]) }
}

const alongside = (leading: THREE.Vector3Tuple, other: THREE.Vector3Tuple, axis: Axis) =>
  leading.with(axes.indexOf(axis), other[axes.indexOf(axis)]) as THREE.Vector3Tuple

export function lineOf({ fromOn, toOn, axis }: Pick<Tape, 'fromOn' | 'toOn' | 'axis'>, { from, to }: Measured): Measured {
  if (!axis) return { from, to }
  return toOn && !fromOn ? { from: alongside(to, from, axis), to } : { from, to: alongside(from, to, axis) }
}
