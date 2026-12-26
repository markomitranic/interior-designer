import * as THREE from 'three'

export type Side = 'front' | 'back' | 'left' | 'right' | 'above'

export type Aim = { object?: string, from?: Side | THREE.Vector3Tuple, at?: THREE.Vector3Tuple }

const LENS = 40

const sides: Record<Side, THREE.Vector3Tuple> = {
  front: [0.35, 0.3, 1],
  back: [-0.35, 0.3, -1],
  left: [-1, 0.3, 0.35],
  right: [1, 0.3, -0.35],
  above: [0, 1, 0.01],
}

export function aim({ from = 'front', at }: Aim, subject: THREE.Object3D | null, bounds: THREE.Box3 | null, aspect: number) {
  const camera = new THREE.PerspectiveCamera(LENS, aspect, 0.01, 2000)

  if (Array.isArray(from)) {
    const target = at ? new THREE.Vector3(...at) : bounds?.getCenter(new THREE.Vector3())
    if (!target) throw new Error('Give an object to look at, or both at and from as [x, y, z].')

    camera.position.set(...from)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    return camera
  }

  if (!subject || !bounds) throw new Error('Give an object to look at, or both at and from as [x, y, z].')
  if (!(from in sides)) throw new Error(`from is one of ${Object.keys(sides).join(', ')}, or a point [x, y, z].`)

  const sphere = bounds.getBoundingSphere(new THREE.Sphere())
  const direction = new THREE.Vector3(...sides[from]).normalize().applyQuaternion(subject.getWorldQuaternion(new THREE.Quaternion()))
  const narrowest = Math.min(LENS, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(LENS) / 2) * aspect)))
  const distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(narrowest) / 2) * 1.05

  camera.position.copy(sphere.center).addScaledVector(direction, distance)
  camera.lookAt(sphere.center)
  camera.updateMatrixWorld()
  return camera
}
