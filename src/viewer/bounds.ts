import * as THREE from 'three'
import { inBackdrop, ownType } from './types'
import type { When } from '../kit/flags'

export function shade(object: THREE.Object3D) {
  object.traverse(node => {
    if (!(node as THREE.Mesh).isMesh) return
    const shadow = node.userData.shadow !== false && !inBackdrop(node)
    node.castShadow = shadow
    node.receiveShadow = shadow
  })
}

export function followTime(root: THREE.Object3D, now: When) {
  root.traverse(node => {
    try {
      node.userData.time?.(now, node)
    } catch (error) {
      console.error(`userData.time of “${node.name}” failed:`, error)
    }
  })
  shade(root)
}

export function isShown(object: THREE.Object3D) {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false
  }

  return true
}

export function onThePlot(object: THREE.Object3D): THREE.Object3D[] {
  if (!object.visible || ownType(object) === 'backdrop') return []
  return [object, ...object.children.flatMap(onThePlot)]
}

export function ownBox(object: THREE.Object3D) {
  object.updateWorldMatrix(true, true)
  const inverse = object.matrixWorld.clone().invert()
  const relative = new THREE.Matrix4()
  const part = new THREE.Box3()
  const box = new THREE.Box3()

  object.traverse(node => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return

    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    relative.multiplyMatrices(inverse, mesh.matrixWorld)
    box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(relative))
  })

  return box
}

export function measuredBox(object: THREE.Object3D) {
  const box = ownBox(object)
  const scale = object.getWorldScale(new THREE.Vector3())
  return box.isEmpty() ? box : new THREE.Box3().setFromPoints([box.min.multiply(scale), box.max.multiply(scale)])
}

export function sizeOf(object: THREE.Object3D): THREE.Vector3Tuple {
  const { x, y, z } = measuredBox(object).getSize(new THREE.Vector3())
  return [x, y, z]
}

export const originOf = (object: THREE.Object3D) => object.getWorldPosition(new THREE.Vector3()).y

export function undersideOf(object: THREE.Object3D) {
  const box = boxAround([object])
  return box.isEmpty() ? originOf(object) : box.min.y
}

export const footOf = (object: THREE.Object3D) => Math.max(originOf(object), undersideOf(object))

export function boxAround(objects: THREE.Object3D[]) {
  const box = new THREE.Box3()
  for (const object of objects) box.union(new THREE.Box3().setFromObject(object))
  return box
}

export function pushInto(plot: THREE.Box3, { min, max }: THREE.Box3) {
  return new THREE.Vector3(
    Math.max(plot.min.x - min.x, Math.min(plot.max.x - max.x, 0)),
    0,
    Math.max(plot.min.z - min.z, Math.min(plot.max.z - max.z, 0)),
  )
}
