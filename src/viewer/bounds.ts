import * as THREE from 'three'

export function inBackdrop(object: THREE.Object3D) {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (current.userData.backdrop === true) return true
  }

  return false
}

export function isShown(object: THREE.Object3D) {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false
  }

  return true
}

export function onThePlot(object: THREE.Object3D): THREE.Object3D[] {
  if (!object.visible || object.userData.backdrop === true) return []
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

export function boxAround(objects: THREE.Object3D[]) {
  const box = new THREE.Box3()
  for (const object of objects) box.union(new THREE.Box3().setFromObject(object))
  return box
}
