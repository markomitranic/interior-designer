import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'

const plainRaycast = THREE.Mesh.prototype.raycast
const sphere = new THREE.Sphere()

const bends = (mesh: THREE.Mesh) => (mesh as THREE.SkinnedMesh).isSkinnedMesh === true || mesh.morphTargetInfluences !== undefined

THREE.Mesh.prototype.raycast = function (this: THREE.Mesh, raycaster, hits) {
  const { geometry } = this
  if (bends(this) || !geometry.attributes.position) return plainRaycast.call(this, raycaster, hits)

  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  if (!raycaster.ray.intersectsSphere(sphere.copy(geometry.boundingSphere!).applyMatrix4(this.matrixWorld))) return

  geometry.boundsTree ??= new MeshBVH(geometry, { indirect: true })
  acceleratedRaycast.call(this, raycaster, hits)
}
