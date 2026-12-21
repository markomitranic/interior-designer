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
