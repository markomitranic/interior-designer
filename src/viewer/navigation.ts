import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { isTyping, pointerOf } from '../dom'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const FLIGHT_MS = 650
const NOTCH = 0.8
const EYE = 1.7
const CLOSEST = 0.05
const SNAP = 0.2
const STEP = 0.25
const LOWEST_EYE = 0.25
const WALK_SPEED = 2
const CLIMB_SPEED = 1.5
const TURN_SPEED = 1.5
const LEVEL_VIEW = 0.25
const FIELD_OF_VIEW = 105
const WIDEST_VERTICAL = 100

export type HeightsBelow = (point: THREE.Vector3) => number[]

type Pose = { target: THREE.Vector3, position: THREE.Vector3 }

type Flight = { from: Pose, to: Pose, start: number }

const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

function verticalFieldOfView(aspect: number) {
  const across = THREE.MathUtils.degToRad(FIELD_OF_VIEW)
  const vertical = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(across / 2) / aspect))
  return Math.min(vertical, WIDEST_VERTICAL)
}

function fitDistance(camera: THREE.PerspectiveCamera, sphere: THREE.Sphere) {
  const vertical = THREE.MathUtils.degToRad(camera.fov)
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect)
  return Math.max(sphere.radius, 0.4) / Math.sin(Math.min(vertical, horizontal) / 2) * 0.82
}

function fitPerspective(camera: THREE.PerspectiveCamera, box: THREE.Box3, direction = OVERVIEW) {
  const sphere = box.getBoundingSphere(new THREE.Sphere())

  return {
    target: sphere.center.clone(),
    position: sphere.center.clone().addScaledVector(direction, fitDistance(camera, sphere)),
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
  orbit.rotateSpeed = 0.6
  orbit.minDistance = CLOSEST
  orbit.maxDistance = 5000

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
  let dragging = false
  let flight: Flight | null = null
  let ground = 0
  let rise = 0
  let farthest = 600
  let last = performance.now()

  const notify = () => listeners.forEach(listener => listener())
  const head = () => ground + EYE + rise
  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0

  for (const controls of [orbit, map]) {
    controls.addEventListener('change', () => {
      if (dragging) canvas.style.cursor = 'none'
      notify()
    })
    controls.addEventListener('start', () => {
      flight = null
      dragging = true
    })
    controls.addEventListener('end', () => {
      dragging = false
      canvas.style.cursor = ''
    })
  }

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

  function followGround() {
    const eyes = new THREE.Vector3(orbit.target.x, head(), orbit.target.z)
    const near = heightsBelow(eyes).filter(y => y <= ground + STEP)
    if (near.length) ground = Math.max(...near)

    const lift = head() - orbit.target.y
    if (Math.abs(lift) < 1e-4) return
    orbit.target.y += lift
    perspective.position.y += lift
  }

  function limitPitch() {
    const distance = perspective.position.distanceTo(orbit.target)
    const room = EYE + rise - 0.1
    orbit.maxPolarAngle = Math.min(Math.PI - 0.1, Math.acos(THREE.MathUtils.clamp(-room / distance, -1, 1)))
  }

  function walk(delta: number) {
    const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
    const strafe = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
    const turn = held('KeyQ') - held('KeyE')
    const climb = planView || dragging ? 0 : held('Space') - held('ShiftLeft', 'ShiftRight')
    if (!forward && !strafe && !turn && !climb) return

    flight = null
    const controls = planView ? map : orbit
    const camera = planView ? plan : perspective

    const ahead = planView
      ? UP.clone().applyQuaternion(plan.quaternion)
      : controls.target.clone().sub(perspective.position)
    ahead.setY(0).normalize()

    const right = new THREE.Vector3().crossVectors(ahead, UP).normalize()
    const speed = (planView ? Math.max(1.2, 0.8 / plan.zoom) : WALK_SPEED) * delta

    const step = ahead.multiplyScalar(forward * speed).addScaledVector(right, strafe * speed)
    controls.target.add(step)
    camera.position.add(step)

    if (climb) rise = Math.max(LOWEST_EYE - EYE, rise + climb * CLIMB_SPEED * delta)

    if (turn) {
      const offset = camera.position.clone().sub(controls.target).applyAxisAngle(UP, turn * TURN_SPEED * delta)
      camera.position.copy(controls.target).add(offset)
    }

    notify()
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1
    const pinch = event.ctrlKey ? 8 : 1
    const scale = NOTCH ** -(event.deltaY * unit * pinch / 100)

    flight = null
    if (planView) zoomMap(underCursor(event), scale)
    else zoomCamera(scale)
    notify()
  }

  function zoomCamera(scale: number) {
    const away = perspective.position.clone().sub(orbit.target).normalize()
    const reach = Math.max(perspective.position.distanceTo(orbit.target), SNAP) * scale
    const distance = reach < SNAP ? CLOSEST : Math.min(reach, farthest)
    perspective.position.copy(orbit.target).addScaledVector(away, distance)
  }

  function underCursor(event: WheelEvent) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, event.clientX, event.clientY), plan)
    return ray.ray.intersectPlane(new THREE.Plane(UP, -map.target.y), new THREE.Vector3()) ?? map.target.clone()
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

    plan.updateMatrixWorld()
  }

  function glide(now: number) {
    if (!flight) return

    const progress = Math.min(1, (now - flight.start) / FLIGHT_MS)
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

    if (!planView && !flight) {
      followGround()
      limitPitch()
    }

    ;(planView ? map : orbit).update()
  }

  function fly(to: Pose, animate = true) {
    if (animate) {
      flight = { from: { target: orbit.target.clone(), position: perspective.position.clone() }, to, start: performance.now() }
      return
    }

    flight = null
    orbit.target.copy(to.target)
    perspective.position.copy(to.position)
    orbit.update()
    notify()
  }

  function viewing() {
    const away = perspective.position.clone().sub(orbit.target).normalize()
    if (away.y >= Math.sin(LEVEL_VIEW)) return away

    const heading = away.setY(0).lengthSq() > 1e-6 ? away.normalize() : OVERVIEW.clone().setY(0).normalize()
    return heading.multiplyScalar(Math.cos(LEVEL_VIEW * 2)).setY(Math.sin(LEVEL_VIEW * 2))
  }

  function frameFrom(box: THREE.Box3, pivot: THREE.Vector3, direction: THREE.Vector3, animate: boolean) {
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const around = new THREE.Sphere(pivot, sphere.radius + pivot.distanceTo(sphere.center))
    const distance = fitDistance(perspective, around)
    fly({ target: pivot, position: pivot.clone().addScaledVector(direction, distance) }, animate)
    return distance
  }

  function frame(box: THREE.Box3, animate = true) {
    if (planView) {
      map.target.copy(fitPlan(plan, box, perspective.aspect))
      map.update()
      notify()
      return
    }

    farthest = Math.max(30, frameFrom(box, orbit.target.clone(), viewing(), animate) * 3)
  }

  function reset(box: THREE.Box3, animate = true) {
    rise = 0
    if (planView) return frame(box, animate)

    const centre = box.getCenter(new THREE.Vector3())
    ground = box.min.y

    const pivot = new THREE.Vector3(centre.x, head(), centre.z)
    farthest = Math.max(30, frameFrom(box, pivot, OVERVIEW, animate) * 3)
  }

  function stand(floor: number) {
    flight = null
    ground = floor
    rise = 0
  }

  function focus(box: THREE.Box3) {
    if (planView) return

    const centre = box.getCenter(new THREE.Vector3())
    frameFrom(box, new THREE.Vector3(centre.x, head(), centre.z), viewing(), true)
  }

  function setPlan(on: boolean, box: THREE.Box3) {
    planView = on
    orbit.enabled = !on
    map.enabled = on
    if (on) frame(box, false)
    notify()
  }

  function resize(aspect: number) {
    perspective.aspect = aspect
    perspective.fov = verticalFieldOfView(aspect)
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
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    tick,
    frame,
    reset,
    stand,
    focus,
    setPlan,
    resize,
    dispose,
  }
}
