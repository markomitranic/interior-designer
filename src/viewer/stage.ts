import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { backgroundFrom, lightFrom, photographSky, plainSky, SKY_LIGHT_WIDTH, SKY_VIEW_WIDTH, softSun, studioBackground } from './skylight'
import { veilWithSky } from './atmosphere'
import { createHeavens } from './heavens'
import { COPENHAGEN, hoursFor, whenAt, type Daylight, type Place, type Season, type Weather, type When } from './sun'
import type { Traced } from './bulbs'
import { photographVeil } from './veil'

export type { Daylight }

const themes = {
  light: { paper: '#e3ebd9', shadow: 0.14 },
  dark: { paper: '#0d1f1a', shadow: 0.4 },
}

const day = { sky: '#ffffff', ground: '#d8d0c2', fill: 0.15, environment: 0.3, backdrop: '#ffffff', traced: { sky: 0.85, lamps: 0.12, glow: 0.07 } }
const night = { sky: '#64759e', ground: '#2e2720', fill: 0.35, environment: 0.14, backdrop: '#7a809a', traced: { sky: 0.07, lamps: 1, glow: 0.4 } }

const overcast = { sun: '#f4f3f0', strength: 0.35, sky: '#f2f4f6', ground: '#bdb6aa', fill: 1.1, environment: 0.45, traced: 0.3 }

const twilight = { sky: '#d9b3bd', backdrop: '#e6a98f' }

const SUN = { high: '#fff0dc', low: '#ff9a52', strength: 3.5, traced: 3.5 }
const MOON = { color: '#b9c6e4', strength: 0.3, traced: 0.1 }

const { smoothstep, lerp, degToRad } = THREE.MathUtils

function towards(north: number, { altitude, bearing }: { altitude: number, bearing: number }) {
  const up = degToRad(altitude)
  const around = degToRad(north + bearing)
  return new THREE.Vector3(Math.cos(up) * Math.sin(around), Math.sin(up), -Math.cos(up) * Math.cos(around))
}

const mixed = (from: string, to: string, share: number) => '#' + new THREE.Color(from).lerp(new THREE.Color(to), share).getHexString()

function lookAt(when: When, place: Place) {
  const sunUp = smoothstep(when.sun.altitude, -1, 5)
  const moonUp = smoothstep(when.moon.altitude, 0, 6) * when.moon.lit * smoothstep(-when.sun.altitude, 1, 4)
  const daylight = smoothstep(when.sun.altitude, -6, 6)
  const lampsPale = smoothstep(when.sun.altitude, 0, 25)
  const sunFrom = towards(place.north, when.sun)
  const moonFrom = towards(place.north, when.moon)
  const cloudy = when.weather === 'cloudy'
  const light = when.sun.altitude > -1.5
    ? cloudy
      ? { sun: overcast.sun, strength: overcast.strength * sunUp, from: sunFrom, tracedSun: overcast.traced * sunUp }
      : { sun: mixed(SUN.low, SUN.high, smoothstep(when.sun.altitude, 0, 25)), strength: SUN.strength * sunUp, from: sunFrom, tracedSun: SUN.traced * sunUp }
    : { sun: MOON.color, strength: cloudy ? 0 : MOON.strength * moonUp, from: moonFrom, tracedSun: cloudy ? 0 : MOON.traced * moonUp }
  const glow = (cloudy ? 0.5 : 1) * smoothstep(when.sun.altitude, -5, 0) * (1 - smoothstep(when.sun.altitude, 3, 12))
  const byDay = <Key extends 'fill' | 'environment'>(key: Key) => lerp(night[key], cloudy ? overcast[key] : day[key], daylight)

  return {
    ...light,
    sunFrom,
    moonFrom,
    night: 1 - smoothstep(when.sun.altitude, -11, -5),
    moonGlow: 0.3 + 0.7 * (1 - daylight),
    sky: mixed(mixed(night.sky, cloudy ? overcast.sky : day.sky, daylight), twilight.sky, glow * 0.6),
    ground: mixed(night.ground, cloudy ? overcast.ground : day.ground, daylight),
    fill: byDay('fill'),
    environment: byDay('environment'),
    veil: (cloudy ? smoothstep(when.sun.altitude, -7, -1) : smoothstep(when.sun.altitude, -10, -4)) * (1 - smoothstep(when.sun.altitude, 3, 12)),
    backdrop: mixed(mixed(night.backdrop, day.backdrop, daylight), twilight.backdrop, glow * 0.6),
    traced: {
      sun: light.tracedSun,
      sky: lerp(night.traced.sky, day.traced.sky, daylight),
      lamps: lerp(night.traced.lamps, day.traced.lamps, lampsPale),
      glow: lerp(night.traced.glow, day.traced.glow, lampsPale),
    },
  }
}

const EXPOSURE = 1.15
const LOW_SUN = Math.sin(degToRad(10))

function beforeToneMapping(hex: string) {
  const color = new THREE.Color(hex)
  const darkest = Math.min(color.r, color.g, color.b)
  if (darkest >= 0.04) return color

  return color.addScalar(Math.sqrt(darkest / 6.25) - darkest).multiplyScalar(1 / EXPOSURE)
}

function unlitIn(objects: THREE.Object3D[]) {
  const materials = new Set<THREE.MeshBasicMaterial>()

  for (const object of objects) object.traverse(node => {
    for (const material of [(node as THREE.Mesh).material].flat() as THREE.MeshBasicMaterial[]) {
      if (material?.isMeshBasicMaterial && (material.transparent || material.side === THREE.BackSide)) materials.add(material)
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

function letLightThrough(objects: THREE.Object3D[]) {
  const meshes: Traced[] = []
  for (const object of objects) object.traverse(node => { if ((node as Traced).isMesh && node.userData.shadow !== false) meshes.push(node as Traced) })
  for (const mesh of meshes) mesh.visibleToShadowRays = false
  return () => { for (const mesh of meshes) mesh.visibleToShadowRays = true }
}

export function createStage(renderer: THREE.WebGLRenderer, onChange: () => void, darkScheme?: MediaQueryList) {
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
  let season: Season = 'summer'
  let weather: Weather = 'sunny'
  let place: Place = COPENHAGEN
  let look = lookAt(when(), place)
  const heavens = createHeavens(onChange)
  const horizon = { sky: { value: heavens.clearSky }, share: { value: 0 } }
  const timeListeners = new Set<(now: When) => void>()
  let backdrops: THREE.Object3D[] = []
  let unlit: THREE.MeshBasicMaterial[] = []
  let dressed = false
  const undressing: (() => void)[] = []
  const centre = new THREE.Vector3()
  let reach = 10

  scene.add(sun, sun.target, sky, ground)

  function hours() {
    const preset = daylight === 'auto' ? (darkScheme?.matches ? 'evening' : 'day') : daylight
    return hoursFor(preset, place, season)
  }

  function when() {
    return whenAt(place, season, hours(), weather)
  }

  function placeSun() {
    sun.target.position.copy(centre)
    sun.position.copy(centre).addScaledVector(look.from, reach * 3)
  }

  function paint() {
    const theme = darkScheme?.matches ? themes.dark : themes.light
    paper.copy(beforeToneMapping(theme.paper))
    fog.color.copy(paper)
    shadows.opacity = theme.shadow

    setDaylight(daylight)
  }

  function setBackdrop(next: THREE.Object3D[]) {
    backdrops = next
    unlit = unlitIn(backdrops)
    for (const material of unlit) if (material.transparent && material.color.getHex() !== 0) veilWithSky(material, horizon)
    scene.fog = backdrops.length ? null : fog
    if (backdrops.length) scene.add(heavens.group)
    else heavens.group.removeFromParent()
    onChange()
  }

  function dress() {
    if (dressed) return () => {}
    dressed = true
    const byDay = unlit.map(({ color }) => color.clone())
    const tint = new THREE.Color(look.backdrop)
    for (const { color } of unlit) color.multiply(tint)
    const before = unlit
    return () => {
      before.forEach(({ color }, index) => color.copy(byDay[index]))
      dressed = false
    }
  }

  function setDaylight(next: Daylight) {
    daylight = next
    relight()
  }

  function setSeason(next: Season) {
    season = next
    relight()
  }

  function setWeather(next: Weather) {
    weather = next
    relight()
  }

  function setPlace(next: Place) {
    place = next
    relight()
  }

  function relight() {
    const now = when()
    look = lookAt(now, place)
    heavens.set({ sun: look.sunFrom, moonFrom: look.moonFrom, night: look.night, moonGlow: look.moonGlow, hours: now.hours, weather })

    horizon.share.value = look.veil
    sun.color.set(look.sun)
    sun.intensity = look.strength
    sky.color.set(look.sky)
    sky.groundColor.set(look.ground)
    sky.intensity = look.fill
    scene.environmentIntensity = look.environment
    placeSun()
    onChange()
    for (const listener of timeListeners) listener(now)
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
    const sorted = sortUnlit(backdrops)
    const underSky = heavens.group.parent !== null
    const skies = underSky ? [...sorted.skies, heavens.sky] : sorted.skies
    const { veils, shades } = sorted
    const before = { environment: scene.environment, intensity: scene.environmentIntensity, fog: scene.fog }
    const from = camera.getWorldPosition(new THREE.Vector3())
    scene.fog = null

    heavens.sharpen()
    const view = skies.length ? photographSky(renderer, scene, underSky ? [...sorted.skies, ...heavens.group.children] : skies, from, SKY_VIEW_WIDTH) : null
    heavens.showSunDisc(false)
    const { environment, scale, falling } = lightFrom(
      skies.length ? photographSky(renderer, scene, skies, from, SKY_LIGHT_WIDTH) : plainSky(new THREE.Color(look.sky), new THREE.Color(look.ground)),
      look.traced.sky,
    )
    heavens.showSunDisc(true)
    const background = view ? backgroundFrom(view, scale) : null
    const veil = veils.length ? photographVeil(renderer, scene, camera, veils, width, height) : undefined

    const brighten = dimLamps(scene, look.traced.lamps, look.traced.glow)
    const undressAfter = dress()
    const floor = new THREE.MeshStandardMaterial({ color: paper, roughness: 1 })
    const disc = softSun(look.sun, look.traced.sun, look.from, centre)
    scene.add(disc)
    const seeThrough = look.from.y < LOW_SUN ? letLightThrough(backdrops) : () => {}
    const hidden = [sun, sky, heavens.group, ...skies, ...veils, ...shades]
    for (const object of hidden) object.visible = false
    scene.environment = environment
    scene.environmentIntensity = 1
    scene.background = background ?? studioBackground(paper, falling, look.sun, look.traced.sun, look.from)
    ground.material = floor

    return {
      look: { veil, veilLight: scale },
      restore() {
        undressAfter()
        brighten()
        seeThrough()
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
  darkScheme?.addEventListener('change', paint)

  return {
    scene,
    sun,
    hasBackdrop: () => backdrops.length > 0,
    fit,
    clearHaze,
    setBackdrop,
    setDaylight,
    setSeason,
    setWeather,
    setPlace,
    daylight: () => daylight,
    season: () => season,
    weather: () => weather,
    when,
    onTime(listener: (now: When) => void) {
      timeListeners.add(listener)
      return () => { timeListeners.delete(listener) }
    },
    forTracing,
    setSkySharpness: heavens.setSharpness,
    dispose: () => darkScheme?.removeEventListener('change', paint),
  }
}
