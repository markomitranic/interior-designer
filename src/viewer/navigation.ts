import * as THREE from 'three'
import { isTyping, pointerOf } from '../dom'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const HOMEPAGE = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(42), THREE.MathUtils.degToRad(22))
const FLIGHT_MS = 650
const NOTCH = 0.8
export const EYE = 1.75
const LOWEST = 0.15
const CLOSEST = 0.05
const SNAP = 0.2
const MOVE_SPEED = 2
const RISE_SPEED = 1.5
const TURN_SPEED = 1.5
const LOOK_SPEED = 0.6
const WALK_LOOK = 0.0022
const WALK_LOOK_MOST = 150
const GAZE = 0.2
const RELOCK_MS = 1600
const DRAG_START = 3
const PAN_REACH = 2
const MAP_REACH = 2.5
const LEVEL_VIEW = 0.25
const FARTHEST = 60
export const FIELD_OF_VIEW = 105
const WIDEST_VERTICAL = 100

type Pose = { target: THREE.Vector3, position: THREE.Vector3 }

type Flight = { step: (progress: number) => void, start: number, entering?: boolean }

type Drag = { mode: 'look' | 'pan' | 'turn', travel: number }

const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

function verticalFieldOfView(aspect: number, fieldOfView: number) {
  const across = THREE.MathUtils.degToRad(fieldOfView)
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

export function createNavigation(canvas: HTMLCanvasElement, claims: (event: PointerEvent) => boolean) {
  const perspective = new THREE.PerspectiveCamera(40, 1, 0.05, 2000)
  perspective.position.set(8, 7, 10)
  const target = new THREE.Vector3()

  const plan = new THREE.OrthographicCamera()
  const planTarget = new THREE.Vector3()
  let heading = 0

  const keys = new Set<string>()
  const listeners = new Set<() => void>()
  let flat = true
  let drag: Drag | null = null
  let flight: Flight | null = null
  let farthest = 600
  let ground = 0
  let walking = false
  let walkAsked: number | null = null
  let fieldOfView = FIELD_OF_VIEW
  let last = performance.now()

  const notify = () => listeners.forEach(listener => listener())
  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0
  const locked = () => document.pointerLockElement === canvas
  const isInside = () => !flat && perspective.position.distanceTo(target) < SNAP

  function stayAboveGround() {
    const lowest = ground + LOWEST
    if (target.y < lowest) shift(perspective, target, new THREE.Vector3(0, lowest - target.y, 0))

    const around = new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
    if (around.radius < SNAP) return
    around.phi = Math.min(around.phi, Math.acos(THREE.MathUtils.clamp((lowest - target.y) / around.radius, -1, 1)))
    perspective.position.copy(target).add(new THREE.Vector3().setFromSpherical(around))
  }

  function aim() {
    stayAboveGround()
    perspective.lookAt(target)
    plan.up.set(Math.sin(heading), 0, -Math.cos(heading))
    plan.lookAt(planTarget)
  }

  function shift(camera: THREE.Camera, pivot: THREE.Vector3, step: THREE.Vector3) {
    pivot.add(step)
    camera.position.add(step)
  }

  function look(x: number, y: number) {
    const angle = Math.PI * 2 * LOOK_SPEED / canvas.clientHeight
    turnView(x * angle, y * angle)
  }

  function turnView(x: number, y: number) {
    const around = new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
    around.theta -= x
    around.phi = THREE.MathUtils.clamp(around.phi - y, 0.01, Math.PI - 0.01)
    perspective.position.copy(target).add(new THREE.Vector3().setFromSpherical(around))
  }

  function pan(x: number, y: number) {
    if (flat) {
      const perPixel = (plan.right - plan.left) / plan.zoom / canvas.clientWidth
      const right = new THREE.Vector3().setFromMatrixColumn(plan.matrixWorld, 0)
      const up = new THREE.Vector3().setFromMatrixColumn(plan.matrixWorld, 1)
      shift(plan, planTarget, right.multiplyScalar(-x * perPixel).addScaledVector(up, y * perPixel))
      return
    }

    const reach = Math.max(perspective.position.distanceTo(target), PAN_REACH)
    const perPixel = 2 * reach * Math.tan(THREE.MathUtils.degToRad(perspective.fov) / 2) / canvas.clientHeight
    const right = new THREE.Vector3().setFromMatrixColumn(perspective.matrixWorld, 0).setY(0).normalize()
    const ahead = new THREE.Vector3().crossVectors(UP, right)
    shift(perspective, target, right.multiplyScalar(-x * perPixel).addScaledVector(ahead, y * perPixel))
  }

  function turnPlan(x: number) {
    heading += x * Math.PI * 2 * LOOK_SPEED / canvas.clientHeight
  }

  function grab(event: PointerEvent) {
    if (event.pointerType === 'touch' || walking || claims(event)) return

    const mode = event.button === 0 ? (flat ? 'pan' : 'look')
      : event.button === 2 ? (flat ? 'turn' : 'pan')
        : event.button === 1 ? 'pan'
          : null

    if (!mode) return
    flight = null
    drag = { mode, travel: 0 }
  }

  function lookAhead(event: PointerEvent) {
    if (flight) return

    const step = (moved: number) => THREE.MathUtils.clamp(moved, -WALK_LOOK_MOST, WALK_LOOK_MOST) * WALK_LOOK
    turnView(step(event.movementX), step(event.movementY))
    aim()
    notify()
  }

  function move(event: PointerEvent) {
    if (walking) return lookAhead(event)
    if (!drag) return

    drag.travel += Math.hypot(event.movementX, event.movementY)
    if (drag.travel < DRAG_START) return
    if (!locked()) canvas.requestPointerLock()?.catch(() => {})

    if (drag.mode === 'look') look(event.movementX, event.movementY)
    else if (drag.mode === 'pan') pan(event.movementX, event.movementY)
    else turnPlan(event.movementX)

    aim()
    notify()
  }

  function letGo() {
    drag = null
    if (locked() && walkAsked === null) document.exitPointerLock()
  }

  function requestLock() {
    if (walkAsked === null) return
    canvas.requestPointerLock()?.catch(() => {
      if (walkAsked !== null && performance.now() - walkAsked < RELOCK_MS) setTimeout(requestLock, 200)
      else walkAsked = null
    })
  }

  function walk() {
    if (flat || walking) return

    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    stepInside()
    walkAsked = performance.now()
    requestLock()
  }

  function stopWalking() {
    walkAsked = null
    if (locked()) document.exitPointerLock()
  }

  function lockChanged() {
    if (!locked()) walkAsked = null
    walking = locked() && walkAsked !== null
    notify()
  }

  const press = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'Space') event.preventDefault()
    keys.add(event.code)
  }

  const release = (event: KeyboardEvent) => keys.delete(event.code)
  const forget = () => keys.clear()
  const noMenu = (event: MouseEvent) => event.preventDefault()

  window.addEventListener('keydown', press)
  window.addEventListener('keyup', release)
  window.addEventListener('blur', forget)
  document.addEventListener('pointerlockchange', lockChanged)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', letGo)
  canvas.addEventListener('pointerdown', grab)
  canvas.addEventListener('contextmenu', noMenu)
  canvas.addEventListener('wheel', wheel, { passive: false })

  function fly(delta: number) {
    const forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
    const strafe = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
    const turn = held('KeyQ') - held('KeyE')
    const rise = flat ? 0 : held('Space') - held('ShiftLeft', 'ShiftRight')
    if (!forward && !strafe && !turn && !rise) return
    if (flight?.entering) return

    flight = null
    const camera = flat ? plan : perspective
    const pivot = flat ? planTarget : target

    const ahead = flat
      ? UP.clone().applyQuaternion(plan.quaternion)
      : target.clone().sub(perspective.position)
    ahead.setY(0).normalize()

    const right = new THREE.Vector3().crossVectors(ahead, UP).normalize()
    const speed = (flat ? Math.max(1.2, 0.8 / plan.zoom) : MOVE_SPEED) * delta

    shift(camera, pivot, ahead.multiplyScalar(forward * speed).addScaledVector(right, strafe * speed).setY(rise * RISE_SPEED * delta))

    if (turn && flat) heading -= turn * TURN_SPEED * delta
    if (turn && !flat) {
      const offset = camera.position.clone().sub(pivot).applyAxisAngle(UP, turn * TURN_SPEED * delta)
      camera.position.copy(pivot).add(offset)
    }

    aim()
    notify()
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()
    if (walking) return

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1
    const pinch = event.ctrlKey ? 8 : 1
    const scale = NOTCH ** -(event.deltaY * unit * pinch / 100)

    flight = null
    if (flat) zoomMap(underCursor(event), scale)
    else zoomCamera(scale)
    aim()
    notify()
  }

  function zoomCamera(scale: number) {
    const away = perspective.position.clone().sub(target).normalize()
    const reach = Math.max(perspective.position.distanceTo(target), SNAP) * scale
    const distance = reach < SNAP ? CLOSEST : Math.min(reach, farthest)
    perspective.position.copy(target).addScaledVector(away, distance)
  }

  function underCursor(event: WheelEvent) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, event.clientX, event.clientY), plan)
    return ray.ray.intersectPlane(new THREE.Plane(UP, -planTarget.y), new THREE.Vector3()) ?? planTarget.clone()
  }

  function zoomMap(centre: THREE.Vector3, scale: number) {
    const next = THREE.MathUtils.clamp(plan.zoom / scale, 0.002, 40)
    const applied = plan.zoom / next
    plan.zoom = next
    plan.updateProjectionMatrix()

    for (const point of [plan.position, planTarget]) {
      point.x = centre.x + (point.x - centre.x) * applied
      point.z = centre.z + (point.z - centre.z) * applied
    }
  }

  function glide(now: number) {
    if (!flight) return

    const progress = Math.min(1, (now - flight.start) / FLIGHT_MS)
    flight.step(ease(progress))
    if (progress === 1) flight = null
    aim()
    notify()
  }

  function tick(now: number) {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now

    glide(now)
    fly(delta)
  }

  function travel(to: Pose, animate = true) {
    if (animate) {
      const from = { target: target.clone(), position: perspective.position.clone() }
      const step = (progress: number) => {
        target.lerpVectors(from.target, to.target, progress)
        perspective.position.lerpVectors(from.position, to.position, progress)
      }
      flight = { step, start: performance.now() }
      return
    }

    flight = null
    target.copy(to.target)
    perspective.position.copy(to.position)
    aim()
    notify()
  }

  function stepInside() {
    if (flat || isInside()) return

    const from = new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
    const step = (progress: number) => {
      const radius = from.radius * (CLOSEST / from.radius) ** progress
      const phi = THREE.MathUtils.lerp(from.phi, Math.PI / 2 - GAZE, progress)
      perspective.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(radius, phi, from.theta))
    }
    flight = { step, start: performance.now(), entering: true }
  }

  function stepOutside(box: THREE.Box3) {
    if (isInside() || flight?.entering) frame(box)
  }

  function travelMap(box: THREE.Box3) {
    const size = box.getSize(new THREE.Vector3())
    const from = { target: planTarget.clone(), zoom: plan.zoom }
    const to = { target: box.getCenter(new THREE.Vector3()).setY(planTarget.y), zoom: 1 / Math.max(size.z / 2, size.x / 2 / perspective.aspect, MAP_REACH) }
    const above = plan.position.clone().sub(planTarget)
    const step = (progress: number) => {
      planTarget.lerpVectors(from.target, to.target, progress)
      plan.position.copy(planTarget).add(above)
      plan.zoom = from.zoom * (to.zoom / from.zoom) ** progress
      plan.updateProjectionMatrix()
    }
    flight = { step, start: performance.now() }
  }

  function viewing() {
    const away = perspective.position.clone().sub(target).normalize()
    if (away.y >= Math.sin(LEVEL_VIEW)) return away

    const heading = away.setY(0).lengthSq() > 1e-6 ? away.normalize() : OVERVIEW.clone().setY(0).normalize()
    return heading.multiplyScalar(Math.cos(LEVEL_VIEW * 2)).setY(Math.sin(LEVEL_VIEW * 2))
  }

  function frameFrom(box: THREE.Box3, pivot: THREE.Vector3, direction: THREE.Vector3, animate: boolean) {
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const around = new THREE.Sphere(pivot, sphere.radius + pivot.distanceTo(sphere.center))
    const distance = fitDistance(perspective, around)
    travel({ target: pivot, position: pivot.clone().addScaledVector(direction, distance) }, animate)
    return distance
  }

  function frame(box: THREE.Box3, animate = true) {
    if (flat) {
      flight = null
      planTarget.copy(fitPlan(plan, box, perspective.aspect))
      aim()
      notify()
      return
    }

    farthest = Math.max(FARTHEST, frameFrom(box, target.clone(), viewing(), animate) * 3)
  }

  function reset(box: THREE.Box3, floor: number, animate = true) {
    heading = 0
    ground = floor

    const centre = box.getCenter(new THREE.Vector3())
    const pivot = new THREE.Vector3(centre.x, floor + EYE, centre.z)
    farthest = Math.max(FARTHEST, frameFrom(box, pivot, HOMEPAGE, animate && !flat) * 3)
    if (flat) frame(box)
  }

  function toFloor(floor: number) {
    ground = floor
    setHeight(floor + EYE)
  }

  function focus(box: THREE.Box3) {
    if (flat) return travelMap(box)

    const centre = box.getCenter(new THREE.Vector3())
    frameFrom(box, new THREE.Vector3(centre.x, target.y, centre.z), viewing(), true)
  }

  function setFlat(on: boolean, box: THREE.Box3) {
    flat = on
    drag = null
    if (on) frame(box, false)
    notify()
  }

  function setHeight(height: number) {
    if (!flight?.entering) flight = null
    shift(perspective, target, new THREE.Vector3(0, height - target.y, 0))
    aim()
    notify()
  }

  function focusLens() {
    perspective.fov = verticalFieldOfView(perspective.aspect, fieldOfView)
    perspective.updateProjectionMatrix()
  }

  function setFieldOfView(next: number) {
    fieldOfView = next
    focusLens()
    notify()
  }

  function resize(aspect: number) {
    perspective.aspect = aspect
    focusLens()

    plan.left = -aspect
    plan.right = aspect
    plan.updateProjectionMatrix()
  }

  function dispose() {
    window.removeEventListener('keydown', press)
    window.removeEventListener('keyup', release)
    window.removeEventListener('blur', forget)
    document.removeEventListener('pointerlockchange', lockChanged)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', letGo)
    canvas.removeEventListener('pointerdown', grab)
    canvas.removeEventListener('contextmenu', noMenu)
    canvas.removeEventListener('wheel', wheel)
    if (locked()) document.exitPointerLock()
  }

  aim()

  return {
    camera: () => flat ? plan : perspective,
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    tick,
    frame,
    reset,
    toFloor,
    focus,
    setFlat,
    height: () => target.y,
    isInside,
    stepInside,
    stepOutside,
    walk,
    stopWalking,
    isWalking: () => walking,
    setHeight,
    setFieldOfView,
    resize,
    dispose,
  }
}
