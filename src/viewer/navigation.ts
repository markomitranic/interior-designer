import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const FLIGHT_MS = 650
const NOTCH = Math.log(1 / 0.8)
const ZOOM_EASE = 18
const NEAREST = 0.3

type Zoom = { centre: THREE.Vector3, remaining: number }

export type Probe = (clientX: number, clientY: number) => THREE.Vector3 | null

type Flight = {
  from: { target: THREE.Vector3, position: THREE.Vector3 }
  to: { target: THREE.Vector3, position: THREE.Vector3 }
  start: number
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

export function createNavigation(canvas: HTMLCanvasElement, probe: Probe) {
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
  let last = performance.now()

  const notify = () => listeners.forEach(listener => listener())

  orbit.addEventListener('change', notify)
  map.addEventListener('change', notify)
  orbit.addEventListener('start', () => { flight = null })

  const press = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
    keys.add(event.code)
  }

  const release = (event: KeyboardEvent) => keys.delete(event.code)
  const forget = () => keys.clear()

  window.addEventListener('keydown', press)
  window.addEventListener('keyup', release)
  window.addEventListener('blur', forget)
  canvas.addEventListener('wheel', wheel, { passive: false })

  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0

  function walk(delta: number) {
    const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
    const strafe = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
    const turn = held('KeyQ') - held('KeyE')
    if (!forward && !turn && !strafe) return

    flight = null
    const controls = planView ? map : orbit
    const camera = planView ? plan : perspective

    const ahead = planView
      ? UP.clone().applyQuaternion(plan.quaternion)
      : controls.target.clone().sub(perspective.position)
    ahead.setY(0).normalize()

    const right = new THREE.Vector3().crossVectors(ahead, UP).normalize()
    const reach = planView ? 1 / plan.zoom : perspective.position.distanceTo(orbit.target)
    const speed = Math.max(1.2, reach * 0.8) * (held('ShiftLeft', 'ShiftRight') ? 2.5 : 1) * delta

    const step = ahead.multiplyScalar(forward * speed).addScaledVector(right, strafe * speed)
    controls.target.add(step)
    camera.position.add(step)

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

    flight = null
    zoom = { centre: zoomCentre(event.clientX, event.clientY), remaining: (zoom?.remaining ?? 0) + notches * NOTCH }
  }

  function zoomCentre(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointer, planView ? plan : perspective)

    const level = new THREE.Plane(UP, planView ? -map.target.y : 0)
    const onFloor = ray.ray.intersectPlane(level, new THREE.Vector3())
    if (planView) return onFloor ?? map.target.clone()

    const reach = perspective.position.distanceTo(orbit.target)
    const fallback = ray.ray.at(reach, new THREE.Vector3())
    const floorNearby = onFloor && onFloor.distanceTo(perspective.position) < reach * 4 ? onFloor : null

    return probe(clientX, clientY) ?? floorNearby ?? fallback
  }

  function scaleAbout(centre: THREE.Vector3, scale: number) {
    if (planView) {
      const next = THREE.MathUtils.clamp(plan.zoom / scale, 0.002, 40)
      const applied = plan.zoom / next
      plan.zoom = next
      plan.updateProjectionMatrix()

      for (const point of [plan.position, map.target]) {
        point.x = centre.x + (point.x - centre.x) * applied
        point.z = centre.z + (point.z - centre.z) * applied
      }
      return
    }

    const toCentre = perspective.position.distanceTo(centre)
    const toTarget = perspective.position.distanceTo(orbit.target)
    const smallest = Math.max(NEAREST / toCentre, orbit.minDistance / toTarget)
    const applied = Math.min(Math.max(scale, Math.min(1, smallest)), orbit.maxDistance / toTarget)

    perspective.position.sub(centre).multiplyScalar(applied).add(centre)
    orbit.target.sub(centre).multiplyScalar(applied).add(centre)
  }

  function dolly(delta: number) {
    if (!zoom) return

    const portion = Math.abs(zoom.remaining) < 0.002 ? zoom.remaining : zoom.remaining * (1 - Math.exp(-ZOOM_EASE * delta))
    zoom.remaining -= portion
    scaleAbout(zoom.centre, Math.exp(portion))
    if (!zoom.remaining) zoom = null
    notify()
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
    dolly(delta)
    ;(planView ? map : orbit).update()
  }

  function fly(to: { target: THREE.Vector3, position: THREE.Vector3 }, animate = true) {
    if (!animate) {
      flight = null
      orbit.target.copy(to.target)
      perspective.position.copy(to.position)
      orbit.update()
      notify()
      return
    }

    flight = {
      from: { target: orbit.target.clone(), position: perspective.position.clone() },
      to,
      start: performance.now(),
    }
  }

  function frame(box: THREE.Box3, animate = true) {
    if (planView) {
      map.target.copy(fitPlan(plan, box, perspective.aspect))
      map.update()
      notify()
      return
    }

    const direction = perspective.position.clone().sub(orbit.target).normalize()
    fly(fitPerspective(perspective, box, animate ? direction : OVERVIEW), animate)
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
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    tick,
    fly,
    frame,
    setPlan,
    resize,
    dispose,
  }
}
