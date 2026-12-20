import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const FLIGHT_MS = 650
const LANDING_MS = 380
const NOTCH = Math.log(1 / 0.8)
const ZOOM_EASE = 18
const EYE = 1.7
const HEAD = 0.6
const LOOK = 0.05
const STEP = 0.25
const STOREY = 1.3
const LOWEST_EYE = 0.25
const LOWEST_GAZE = 0.35
const HIGHEST_GAZE = 0.2

type Zoom = { remaining: number, centre: THREE.Vector3 | null }

export type HeightsBelow = (point: THREE.Vector3) => number[]

type Flight = {
  from: { target: THREE.Vector3, position: THREE.Vector3 }
  to: { target: THREE.Vector3, position: THREE.Vector3 }
  start: number
  duration: number
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

export function fitPerspective(camera: THREE.PerspectiveCamera, box: THREE.Box3, direction = OVERVIEW) {
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  const vertical = THREE.MathUtils.degToRad(camera.fov)
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect)
  const distance = Math.max(sphere.radius, 0.4) / Math.sin(Math.min(vertical, horizontal) / 2)

  return {
    target: sphere.center.clone(),
    position: sphere.center.clone().addScaledVector(direction, distance * 0.82),
  }
}

export function fitPlan(camera: THREE.OrthographicCamera, box: THREE.Box3, aspect: number) {
  const size = box.getSize(new THREE.Vector3())
  const centre = box.getCenter(new THREE.Vector3())

  Object.assign(camera, { left: -aspect, right: aspect, top: 1, bottom: -1, near: 0.05, far: size.y + 20 })
  camera.zoom = 1 / (Math.max(size.z / 2, size.x / 2 / aspect, 0.5) * 1.22)
  camera.position.set(centre.x, box.max.y + 5, centre.z + 0.0001)
  camera.up.copy(UP)
  camera.lookAt(centre)
  camera.updateProjectionMatrix()

  return centre
}

export function overviewCamera(box: THREE.Box3, aspect: number) {
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.05, 2000)
  const { target, position } = fitPerspective(camera, box)
  camera.position.copy(position)
  camera.lookAt(target)
  return camera
}

export function planCamera(box: THREE.Box3, aspect: number) {
  const camera = new THREE.OrthographicCamera()
  fitPlan(camera, box, aspect)
  return camera
}

export function createNavigation(canvas: HTMLCanvasElement, heightsBelow: HeightsBelow) {
  const perspective = new THREE.PerspectiveCamera(40, 1, 0.05, 2000)
  perspective.position.set(8, 7, 10)

  const plan = new THREE.OrthographicCamera()

  const orbit = new OrbitControls(perspective, canvas)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.09
  orbit.enableZoom = false
  orbit.screenSpacePanning = false
  orbit.maxPolarAngle = Math.PI / 2 - 0.02
  orbit.minDistance = 0.25
  orbit.maxDistance = 600

  const map = new OrbitControls(plan, canvas)
  map.enabled = false
  map.enableDamping = true
  map.dampingFactor = 0.12
  map.enableZoom = false
  map.screenSpacePanning = true
  map.minPolarAngle = 0
  map.maxPolarAngle = 0
  map.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
  map.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }

  const keys = new Set<string>()
  const listeners = new Set<() => void>()
  let planView = false
  let flight: Flight | null = null
  let zoom: Zoom | null = null
  let walking = false
  let ground = 0
  let farthest = 600
  let rise = 0
  const walkListeners = new Set<(walking: boolean) => void>()
  let last = performance.now()

  const notify = () => listeners.forEach(listener => listener())

  orbit.addEventListener('change', notify)
  map.addEventListener('change', notify)
  orbit.addEventListener('start', () => { flight = null })

  const press = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'Space') event.preventDefault()
    keys.add(event.code)
  }

  const release = (event: KeyboardEvent) => keys.delete(event.code)
  const forget = () => keys.clear()

  window.addEventListener('keydown', press)
  window.addEventListener('keyup', release)
  window.addEventListener('blur', forget)
  canvas.addEventListener('wheel', wheel, { passive: false })

  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0

  function setWalking(next: boolean) {
    if (walking === next) return
    walking = next

    orbit.minDistance = next ? 0.01 : 0.25
    orbit.minPolarAngle = next ? 0.15 : 0
    orbit.maxPolarAngle = next ? Math.PI - 0.15 : Math.PI / 2 - 0.02
    orbit.rotateSpeed = next ? 0.35 : 1

    walkListeners.forEach(listener => listener(next))
  }

  function findGround(point: THREE.Vector3) {
    const heights = heightsBelow(point)
    ground = heights.length ? Math.min(...heights.filter(y => y >= heights[0] - STOREY)) : 0
  }

  function stepGround(point: THREE.Vector3) {
    const near = heightsBelow(point).filter(y => Math.abs(y - ground) <= STEP)
    if (near.length) ground = Math.max(...near)
  }

  function followGround(delta: number) {
    stepGround(perspective.position)

    const lift = (ground + EYE + rise - perspective.position.y) * Math.min(1, delta * 14)
    perspective.position.y += lift
    orbit.target.y += lift
  }

  function lookThroughEyes() {
    zoom = null

    const ahead = orbit.target.clone().sub(perspective.position).normalize()
    const gaze = THREE.MathUtils.clamp(Math.asin(ahead.y), -LOWEST_GAZE, HIGHEST_GAZE)
    const heading = ahead.setY(0).lengthSq() > 1e-6 ? ahead.normalize() : new THREE.Vector3(0, 0, -1)
    const look = heading.multiplyScalar(Math.cos(gaze)).setY(Math.sin(gaze))
    const eye = new THREE.Vector3(orbit.target.x, ground + EYE + rise, orbit.target.z)

    setWalking(true)
    glideTo({ target: eye.clone().addScaledVector(look, LOOK), position: eye }, LANDING_MS)
  }

  function stepBack() {
    const ahead = orbit.target.clone().sub(perspective.position).normalize()
    const eye = perspective.position.clone()

    setWalking(false)
    orbit.target.copy(eye)
    perspective.position.copy(eye).addScaledVector(ahead, -HEAD)
  }

  function zoomIn(scale: number) {
    findGround(orbit.target)

    const distance = perspective.position.distanceTo(orbit.target)
    if (distance * scale <= HEAD) return lookThroughEyes()

    const away = perspective.position.clone().sub(orbit.target).normalize()
    const settle = (ground + EYE + rise - orbit.target.y) * (1 - scale)

    orbit.target.y += settle
    perspective.position.copy(orbit.target).addScaledVector(away, distance * scale)
  }

  function zoomOut(scale: number) {
    const distance = perspective.position.distanceTo(orbit.target)
    const away = perspective.position.clone().sub(orbit.target).normalize()
    perspective.position.copy(orbit.target).addScaledVector(away, Math.min(distance * scale, farthest))
  }

  function zoomMap(centre: THREE.Vector3, scale: number) {
    const next = THREE.MathUtils.clamp(plan.zoom / scale, 0.002, 40)
    const applied = plan.zoom / next
    plan.zoom = next
    plan.updateProjectionMatrix()

    for (const point of [plan.position, map.target]) {
      point.x = centre.x + (point.x - centre.x) * applied
      point.z = centre.z + (point.z - centre.z) * applied
    }
  }

  function walk(delta: number) {
    const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
    const strafe = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
    const turn = held('KeyQ') - held('KeyE')
    const climb = planView ? 0 : held('Space') - held('ShiftLeft', 'ShiftRight')
    if (!forward && !turn && !strafe && !climb) return

    flight = null
    const controls = planView ? map : orbit
    const camera = planView ? plan : perspective

    const ahead = planView
      ? UP.clone().applyQuaternion(plan.quaternion)
      : controls.target.clone().sub(perspective.position)
    ahead.setY(0).normalize()

    const right = new THREE.Vector3().crossVectors(ahead, UP).normalize()
    const reach = planView ? 1 / plan.zoom : perspective.position.distanceTo(orbit.target)
    const speed = Math.max(1.2, reach * 0.8) * delta

    const step = ahead.multiplyScalar(forward * speed).addScaledVector(right, strafe * speed)
    if (climb) {
      const next = Math.max(LOWEST_EYE - EYE, rise + climb * speed)
      step.y = next - rise
      rise = next
    }

    controls.target.add(step)
    camera.position.add(step)
    if (walking) followGround(delta)

    if (turn) {
      const offset = camera.position.clone().sub(controls.target).applyAxisAngle(UP, turn * 1.5 * delta)
      camera.position.copy(controls.target).add(offset)
    }

    notify()
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1
    const pinch = event.ctrlKey ? 8 : 1
    const notches = event.deltaY * unit * pinch / 100
    if (walking && notches <= 0) return

    flight = null
    zoom = { remaining: (zoom?.remaining ?? 0) + notches * NOTCH, centre: planView ? underCursor(event) : null }
  }

  function underCursor(event: WheelEvent) {
    const rect = canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointer, plan)
    return ray.ray.intersectPlane(new THREE.Plane(UP, -map.target.y), new THREE.Vector3()) ?? map.target.clone()
  }

  function dolly(delta: number) {
    if (!zoom) return

    const portion = Math.abs(zoom.remaining) < 0.002 ? zoom.remaining : zoom.remaining * (1 - Math.exp(-ZOOM_EASE * delta))
    const scale = Math.exp(portion)
    const { centre } = zoom
    zoom.remaining -= portion
    if (!zoom.remaining) zoom = null

    if (planView && centre) {
      zoomMap(centre, scale)
    } else if (walking) {
      stepBack()
      zoomOut(scale)
    } else if (scale < 1) {
      zoomIn(scale)
    } else {
      zoomOut(scale)
    }

    notify()
  }

  function glide(now: number) {
    if (!flight) return

    const progress = Math.min(1, (now - flight.start) / flight.duration)
    const eased = ease(progress)
    orbit.target.lerpVectors(flight.from.target, flight.to.target, eased)
    perspective.position.lerpVectors(flight.from.position, flight.to.position, eased)
    if (progress === 1) flight = null
    notify()
  }

  function tick(now: number) {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now

    glide(now)
    walk(delta)
    dolly(delta)
    ;(planView ? map : orbit).update()
  }

  function glideTo(to: { target: THREE.Vector3, position: THREE.Vector3 }, duration = FLIGHT_MS) {
    flight = {
      from: { target: orbit.target.clone(), position: perspective.position.clone() },
      to,
      start: performance.now(),
      duration,
    }
  }

  function fly(to: { target: THREE.Vector3, position: THREE.Vector3 }, animate = true) {
    setWalking(false)

    if (!animate) {
      flight = null
      orbit.target.copy(to.target)
      perspective.position.copy(to.position)
      orbit.update()
      notify()
      return
    }

    glideTo(to)
  }

  function frame(box: THREE.Box3, animate = true) {
    if (planView) {
      map.target.copy(fitPlan(plan, box, perspective.aspect))
      map.update()
      notify()
      return
    }

    const direction = walking ? OVERVIEW : perspective.position.clone().sub(orbit.target).normalize()
    const fitted = fitPerspective(perspective, box, animate ? direction : OVERVIEW)
    farthest = Math.max(30, fitted.position.distanceTo(fitted.target) * 3)
    fly(fitted, animate)
  }

  function reset(box: THREE.Box3) {
    rise = 0
    setWalking(false)
    if (planView) return frame(box)

    const fitted = fitPerspective(perspective, box, OVERVIEW)
    farthest = Math.max(30, fitted.position.distanceTo(fitted.target) * 3)
    fly(fitted)
  }

  function setPlan(on: boolean, box: THREE.Box3) {
    if (on) setWalking(false)
    planView = on
    orbit.enabled = !on
    map.enabled = on
    if (on) frame(box, false)
    notify()
  }

  function resize(aspect: number) {
    perspective.aspect = aspect
    perspective.updateProjectionMatrix()

    plan.left = -aspect
    plan.right = aspect
    plan.updateProjectionMatrix()
  }

  function dispose() {
    window.removeEventListener('keydown', press)
    window.removeEventListener('keyup', release)
    window.removeEventListener('blur', forget)
    canvas.removeEventListener('wheel', wheel)
    orbit.dispose()
    map.dispose()
  }

  return {
    camera: () => planView ? plan : perspective,
    isPlan: () => planView,
    isWalking: () => walking,
    onWalkChange(listener: (walking: boolean) => void) {
      walkListeners.add(listener)
      return () => { walkListeners.delete(listener) }
    },
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    tick,
    fly,
    frame,
    reset,
    setPlan,
    resize,
    dispose,
  }
}
