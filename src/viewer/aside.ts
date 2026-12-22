import * as THREE from 'three'

const LOOKING_DOWN_FROM = 4
const COVERS = 0.75

export function createAside(model: THREE.Object3D, plot: THREE.Box3, recast: () => void) {
  const screens: { object: THREE.Object3D, sphere: THREE.Sphere }[] = []
  model.traverse(object => {
    if (object.userData.aside !== true) return
    screens.push({ object, sphere: new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere()) })
  })

  const { min, max } = plot
  const sights = [
    plot.getCenter(new THREE.Vector3()),
    new THREE.Vector3(min.x, min.y, min.z),
    new THREE.Vector3(max.x, min.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3((min.x + max.x) / 2, min.y, max.z),
    new THREE.Vector3((min.x + max.x) / 2, min.y, min.z),
    new THREE.Vector3(min.x, min.y, (min.z + max.z) / 2),
    new THREE.Vector3(max.x, min.y, (min.z + max.z) / 2),
  ]
  const eye = new THREE.Vector3()
  const line = new THREE.Line3()
  const nearest = new THREE.Vector3()

  function inTheWay({ center, radius }: THREE.Sphere) {
    return sights.some(sight => line.set(eye, sight).closestPointToPoint(center, true, nearest).distanceTo(center) < radius * COVERS)
  }

  return {
    update(camera: THREE.Camera) {
      camera.getWorldPosition(eye)
      const lookingDown = eye.y > min.y + LOOKING_DOWN_FROM
      for (const { object, sphere } of screens) {
        const visible = !(lookingDown && inTheWay(sphere))
        if (object.visible !== visible) recast()
        object.visible = visible
      }
    },
  }
}
