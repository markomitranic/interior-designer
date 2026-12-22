import * as THREE from 'three'

const RESERVE = { points: 8, spots: 4 }

THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .replaceAll('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight')

function topUp(spares: THREE.Light[], create: () => THREE.Light, burning: number, reserve: number) {
  if (burning > spares.length || !spares.length) while (spares.length < burning + reserve) spares.push(create())
  spares.forEach((spare, index) => { spare.visible = index >= burning })
}

export function createSpareLights(scene: THREE.Scene) {
  const group = new THREE.Group()
  const points: THREE.Light[] = []
  const spots: THREE.Light[] = []
  scene.add(group)

  const add = (light: THREE.Light) => {
    group.add(light)
    return light
  }

  function balance() {
    let burningPoints = 0
    let burningSpots = 0
    group.visible = false
    scene.traverseVisible(node => {
      if ((node as THREE.PointLight).isPointLight) burningPoints++
      else if ((node as THREE.SpotLight).isSpotLight) burningSpots++
    })
    group.visible = true

    topUp(points, () => add(new THREE.PointLight('#000000', 0, 0.01)), burningPoints, RESERVE.points)
    topUp(spots, () => add(new THREE.SpotLight('#000000', 0, 0.01)), burningSpots, RESERVE.spots)
  }

  return { group, balance }
}
