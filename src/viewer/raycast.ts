import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'

const plainRaycast = THREE.Mesh.prototype.raycast
const sphere = new THREE.Sphere()

export const bends = (mesh: THREE.Mesh) => (mesh as THREE.SkinnedMesh).isSkinnedMesh === true || mesh.morphTargetInfluences !== undefined

export const treeOf = (geometry: THREE.BufferGeometry) => (geometry.boundsTree ??= new MeshBVH(geometry, { indirect: true })) as MeshBVH

export function isInside(mesh: THREE.Mesh, point: THREE.Vector3) {
  const ray = new THREE.Ray(point.clone(), new THREE.Vector3(0, 1, 0)).applyMatrix4(mesh.matrixWorld.clone().invert())
  return treeOf(mesh.geometry).raycast(ray, THREE.DoubleSide).length % 2 === 1
}

THREE.Mesh.prototype.raycast = function (this: THREE.Mesh, raycaster, hits) {
  const { geometry } = this
  if (bends(this) || !geometry.attributes.position) return plainRaycast.call(this, raycaster, hits)

  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  if (!raycaster.ray.intersectsSphere(sphere.copy(geometry.boundingSphere!).applyMatrix4(this.matrixWorld))) return

  treeOf(geometry)
  acceleratedRaycast.call(this, raycaster, hits)
}
