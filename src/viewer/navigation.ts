import * as THREE from 'three'
import { isTyping, pointerOf } from '../dom'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const TILTED = THREE.MathUtils.degToRad(42)
const FLIGHT_MS = 650
export const TALL = 1.75
export const EYES = 0.93
const EYE = TALL * EYES
const LOWEST = 0.15 * EYES
const CLOSEST = 0.05
const RISE_SHARE = 0.75
const TURN_SPEED = 1.5
const LOOK_SPEED = 0.6
const WALK_LOOK = 0.0022
const WALK_LOOK_MOST = 150
const GAZE = 0.2
const RELOCK_MS = 1600
const DRAG_START = 3
const LIFT = 6
const SIDEWAYS_MOST = 12
const NOTCH = 0.8
const FARTHEST_OUT = 0.01
const CLOSEST_IN = 2
const PAN_REACH = 2
const MAP_REACH = 2.5
const STEP_BACK = 1.8
const OFF_THE_WALLS = 1.5
const LOOKING_DOWN = THREE.MathUtils.degToRad(62)
export const FIELD_OF_VIEW = 105
const WIDEST_VERTICAL = 100
const NARROWEST = Math.tan(THREE.MathUtils.degToRad(1))
const TOP = 0.01

type Around = { target: THREE.Vector3, radius: number, phi: number, theta: number }

type Flight = { step: (progress: number) => void, start: number, toPlan: boolean, binding: boolean }

type Drag = { mode: 'look' | 'pan', travel: number, up: number, sideways: number }

type Stand = { position: THREE.Vector3, phi: number, theta: number }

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

function liftOver(camera: THREE.OrthographicCamera, box: THREE.Box3) {
  camera.position.y = box.max.y + 5
  camera.far = box.max.y - box.min.y + 20
  camera.updateProjectionMatrix()
}

export function fitPlan(camera: THREE.OrthographicCamera, box: THREE.Box3, aspect: number) {
  const size = box.getSize(new THREE.Vector3())
  const centre = box.getCenter(new THREE.Vector3())

  Object.assign(camera, { left: -aspect, right: aspect, top: 1, bottom: -1, near: 0.05 })
  camera.zoom = 1 / (Math.max(size.z / 2, size.x / 2 / aspect, 0.5) * 1.22)
  camera.position.set(centre.x, 0, centre.z + 0.0001)
  liftOver(camera, box)
  camera.up.copy(UP)
  camera.lookAt(centre)

  return centre
}

export function overviewCamera(box: THREE.Box3, aspect: number) {
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.05, 2000)
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  camera.position.copy(sphere.center).addScaledVector(OVERVIEW, fitDistance(camera, sphere))
  camera.lookAt(sphere.center)
  return camera
}

export function planCamera(box: THREE.Box3, aspect: number) {
  const camera = new THREE.OrthographicCamera()
  fitPlan(camera, box, aspect)
  return camera
}

export function createNavigation(canvas: HTMLCanvasElement, claims: (event: PointerEvent) => boolean, changeFloor: (floor: number) => void, standable: () => THREE.Box3) {
  const perspective = new THREE.PerspectiveCamera(40, 1, 0.05, 2000)
  perspective.position.set(8, 7, 10)
  const target = new THREE.Vector3()
  const lens = new THREE.PerspectiveCamera()
  let open = 1
  let pulledBack = 0

  const plan = new THREE.OrthographicCamera()
  const planTarget = new THREE.Vector3()
  let heading = 0

  const keys = new Set<string>()
  const listeners = new Set<() => void>()
  let flat = true
  let panning = false
  let stay: Stand | null = null
  let untouched = true
  let hovering = false
  let drag: Drag | null = null
  let flight: Flight | null = null
  let ground = 0
  let floors = [0]
  let ceiling = Infinity
  let walking = false
  let walkAsked: number | null = null
  let paused = false
  let fieldOfView = FIELD_OF_VIEW
  let last = performance.now()

  const notify = () => listeners.forEach(listener => listener())
  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0
  const locked = () => document.pointerLockElement === canvas
  const isIndoors = () => !flight && perspective.position.y < ceiling
  const above = () => Math.max(PAN_REACH, target.y - ground)
  const around = () => new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
  const isInside = () => !flat && isIndoors()

  const floorUnder = () => floors.findLast(floor => floor + LOWEST <= target.y) ?? floors[0]

  function raiseBy(rise: number) {
    const before = floorUnder()
    hovering = false
    raiseTo(target.y + rise)
    if (floorUnder() === before || floorUnder() === ground) return
    ground = floorUnder()
    changeFloor(ground)
  }

  function stayAboveGround() {
    const lowest = ground + LOWEST
    if (target.y < lowest) shift(perspective, target, new THREE.Vector3(0, lowest - target.y, 0))
  }

  function aim() {
    stayAboveGround()
    perspective.lookAt(target)
    perspective.updateMatrixWorld()
    narrow()
    plan.up.set(Math.sin(heading), 0, -Math.cos(heading))
    plan.lookAt(planTarget)
    plan.updateMatrixWorld()
  }

  const spread = () => Math.tan(THREE.MathUtils.degToRad(perspective.fov) / 2)

  const toTheFloor = ({ radius, phi }: THREE.Spherical) => radius + (target.y - ground) / Math.max(Math.cos(phi), 0.5)

  function narrow() {
    const half = THREE.MathUtils.lerp(NARROWEST, spread(), open)
    pulledBack = toTheFloor(around()) * (spread() / half - 1)
    lens.position.copy(perspective.position).addScaledVector(gaze(), -pulledBack)
    lens.quaternion.copy(perspective.quaternion)
    Object.assign(lens, { fov: THREE.MathUtils.radToDeg(2 * Math.atan(half)), aspect: perspective.aspect, near: perspective.near + pulledBack / 2, far: perspective.far + pulledBack })
    lens.updateProjectionMatrix()
  }

  const gaze = () => target.clone().sub(perspective.position).normalize()

  function shift(camera: THREE.Camera, pivot: THREE.Vector3, step: THREE.Vector3) {
    pivot.add(step)
    camera.position.add(step)
  }

  function turnView(x: number, y: number) {
    const turned = around()
    turned.theta -= x
    turned.phi = THREE.MathUtils.clamp(turned.phi - y, TOP, Math.PI - TOP)
    perspective.position.copy(target).add(new THREE.Vector3().setFromSpherical(turned))
  }

  function flyTo(to: Around, { toPlan = false, binding = false } = {}) {
    const from = around()
    const way = to.target.clone().sub(target)
    const turn = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta))
    const opened = open
    let covered = 0

    const step = (progress: number) => {
      target.addScaledVector(way, progress - covered)
      covered = progress
      const radius = THREE.MathUtils.lerp(from.radius, to.radius, progress)
      const phi = THREE.MathUtils.lerp(from.phi, to.phi, progress)
      perspective.position.setFromSphericalCoords(radius, phi, from.theta + turn * progress).add(target)
      open = toPlan
        ? THREE.MathUtils.lerp(opened, 0, THREE.MathUtils.smoothstep(progress, 0.5, 1))
        : THREE.MathUtils.lerp(opened, 1, THREE.MathUtils.smoothstep(progress, 0, 0.5))
    }
    flight = { step, start: performance.now(), toPlan, binding }
  }

  function land() {
    if (!flight) return
    flat = flight.toPlan
    flight = null
    if (flat) return
    const ahead = gaze()
    target.copy(perspective.position).addScaledVector(ahead, CLOSEST)
  }

  function takeOver() {
    if (flight?.binding) return false
    land()
    return true
  }

  function movedPlan() {
    stay = null
    untouched = false
  }

  function overThePlan(): Around {
    const reach = 1 / (plan.zoom * spread())
    const height = Math.min(EYE, reach / 2)
    return { target: planTarget.clone().setY(ground + height), radius: reach - height, phi: TOP, theta: -heading }
  }

  function fitTo(house: THREE.Box3) {
    heading = 0
    untouched = true
    planTarget.copy(fitPlan(plan, house, perspective.aspect))
  }

  function keepOnThePlan() {
    plan.updateMatrixWorld()
    const { x, y } = target.clone().project(plan)
    if (isIndoors() && Math.max(Math.abs(x), Math.abs(y)) > 1) shift(plan, planTarget, target.clone().sub(planTarget).setY(0))
  }

  function enterPlan(house: THREE.Box3) {
    if (untouched) fitTo(house)
    else liftOver(plan, house)
    if (takeOver()) {
      stay = { position: target.clone().setY(target.y - ground), phi: around().phi, theta: around().theta }
      keepOnThePlan()
    }
    drag = null
    flyTo(overThePlan(), { toPlan: true, binding: true })
  }

  function leavePlan() {
    const { target: over, radius, phi, theta } = overThePlan()
    flat = false
    open = 0
    target.copy(over)
    perspective.position.setFromSphericalCoords(radius, phi, theta).add(over)
  }

  function standAt(stand: Stand) {
    const { position, phi, theta } = stand
    stay = stand
    hovering = false
    flyTo({ target: position.clone().setY(ground + position.y), radius: CLOSEST, phi, theta }, { binding: true })
  }

  const middleOfPlan = (): Stand => ({
    position: standable().clampPoint(planTarget, new THREE.Vector3()).setY(EYE),
    phi: Math.PI / 2 - GAZE,
    theta: -heading,
  })

  function pan(x: number, y: number) {
    if (flat) {
      const perPixel = (plan.right - plan.left) / plan.zoom / canvas.clientWidth
      const right = new THREE.Vector3().setFromMatrixColumn(plan.matrixWorld, 0)
      const up = new THREE.Vector3().setFromMatrixColumn(plan.matrixWorld, 1)
      shift(plan, planTarget, right.multiplyScalar(-x * perPixel).addScaledVector(up, y * perPixel))
      movedPlan()
      return
    }

    const perPixel = 2 * above() * spread() / canvas.clientHeight
    const right = new THREE.Vector3().setFromMatrixColumn(perspective.matrixWorld, 0).setY(0).normalize()
    const ahead = new THREE.Vector3().crossVectors(UP, right)
    shift(perspective, target, right.multiplyScalar(-x * perPixel).addScaledVector(ahead, y * perPixel))
  }

  function grab(event: PointerEvent) {
    if (event.pointerType === 'touch' || walking || (!panning && claims(event))) return

    if (event.button > 2 || !takeOver()) return
    drag = { mode: event.button === 0 && !panning ? 'look' : 'pan', travel: 0, up: 0, sideways: 0 }
  }

  function turnPlan(drag: Drag, x: number, y: number, angle: number) {
    drag.up = Math.max(0, drag.up - y)
    drag.sideways = THREE.MathUtils.clamp(drag.sideways + Math.abs(x) - 2 * Math.abs(y), 0, SIDEWAYS_MOST)
    if (y < 0 && drag.up > LIFT && drag.sideways === 0) return backDown()

    heading += x * angle
    if (drag.sideways === SIDEWAYS_MOST) movedPlan()
  }

  function lookAhead(event: PointerEvent) {
    if (flight) return

    const step = (moved: number) => THREE.MathUtils.clamp(moved, -WALK_LOOK_MOST, WALK_LOOK_MOST) * WALK_LOOK
    turnView(step(event.movementX), step(event.movementY))
    aim()
    notify()
  }

  function move(event: PointerEvent) {
    if (paused) return
    if (walking) return lookAhead(event)
    if (!drag) return

    drag.travel += Math.hypot(event.movementX, event.movementY)
    if (drag.travel < DRAG_START) return
    if (!locked()) canvas.requestPointerLock()?.catch(() => {})
    if (flight?.binding) return

    const angle = Math.PI * 2 * LOOK_SPEED / canvas.clientHeight
    if (drag.mode === 'pan') pan(event.movementX, event.movementY)
    else if (flat) turnPlan(drag, event.movementX, event.movementY, angle)
    else turnView(event.movementX * angle, event.movementY * angle)

    aim()
    notify()
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()
    if (!flat || !takeOver()) return

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1
    const pinch = event.ctrlKey ? 8 : 1
    zoomPlan(underCursor(event), NOTCH ** (event.deltaY * unit * pinch / 100))
    aim()
    notify()
  }

  function underCursor(event: WheelEvent) {
    const { x, y } = pointerOf(canvas, event.clientX, event.clientY)
    return new THREE.Vector3(x, y, 0).unproject(plan)
  }

  function zoomPlan(centre: THREE.Vector3, scale: number) {
    const zoom = THREE.MathUtils.clamp(plan.zoom * scale, FARTHEST_OUT, CLOSEST_IN)
    untouched = false
    if (zoom > plan.zoom) stay = null
    shift(plan, planTarget, centre.sub(planTarget).setY(0).multiplyScalar(1 - plan.zoom / zoom))
    plan.zoom = zoom
    plan.updateProjectionMatrix()
  }

  function letGo() {
    drag = null
    if (locked() && walkAsked === null) document.exitPointerLock()
  }

  function requestLock() {
    if (walkAsked === null) return
    canvas.requestPointerLock()?.catch(() => {
      if (walkAsked !== null && performance.now() - walkAsked < RELOCK_MS) setTimeout(requestLock, 200)
      else stopWalking()
    })
  }

  function walk() {
    if (flat || walking) return

    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    walkAsked = performance.now()
    requestLock()
    notify()
  }

  function stopWalking() {
    walkAsked = null
    if (locked()) document.exitPointerLock()
    else if (paused) endPause()
    notify()
  }

  function pauseWalking() {
    if (!walking || paused) return false
    paused = true
    keys.clear()
    document.exitPointerLock()
    return true
  }

  function resumeWalking() {
    walkAsked = performance.now()
    requestLock()
  }

  function endPause() {
    paused = false
    lockChanged()
  }

  function lockChanged() {
    if (paused && !locked()) return
    paused = false
    if (!locked()) walkAsked = null
    if (locked() && walkAsked === null && !drag) document.exitPointerLock()
    walking = locked() && walkAsked !== null
    notify()
  }

  const press = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
    keys.add(event.code)
  }

  const release = (event: KeyboardEvent) => keys.delete(event.code)
  const forget = () => keys.clear()
  const prevent = (event: Event) => event.preventDefault()

  window.addEventListener('keydown', press)
  window.addEventListener('keyup', release)
  window.addEventListener('blur', forget)
  document.addEventListener('pointerlockchange', lockChanged)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', letGo)
  canvas.addEventListener('pointerdown', grab)
  canvas.addEventListener('contextmenu', prevent)
  canvas.addEventListener('wheel', wheel, { passive: false })

  function fly(delta: number) {
    if (paused) return

    const upward = held('ArrowUp') - held('ArrowDown')
    const forward = held('KeyW') - held('KeyS') + (flat ? upward : 0)
    const strafe = held('KeyD') - held('KeyA') + (flat ? held('ArrowRight') - held('ArrowLeft') : 0)
    const turn = held('KeyQ') - held('KeyE')
    const rise = flat ? 0 : upward
    if (!forward && !strafe && !turn && !rise) return
    if (!takeOver()) return

    if (flat) movedPlan()
    const camera = flat ? plan : perspective
    const pivot = flat ? planTarget : target

    const ahead = flat
      ? UP.clone().applyQuaternion(plan.quaternion)
      : target.clone().sub(perspective.position)
    ahead.setY(0).normalize()

    const right = new THREE.Vector3().crossVectors(ahead, UP).normalize()
    const speed = (flat ? Math.max(1.2, 0.8 / plan.zoom) : above()) * delta

    shift(camera, pivot, ahead.multiplyScalar(forward * speed).addScaledVector(right, strafe * speed))
    if (rise) raiseBy(rise * RISE_SHARE * above() * delta)

    if (turn && flat) heading -= turn * TURN_SPEED * delta
    if (turn && !flat) {
      const offset = camera.position.clone().sub(pivot).applyAxisAngle(UP, turn * TURN_SPEED * delta)
      camera.position.copy(pivot).add(offset)
    }

    aim()
    notify()
  }

  function glide(now: number) {
    if (!flight) return

    const progress = Math.min(1, (now - flight.start) / FLIGHT_MS)
    flight.step(ease(progress))
    if (progress === 1) land()
    aim()
    notify()
  }

  function tick(now: number) {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now

    glide(now)
    fly(delta)
  }

  function backDown() {
    if (flat) leavePlan()
    standAt(stay ?? middleOfPlan())
  }

  function stepDown(room: THREE.Box3) {
    if (wantFlat()) {
      if (stay && ground + stay.position.y >= ceiling) stay = null
      return backDown()
    }

    if (!takeOver()) return
    if (isIndoors() && !hovering) return

    const way = room.clampPoint(target, new THREE.Vector3()).sub(target).setY(0)
    if (way.length() > OFF_THE_WALLS) way.set(0, 0, 0)
    standAt({ position: target.clone().add(way).setY(EYE), phi: Math.PI / 2, theta: around().theta })
  }

  function travelMap(box: THREE.Box3) {
    const size = box.getSize(new THREE.Vector3())
    const from = { target: planTarget.clone(), zoom: plan.zoom }
    movedPlan()
    const to = { target: box.getCenter(new THREE.Vector3()).setY(planTarget.y), zoom: 1 / Math.max(size.z / 2, size.x / 2 / perspective.aspect, MAP_REACH) }
    const above = plan.position.clone().sub(planTarget)
    const step = (progress: number) => {
      planTarget.lerpVectors(from.target, to.target, progress)
      plan.position.copy(planTarget).add(above)
      plan.zoom = from.zoom * (to.zoom / from.zoom) ** progress
      plan.updateProjectionMatrix()
    }
    flight = { step, start: performance.now(), toPlan: true, binding: false }
  }

  function hoverOver(box: THREE.Box3, phi: number) {
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const radius = Math.max(fitDistance(perspective, sphere), STEP_BACK)
    flyTo({ target: sphere.center, radius, phi, theta: around().theta })
    hovering = true
  }

  function frame(box: THREE.Box3) {
    if (flight?.binding) return
    if (!flat) return hoverOver(box, TILTED)

    flight = null
    planTarget.copy(fitPlan(plan, box, perspective.aspect))
    aim()
    notify()
  }

  function setFloors(heights: number[], top: number) {
    floors = heights
    ceiling = top
  }

  function reset(house: THREE.Box3, floor: number) {
    ground = floor
    stay = null
    flight = null
    fitTo(house)
    if (!flat) standAt(middleOfPlan())
    aim()
    notify()
  }

  function toFloor(floor: number) {
    raiseTo(target.y + floor - ground)
    ground = floor
    aim()
    notify()
  }

  function focus(box: THREE.Box3) {
    if (flight?.binding) return
    if (flat) return travelMap(box)
    hoverOver(box, Math.min(around().phi, LOOKING_DOWN))
  }

  const wantFlat = () => flight?.toPlan ?? flat

  function setFlat(on: boolean, house: THREE.Box3) {
    if (on === wantFlat()) return

    if (on) enterPlan(house)
    else backDown()
    aim()
    notify()
  }

  function setPanning(on: boolean) {
    if (panning === on) return
    panning = on
    if (drag && on) drag.mode = 'pan'
  }

  function raiseTo(height: number) {
    shift(perspective, target, new THREE.Vector3(0, height - target.y, 0))
  }

  function setHeight(height: number) {
    raiseBy(height - target.y)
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
    aim()
    notify()
  }

  function resize(aspect: number) {
    perspective.aspect = aspect
    focusLens()

    plan.left = -aspect
    plan.right = aspect
    plan.updateProjectionMatrix()
    aim()
  }

  function dispose() {
    window.removeEventListener('keydown', press)
    window.removeEventListener('keyup', release)
    window.removeEventListener('blur', forget)
    document.removeEventListener('pointerlockchange', lockChanged)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', letGo)
    canvas.removeEventListener('pointerdown', grab)
    canvas.removeEventListener('contextmenu', prevent)
    canvas.removeEventListener('wheel', wheel)
    if (locked()) document.exitPointerLock()
  }

  aim()

  return {
    camera: () => flat ? plan : lens,
    isFlat: () => flat,
    heading: () => heading,
    wantFlat,
    setPanning,
    pulledBack: () => flat ? 0 : pulledBack,
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    tick,
    frame,
    reset,
    setFloors,
    toFloor,
    focus,
    setFlat,
    height: () => target.y,
    place: () => (flat ? planTarget : perspective.position).clone(),
    isInside,
    stepDown,
    walk,
    stopWalking,
    pauseWalking,
    resumeWalking,
    isWalking: () => walkAsked !== null,
    setHeight,
    setFieldOfView,
    resize,
    dispose,
  }
}
