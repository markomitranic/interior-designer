import * as THREE from 'three'
import { measuredBox, originOf, undersideOf } from './bounds'

export const holders = ['floor', 'surface', 'wall', 'ceiling'] as const

export type HeldBy = typeof holders[number]

const FLAT = 0.15
const RAISED = 0.3
const HUNG = 0.9
const CEILING = 2
const TABLETOP = { across: 0.6, tall: 0.7 }

export const saysHeldBy = (piece: THREE.Object3D) => holders.includes(piece.userData.heldBy)

export const heldBy = (piece: THREE.Object3D): HeldBy => piece.userData.heldBy

export const hangs = (piece: THREE.Object3D) => heldBy(piece) === 'wall' || heldBy(piece) === 'ceiling'

export function guessHeldBy(piece: THREE.Object3D, floor: number, stowed: boolean): HeldBy {
  const box = measuredBox(piece)
  const { x: across, z: deep } = box.getSize(new THREE.Vector3())
  const above = undersideOf(piece) - floor
  const stands = originOf(piece) - floor
  const small = Math.max(across, deep) <= TABLETOP.across && box.max.y <= TABLETOP.tall

  if (piece.userData.wall === true) return 'wall'
  if (above > HUNG && deep < FLAT && deep * 2 <= across) return 'wall'
  if (small && (stowed || (stands > RAISED && stands < CEILING))) return 'surface'
  if (above > HUNG) return 'ceiling'
  if (above > RAISED) return 'surface'
  return 'floor'
}
