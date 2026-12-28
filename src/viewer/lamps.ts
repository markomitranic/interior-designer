import * as THREE from 'three'

type Lamp = THREE.PointLight | THREE.SpotLight

type Sighting = { lamp: Lamp, seen: boolean, away: number }

const SLOTS = { points: 8, spots: 8 }

const FADE_MS = 300
const LONGEST_STEP_MS = 50
const HELD_IS_NEARER = 0.8
const UNSEEN_BY_CAMERAS = 28

THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .replaceAll('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight')

const isPoint = (node: THREE.Object3D): node is THREE.PointLight => (node as THREE.PointLight).isPointLight === true
const isSpot = (node: THREE.Object3D): node is THREE.SpotLight => (node as THREE.SpotLight).isSpotLight === true

const isPlain = (lamp: Lamp) => !lamp.castShadow && !(isSpot(lamp) && lamp.map)

function sight(lamps: Lamp[], camera: THREE.Camera) {
  const inView = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)

  return lamps.map((lamp): Sighting => {
    lamp.updateWorldMatrix(true, false)
    const at = new THREE.Vector3().setFromMatrixPosition(lamp.matrixWorld)
    return { lamp, seen: lamp.distance === 0 || inView.intersectsSphere(new THREE.Sphere(at, lamp.distance)), away: at.distanceTo(eye) }
  })
}

const nearestFirst = (sightings: Sighting[]) => sightings.toSorted((one, other) => Number(other.seen) - Number(one.seen) || one.away - other.away)

function fill(slot: Lamp, lamp: Lamp | undefined, level: number) {
  slot.intensity = lamp ? lamp.intensity * level : 0
  if (!lamp) return

  slot.color.copy(lamp.color)
  slot.distance = lamp.distance
  slot.decay = lamp.decay
  slot.position.setFromMatrixPosition(lamp.matrixWorld)
  if (!isSpot(slot) || !isSpot(lamp)) return

  slot.angle = lamp.angle
  slot.penumbra = lamp.penumbra
  lamp.target.updateWorldMatrix(true, false)
  slot.target.position.setFromMatrixPosition(lamp.target.matrixWorld)
}

function createSlots(slots: Lamp[]) {
  const shining = new Map<Lamp, number>()
  let seenBefore = new Set<Lamp>()

  const show = (lamps: [Lamp, number][]) => slots.forEach((slot, index) => fill(slot, lamps[index]?.[0], lamps[index]?.[1] ?? 0))

  function follow(lamps: Lamp[], camera: THREE.Camera, step: number) {
    const sightings = sight(lamps, camera)
    const seen = new Set(sightings.filter(({ seen }) => seen).map(({ lamp }) => lamp))
    const held = sightings.map(sighting => shining.has(sighting.lamp) ? { ...sighting, away: sighting.away * HELD_IS_NEARER } : sighting)
    const wanted = new Set(nearestFirst(held).slice(0, slots.length).map(({ lamp }) => lamp))

    for (const [lamp, level] of shining) {
      const next = wanted.has(lamp) ? Math.min(1, level + step) : seen.has(lamp) ? level - step : 0
      if (next > 0) shining.set(lamp, next)
      else shining.delete(lamp)
    }
    for (const lamp of wanted) {
      if (!shining.has(lamp) && shining.size < slots.length) shining.set(lamp, seenBefore.has(lamp) ? step : 1)
    }

    seenBefore = seen
    show([...shining])
    return [...shining].some(([lamp, level]) => level < 1 || !wanted.has(lamp))
  }

  function settle(lamps: Lamp[], camera: THREE.Camera) {
    show(nearestFirst(sight(lamps, camera)).slice(0, slots.length).map(({ lamp }) => [lamp, 1]))
  }

  return { follow, settle }
}

export function createLamps(scene: THREE.Scene) {
  const group = new THREE.Group()
  const pointLights = Array.from({ length: SLOTS.points }, () => new THREE.PointLight('#000000', 0, 0.01))
  const spotLights = Array.from({ length: SLOTS.spots }, () => new THREE.SpotLight('#000000', 0, 0.01))
  group.add(...pointLights, ...spotLights, ...spotLights.map(({ target }) => target))
  scene.add(group)

  const pointSlots = createSlots(pointLights)
  const spotSlots = createSlots(spotLights)
  let last = 0

  function burning() {
    const lamps = { points: [] as Lamp[], spots: [] as Lamp[] }
    group.visible = false
    scene.traverseVisible(node => {
      if (!(isPoint(node) || isSpot(node)) || !isPlain(node)) return
      node.layers.set(UNSEEN_BY_CAMERAS)
      lamps[isPoint(node) ? 'points' : 'spots'].push(node)
    })
    group.visible = true
    return lamps
  }

  function follow(camera: THREE.Camera, now: number) {
    const step = Math.min(now - last, LONGEST_STEP_MS) / FADE_MS
    last = now
    const lamps = burning()
    const pointsFade = pointSlots.follow(lamps.points, camera, step)
    const spotsFade = spotSlots.follow(lamps.spots, camera, step)
    return pointsFade || spotsFade
  }

  function settle(camera: THREE.Camera) {
    const lamps = burning()
    pointSlots.settle(lamps.points, camera)
    spotSlots.settle(lamps.spots, camera)
  }

  return { group, follow, settle }
}
