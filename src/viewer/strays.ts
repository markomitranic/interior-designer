import * as THREE from 'three'
import { boxAround, pushInto } from './bounds'
import { isRoof, levelOf, storeyAt, SUNK, type Storey } from './levels'
import { TALL } from './navigation'
import { ownType } from './types'

const EDGE = 0.02
const CLEAR = 0.001

type House = {
  storeys: Storey[]
  plot: THREE.Box3
  isPiece: (object: THREE.Object3D) => boolean
  isPicked: (object: THREE.Object3D) => boolean
}

export const isOutside = (plot: THREE.Box3, point: THREE.Vector3) => pushInto(plot, new THREE.Box3(point, point)).length() > EDGE

const isBuilding = (object: THREE.Object3D) => object.userData.opening === true || ownType(object) === 'wall' || ownType(object) === 'roof'

function isOver(model: THREE.Object3D, { level, line }: Storey, point: THREE.Vector3) {
  const meshes: THREE.Object3D[] = []
  model.traverse(node => { if ((node as THREE.Mesh).isMesh && (levelOf(node) === level || isRoof(node))) meshes.push(node) })

  const below = new THREE.Raycaster(point, new THREE.Vector3(0, -1, 0)).intersectObjects(meshes, false)
  const first = below.find(({ object, point }) => isRoof(object) || Math.abs(point.y - line) < SUNK)
  return first !== undefined && !isRoof(first.object)
}

function floorOf(model: THREE.Object3D, storeys: Storey[], object: THREE.Object3D) {
  const own = storeys.find(({ level }) => level === levelOf(object))
  const box = boxAround([object])
  if (!own || box.isEmpty()) return own

  const found = storeyAt(storeys, box.min.y)
  const middle = box.getCenter(new THREE.Vector3())
  const isAbove = found.line > own.line && middle.y > found.line + CLEAR && isOver(model, found, middle)
  const isBelow = own.line - found.line > TALL && box.max.y < (own.line + found.line) / 2
  return isAbove || isBelow ? found : own
}

export function findStrays(model: THREE.Object3D, { storeys, plot, isPiece, isPicked }: House) {
  function outside(piece: THREE.Object3D) {
    const middle = boxAround([piece]).getCenter(new THREE.Vector3())
    if (!isOutside(plot, middle)) return []
    return [`“${piece.name}” stands outside the property, around x ${middle.x.toFixed(1)}, z ${middle.z.toFixed(1)}. Change its “at” in layout.json. If the property does reach that far, build the ground out to the property line.`]
  }

  function visit(object: THREE.Object3D): string[] {
    if (ownType(object) === 'backdrop' || !isPicked(object)) return []
    if (isPiece(object)) return outside(object)
    if (isBuilding(object)) return []

    const level = levelOf(object)
    const floor = object.name ? floorOf(model, storeys, object) : undefined
    if (!floor || floor.level === level) return object.children.flatMap(visit)
    return [`“${object.name}” has userData.level ${level}, its own or from a group around it, but stands at the height of level ${floor.level}. If the person can move it, give it an entry in layout.json, and its height decides. Otherwise set userData.level = ${floor.level} on it, or correct its height.`]
  }

  return visit(model)
}
