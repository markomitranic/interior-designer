import * as THREE from 'three'

type Bulb = THREE.SpotLight & { radius?: number }
export type Traced = THREE.Mesh & { visibleToShadowRays?: boolean }

const RADIUS = 0.03
const HALF_THE_ROOM = Math.PI / 2 - 1e-4
const FACING = new THREE.Vector3(0.48, 0.64, 0.6)

function halfBulb(lamp: THREE.PointLight, facing: THREE.Vector3) {
  const half: Bulb = Object.assign(new THREE.SpotLight(lamp.color, lamp.intensity, lamp.distance, HALF_THE_ROOM, 1e-4, lamp.decay), { radius: RADIUS })
  half.position.setFromMatrixPosition(lamp.matrixWorld)
  half.target.position.copy(half.position).add(facing)
  half.updateMatrixWorld()
  half.target.updateMatrixWorld()
  return half
}

export function realBulbs(scene: THREE.Scene) {
  const lamps: THREE.PointLight[] = []
  const clear: Traced[] = []

  scene.updateMatrixWorld()
  scene.traverseVisible(node => {
    if ((node as THREE.PointLight).isPointLight) lamps.push(node as THREE.PointLight)
    if ((node as THREE.Mesh).isMesh && node.userData.shadow === false) clear.push(node as Traced)
  })

  const halves = lamps.flatMap(lamp => [halfBulb(lamp, FACING), halfBulb(lamp, FACING.clone().negate())])
  scene.add(...halves)
  for (const lamp of lamps) lamp.visible = false
  for (const mesh of clear) mesh.visibleToShadowRays = false

  return () => {
    scene.remove(...halves)
    for (const lamp of lamps) lamp.visible = true
    for (const mesh of clear) mesh.visibleToShadowRays = true
  }
}
