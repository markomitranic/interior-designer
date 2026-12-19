import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const paper = new THREE.Color('#ebe8e2')

export function createStage(renderer: THREE.WebGLRenderer) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.localClippingEnabled = true

  const scene = new THREE.Scene()
  scene.background = paper
  const fog = new THREE.Fog(paper, 30, 110)
  scene.fog = fog

  const environment = new THREE.PMREMGenerator(renderer)
  scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.5
  environment.dispose()

  const sun = new THREE.DirectionalLight('#fff2df', 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 3

  const sky = new THREE.HemisphereLight('#ffffff', '#d8d0c2', 0.6)

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShadowMaterial({ opacity: 0.14, depthWrite: false }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.002
  ground.receiveShadow = true

  const grid = new THREE.GridHelper(240, 240, '#c3bcb0', '#d7d2c9')
  grid.position.y = -0.001

  scene.add(sun, sun.target, sky, ground, grid)

  function fit(box: THREE.Box3) {
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const reach = Math.max(sphere.radius, 2) * 1.05

    sun.target.position.copy(sphere.center)
    sun.position.copy(sphere.center).add(new THREE.Vector3(0.62, 1, 0.82).normalize().multiplyScalar(reach * 3))

    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.5, far: reach * 5 })
    sun.shadow.camera.updateProjectionMatrix()

    fog.near = Math.max(reach * 5, 25)
    fog.far = fog.near * 3.5

    ground.position.y = Math.min(0, box.min.y) - 0.002
    grid.position.y = ground.position.y + 0.001
  }

  return { scene, fit }
}
