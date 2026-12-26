import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { backgroundFrom, lightFrom, photographSky, plainSky, softSun, studioBackground } from './skylight'
import { photographVeil } from './veil'

export type Daylight = 'auto' | 'day' | 'evening'

const themes = {
  light: { paper: '#e3ebd9', shadow: 0.14 },
  dark: { paper: '#0d1f1a', shadow: 0.4 },
}

const lights = {
  day: { sun: '#fff0dc', strength: 3.5, from: new THREE.Vector3(-0.9, 1.25, 0.35), sky: '#ffffff', ground: '#d8d0c2', fill: 0.15, environment: 0.3, backdrop: '#ffffff', traced: { sun: 3.5, sky: 0.85, lamps: 0.5, glow: 0.15, brightness: 1.35 } },
  evening: { sun: '#ffb886', strength: 1, from: new THREE.Vector3(0.95, 0.45, 0.35), sky: '#64759e', ground: '#2e2720', fill: 0.35, environment: 0.14, backdrop: '#7a809a', traced: { sun: 0.12, sky: 0.07, lamps: 1, glow: 0.4, brightness: 0.8 } },
}

const darkScheme = matchMedia('(prefers-color-scheme: dark)')

const EXPOSURE = 1.15

function beforeToneMapping(hex: string) {
  const color = new THREE.Color(hex)
  const darkest = Math.min(color.r, color.g, color.b)
  if (darkest >= 0.04) return color

  return color.addScalar(Math.sqrt(darkest / 6.25) - darkest).multiplyScalar(1 / EXPOSURE)
}

function unlitIn(objects: THREE.Object3D[]) {
  const materials = new Set<THREE.MeshBasicMaterial>()

  for (const object of objects) object.traverse(node => {
    for (const material of [(node as THREE.Mesh).material].flat()) {
      if ((material as THREE.MeshBasicMaterial)?.isMeshBasicMaterial) materials.add(material as THREE.MeshBasicMaterial)
    }
  })

  return [...materials]
}

function sortUnlit(objects: THREE.Object3D[]) {
  const skies: THREE.Mesh[] = []
  const veils: THREE.Mesh[] = []
  const shades: THREE.Mesh[] = []

  for (const object of objects) object.traverseVisible(node => {
    const mesh = node as THREE.Mesh
    const material = mesh.material as THREE.MeshBasicMaterial
    if (!mesh.isMesh || !material.isMeshBasicMaterial) return
    if (!material.transparent && material.side === THREE.BackSide) skies.push(mesh)
    else if (material.transparent && material.color.getHex() === 0) shades.push(mesh)
    else if (material.transparent) veils.push(mesh)
  })

  return { skies, veils, shades }
}

function dimmed<Key extends string>(lamp: Record<Key, number>, key: Key, share: number) {
  const before = lamp[key]
  const after = before * share
  lamp[key] = after as typeof lamp[Key]
  return () => { if (lamp[key] === after) lamp[key] = before }
}

function dimLamps(scene: THREE.Scene, level: number, glow: number) {
  const lights: THREE.Light[] = []
  const glowing = new Set<THREE.MeshStandardMaterial>()

  scene.traverse(node => {
    if ((node as THREE.PointLight).isPointLight || (node as THREE.SpotLight).isSpotLight) lights.push(node as THREE.Light)
    for (const material of [(node as THREE.Mesh).material].flat()) {
      if ((material as THREE.MeshStandardMaterial)?.emissive) glowing.add(material as THREE.MeshStandardMaterial)
    }
  })

  const brighten = [
    ...lights.map(light => dimmed(light, 'intensity', level)),
    ...[...glowing].map(material => dimmed(material, 'emissiveIntensity', glow)),
  ]
  return () => brighten.forEach(back => back())
}

export function createStage(renderer: THREE.WebGLRenderer, onChange: () => void) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = EXPOSURE
  renderer.localClippingEnabled = true

  const scene = new THREE.Scene()
  const paper = new THREE.Color()
  scene.background = paper
  const fog = new THREE.Fog(paper, 30, 110)
  scene.fog = fog
  scene.onBeforeRender = () => { undressing.push(dress()) }
  scene.onAfterRender = () => undressing.pop()?.()

  const environment = new THREE.PMREMGenerator(renderer)
  scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture
  environment.dispose()

  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 5

  const sky = new THREE.HemisphereLight()

  const shadows = new THREE.ShadowMaterial({ depthWrite: false })
  const ground = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(600, 600), shadows)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.002
  ground.receiveShadow = true

  let daylight: Daylight = 'auto'
  let backdrops: THREE.Object3D[] = []
  let unlit: THREE.MeshBasicMaterial[] = []
  let dressed = false
  const undressing: (() => void)[] = []
  const centre = new THREE.Vector3()
  let reach = 10

  scene.add(sun, sun.target, sky, ground)

  function light() {
    if (daylight !== 'auto') return lights[daylight]
    return darkScheme.matches ? lights.evening : lights.day
  }

  function placeSun() {
    sun.target.position.copy(centre)
    sun.position.copy(centre).addScaledVector(light().from.clone().normalize(), reach * 3)
  }

  function paint() {
    const theme = darkScheme.matches ? themes.dark : themes.light
    paper.copy(beforeToneMapping(theme.paper))
    fog.color.copy(paper)
    shadows.opacity = theme.shadow

    setDaylight(daylight)
  }

  function setBackdrop(next: THREE.Object3D[]) {
    backdrops = next
    unlit = unlitIn(backdrops)
    scene.fog = backdrops.length ? null : fog
    onChange()
  }

  function dress() {
    if (dressed) return () => {}
    dressed = true
    const look = light()
    const byDay = unlit.map(({ color }) => color.clone())
    for (const { color, userData } of unlit) {
      if (userData.evening && look === lights.evening) color.set(userData.evening)
      else color.multiply(new THREE.Color(look.backdrop))
    }
    const before = unlit
    return () => {
      before.forEach(({ color }, index) => color.copy(byDay[index]))
      dressed = false
    }
  }

  function setDaylight(next: Daylight) {
    daylight = next
    const look = light()

    sun.color.set(look.sun)
    sun.intensity = look.strength
    sky.color.set(look.sky)
    sky.groundColor.set(look.ground)
    sky.intensity = look.fill
    scene.environmentIntensity = look.environment
    placeSun()
    onChange()
  }

  function fit(box: THREE.Box3) {
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    reach = Math.max(sphere.radius, 2) * 1.05
    centre.copy(sphere.center)
    placeSun()

    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.5, far: reach * 5 })
    sun.shadow.camera.updateProjectionMatrix()

    clearHaze(0)

    ground.position.y = Math.min(0, box.min.y) - 0.002
  }

  function clearHaze(pulledBack: number) {
    const near = Math.max(reach * 5, 25)
    fog.near = near + pulledBack
    fog.far = near * 3.5 + pulledBack
  }

  function forTracing(camera: THREE.Camera, width: number, height: number) {
    const look = light()
    const { skies, veils, shades } = sortUnlit(backdrops)
    const before = { environment: scene.environment, intensity: scene.environmentIntensity, fog: scene.fog }
    scene.fog = null

    const photographed = skies.length ? photographSky(renderer, scene, skies, camera.getWorldPosition(new THREE.Vector3())) : null
    const { environment, scale, falling } = lightFrom(
      photographed?.light ?? plainSky(new THREE.Color(look.sky), new THREE.Color(look.ground)),
      look.traced.sky,
    )
    const background = photographed ? backgroundFrom(photographed.view, scale) : null
    const veil = veils.length ? photographVeil(renderer, scene, camera, veils, width, height) : undefined

    const brighten = dimLamps(scene, look.traced.lamps, look.traced.glow)
    const undressAfter = dress()
    const floor = new THREE.MeshStandardMaterial({ color: paper, roughness: 1 })
    const disc = softSun(look.sun, look.traced.sun, look.from, centre)
    scene.add(disc)
    const hidden = [sun, sky, ...skies, ...veils, ...shades]
    for (const object of hidden) object.visible = false
    scene.environment = environment
    scene.environmentIntensity = 1
    scene.background = background ?? studioBackground(paper, falling, look.sun, look.traced.sun, look.from)
    ground.material = floor

    return {
      look: { veil, veilLight: scale, brightness: look.traced.brightness },
      restore() {
        undressAfter()
        brighten()
        scene.remove(disc)
        for (const object of hidden) object.visible = true
        scene.environment = before.environment
        scene.environmentIntensity = before.intensity
        scene.background = paper
        scene.fog = before.fog
        ground.material = shadows
        environment.dispose()
        background?.dispose()
        floor.dispose()
      },
    }
  }

  paint()
  darkScheme.addEventListener('change', paint)

  return {
    scene,
    sun,
    hasBackdrop: () => backdrops.length > 0,
    fit,
    clearHaze,
    setBackdrop,
    setDaylight,
    daylight: () => daylight,
    forTracing,
    dispose: () => darkScheme.removeEventListener('change', paint),
  }
}
