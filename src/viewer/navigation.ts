import * as THREE from 'three'
import { isTyping, pointerOf } from '../dom'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const DOLLHOUSE = { phi: THREE.MathUtils.degToRad(45), theta: THREE.MathUtils.degToRad(22) }
const FLIGHT_MS = 650
export const TALL = 1.75
export const EYES = 0.93
const EYE = TALL * EYES
const LOWEST = 0.15 * EYES
const ROUNDING = 1e-6
const CLOSEST = 0.05
const BEHIND_YOU = 0.5
export const FARTHEST = 100
const RISES = THREE.MathUtils.degToRad(35)
const RISEN_AT = 8
const POLE = THREE.MathUtils.degToRad(10)
const FLAT_SHOWS_MORE = 1.25
const RISE_SHARE = 0.75
const TURN_SPEED = 1.5
const LOOK_SPEED = 0.6
const WALK_LOOK = 0.0022
const WALK_LOOK_MOST = 150
const GAZE = 0.2
const RELOCK_MS = 1600
const DRAG_START = 3
const SIDEWAYS_MOST = 12
const NOTCH = 0.8
const PUSH = 60
const PUSH_RESTS_MS = 250
const FARTHEST_OUT = 0.01
const CLOSEST_IN = 2
const PAN_REACH = 2
const WALK_SHARE = 0.65
const MAP_REACH = 2.5
const STEP_BACK = 1.8
const STEP_OUT = 4.5
const OFF_THE_WALLS = 1.5
const LOOKING_DOWN = THREE.MathUtils.degToRad(62)
export const FIELD_OF_VIEW = 105
const WIDEST_VERTICAL = 100
const NARROWEST = Math.tan(THREE.MathUtils.degToRad(1))
const TOP = 0.01
const LEVEL = Math.PI / 2 - GAZE

type Around = { target: THREE.Vector3, radius: number, phi: number, theta: number }

type Flight = { step: (progress: number) => void, start: number, toPlan: boolean, binding: boolean }

type Drag = { mode: 'look' | 'pan', travel: number, tilt: number, sideways: number }

type Stand = { position: THREE.Vector3, radius: number, phi: number, theta: number }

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

export function createNavigation(canvas: HTMLCanvasElement, claims: (event: PointerEvent) => boolean, changeFloor: (floor: number) => void, bounds: { house: () => THREE.Box3, standable: () => THREE.Box3 }) {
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
  const zoomListeners = new Set<() => void>()
  let flat = false
  let panning = false
  let stay: Stand | null = null
  let untouched = true
  let drag: Drag | null = null
  let flight: Flight | null = null
  let ground = 0
  let floors = [0]
  let ceiling = Infinity
  let enteredOver = 0
  let walking = false
  let walkAsked: number | null = null
  let paused = false
  let fieldOfView = FIELD_OF_VIEW
  let last = performance.now()

  const notify = () => listeners.forEach(listener => listener())
  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0
  const locked = () => document.pointerLockElement === canvas
  const around = () => new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
  const isBehindYou = () => around().radius >= BEHIND_YOU
  const isInside = () => !flat && !flight && !isBehindYou() && target.y < ceiling
  const isComingDown = () => flight?.binding === true && perspective.position.y > ceiling
  const above = () => Math.max(PAN_REACH, target.y - ground)

  const floorUnder = () => floors.findLast(floor => floor + LOWEST <= target.y + ROUNDING) ?? floors[0]

  function followFloor(before: number) {
    const under = floorUnder()
    if (walking || under === before || under === ground) return
    ground = under
    changeFloor(ground)
  }

  function raiseBy(rise: number) {
    const before = floorUnder()
    raiseTo(target.y + rise)
    followFloor(before)
  }

  function stayAboveGround() {
    const lowest = ground + LOWEST
    if (target.y < lowest) shift(perspective, target, new THREE.Vector3(0, lowest - target.y, 0))
    if (isBehindYou()) turnTo({ ...around(), phi: Math.min(around().phi, Math.acos(THREE.MathUtils.clamp((lowest - target.y) / around().radius, -1, 1))) })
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

  function turnTo({ radius, phi, theta }: Omit<Around, 'target'>) {
    perspective.position.setFromSphericalCoords(radius, phi, theta).add(target)
  }

  function turnView(x: number, y: number) {
    const { radius, phi, theta } = around()
    turnTo({ radius, phi: THREE.MathUtils.clamp(phi - y, TOP, Math.PI - TOP), theta: theta - x })
  }

  function look(x: number, y: number) {
    turnView(x, y)
    if (y > 0 && around().phi <= POLE) layFlat()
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
      turnTo({ radius: THREE.MathUtils.lerp(from.radius, to.radius, progress), phi: THREE.MathUtils.lerp(from.phi, to.phi, progress), theta: from.theta + turn * progress })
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
    if (Math.max(Math.abs(x), Math.abs(y)) > 1) shift(plan, planTarget, target.clone().sub(planTarget).setY(0))
  }

  function enterPlan() {
    if (untouched) fitTo(bounds.house())
    else liftOver(plan, bounds.house())
    if (takeOver()) {
      stay = whereYouStand()
      keepOnThePlan()
    }
    drag = null
    flyTo(overThePlan(), { toPlan: true, binding: true })
  }

  function layFlat() {
    const { phi, theta, ...rest } = whereYouStand()
    const half = Math.max(toTheFloor(around()) * spread() * FLAT_SHOWS_MORE, MAP_REACH)
    stay = { ...rest, phi: isBehindYou() ? DOLLHOUSE.phi : LEVEL, theta }
    untouched = false
    heading = -theta
    shift(plan, planTarget, target.clone().sub(planTarget).setY(0))
    plan.zoom = 1 / half
    liftOver(plan, bounds.house())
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
    const { position, ...rest } = stand
    stay = stand
    flyTo({ target: position.clone().setY(ground + position.y), ...rest }, { binding: true })
  }

  const whereYouStand = (): Stand => {
    const { radius, phi, theta } = around()
    return { position: target.clone().setY(target.y - ground), radius, phi, theta }
  }

  const middleOfPlan = (): Stand => ({
    position: bounds.standable().clampPoint(planTarget, new THREE.Vector3()).setY(EYE),
    radius: THREE.MathUtils.clamp(overThePlan().radius, BEHIND_YOU, FARTHEST),
    phi: DOLLHOUSE.phi,
    theta: -heading,
  })

  const onFoot = ({ position, theta }: Stand): Stand => ({ position: position.clone().setY(EYE), radius: CLOSEST, phi: LEVEL, theta })

  function pan(x: number, y: number) {
    if (flat) {
      const perPixel = (plan.right - plan.left) / plan.zoom / canvas.clientWidth
      const right = new THREE.Vector3().setFromMatrixColumn(plan.matrixWorld, 0)
      const up = new THREE.Vector3().setFromMatrixColumn(plan.matrixWorld, 1)
      shift(plan, planTarget, right.multiplyScalar(-x * perPixel).addScaledVector(up, y * perPixel))
      movedPlan()
      return
    }

    const perPixel = 2 * Math.max(above(), around().radius) * spread() / canvas.clientHeight
    const right = new THREE.Vector3().setFromMatrixColumn(perspective.matrixWorld, 0).setY(0).normalize()
    const ahead = new THREE.Vector3().crossVectors(UP, right)
    shift(perspective, target, right.multiplyScalar(-x * perPixel).addScaledVector(ahead, y * perPixel))
  }

  function grab(event: PointerEvent) {
    if (event.pointerType === 'touch' || walking || (!panning && claims(event))) return

    if (event.button > 2 || !takeOver()) return
    drag = { mode: event.button === 0 && !panning ? 'look' : 'pan', travel: 0, tilt: 0, sideways: 0 }
  }

  function turnPlan(drag: Drag, x: number, y: number, angle: number) {
    drag.sideways = THREE.MathUtils.clamp(drag.sideways + Math.abs(x) - 2 * Math.abs(y), 0, SIDEWAYS_MOST)
    drag.tilt = drag.sideways === SIDEWAYS_MOST ? 0 : Math.max(0, drag.tilt - y * angle)
    if (y < 0 && drag.tilt > POLE && drag.sideways === 0) return backDown()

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
    else look(event.movementX * angle, event.movementY * angle)

    aim()
    notify()
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()
    if (!event.deltaY || walking) return

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1
    if (!wantFlat()) return goBetween(event, event.deltaY * unit)
    if (!takeOver()) return

    const pinch = event.ctrlKey ? 8 : 1
    const scale = NOTCH ** (event.deltaY * unit * pinch / 100)
    zoomPlan(underCursor(event), scale)
    zoomed()
  }

  function pointedAt(event: WheelEvent, height: number) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, event.clientX, event.clientY), lens)
    return ray.ray.intersectPlane(new THREE.Plane(UP, -height), new THREE.Vector3())
  }

  let pushed = 0
  let pushedAt = 0

  function goBetween(event: WheelEvent, push: number) {
    const now = performance.now()
    pushed = now - pushedAt > PUSH_RESTS_MS ? push : pushed + push
    pushedAt = now
    if (Math.abs(pushed) < PUSH || flight?.binding) return

    if (push > 0) return isOverTheHouse() ? undefined : stepOut()
    if (isInside()) return
    const spot = pointedAt(event, ground) ?? target.clone()
    spot.add(perspective.position.clone().sub(spot).setY(0).clampLength(0, STEP_BACK))
    standAt(onFoot({ ...whereYouStand(), position: bounds.standable().clampPoint(spot, new THREE.Vector3()) }))
  }

  const isOverTheHouse = () => around().radius > STEP_OUT * 0.95

  function whereabouts() {
    if (!isBehindYou()) return target.y < ceiling ? 'inside' : null
    return isOverTheHouse() ? 'dollhouse' : null
  }

  function stepOut() {
    if (flat || flight?.binding) return
    flyTo({ target: target.clone().setY(ground + EYE), radius: STEP_OUT, phi: DOLLHOUSE.phi, theta: around().theta }, { binding: true })
  }

  const risen = (radius: number) => THREE.MathUtils.smoothstep(radius, BEHIND_YOU, RISEN_AT)

  const levelling = (phi: number, radius: number, next: number) => phi < LEVEL && isBehindYou() ? LEVEL - (LEVEL - phi) * risen(next) / Math.max(risen(radius), 1e-6) : phi

  const rising = (phi: number, radius: number, next: number) => Math.max(phi - RISES * (risen(next) - risen(radius)), Math.min(phi, DOLLHOUSE.phi))

  function backAway(reach: number) {
    const { radius, phi, theta } = around()
    const next = reach < BEHIND_YOU ? CLOSEST : Math.min(reach, FARTHEST)
    turnTo({ radius: next, phi: next > radius ? rising(phi, radius, next) : levelling(phi, radius, next), theta })
  }

  function setDistance(distance: number) {
    if (!takeOver()) return
    if (flat) zoomPlan(planTarget.clone(), overThePlan().radius / Math.max(distance, CLOSEST))
    else backAway(distance)
    zoomed()
  }

  function zoomed() {
    aim()
    notify()
    zoomListeners.forEach(listener => listener())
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
    const before = walking
    walking = locked() && walkAsked !== null
    if (walking && !before) enteredOver = floorUnder()
    if (before && !walking) followFloor(enteredOver)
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
    const rise = flat || isBehindYou() ? 0 : upward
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
    const speed = (flat ? Math.max(1.2, 0.8 / plan.zoom) : Math.max(above(), around().radius * WALK_SHARE)) * delta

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

  function backDown(stand = stay ?? middleOfPlan()) {
    if (flat) leavePlan()
    standAt(stand)
  }

  function stepIn(room: THREE.Box3) {
    if (!takeOver()) return
    standAt(onFoot({ ...whereYouStand(), position: room.clampPoint(target, new THREE.Vector3()) }))
  }

  function stepDown(room: THREE.Box3) {
    if (wantFlat()) {
      const stand = stay ?? middleOfPlan()
      const onYourFeet = stand.radius < BEHIND_YOU && ground + stand.position.y < ceiling
      return backDown(onYourFeet ? stand : onFoot(stand))
    }

    if (!takeOver() || isInside()) return

    const way = room.clampPoint(target, new THREE.Vector3()).sub(target).setY(0)
    if (way.length() > OFF_THE_WALLS) way.set(0, 0, 0)
    const stand = whereYouStand()
    standAt(onFoot({ ...stand, position: stand.position.add(way) }))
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

  function overlook(box: THREE.Box3, height: number, { phi, theta }: { phi: number, theta: number }): Around {
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const inFront = (height - sphere.center.y) / Math.cos(phi)
    const radius = THREE.MathUtils.clamp(fitDistance(perspective, sphere) - inFront, STEP_BACK, FARTHEST)
    return { target: new THREE.Vector3().setFromSphericalCoords(1, phi, theta).multiplyScalar(inFront).add(sphere.center), radius, phi, theta }
  }

  function frame(box: THREE.Box3) {
    if (flight?.binding) return
    if (!flat) return flyTo(overlook(box, target.y, { phi: DOLLHOUSE.phi, theta: around().theta }))

    flight = null
    planTarget.copy(fitPlan(plan, box, perspective.aspect))
    aim()
    notify()
  }

  function setFloors(heights: number[], top: number) {
    floors = heights
    ceiling = top
  }

  function inTheMiddle(house: THREE.Box3, floor: number): Around {
    return { target: house.getCenter(new THREE.Vector3()).setY(floor + EYE), radius: STEP_OUT, ...DOLLHOUSE }
  }

  function reset(floor: number, animate = true) {
    const house = bounds.house()
    const planning = wantFlat()
    ground = floor
    stay = null
    flight = null
    flat = planning
    open = 1
    fitTo(house)
    if (!flat) flyTo(inTheMiddle(house, floor), { binding: true })
    if (!animate) arrive()
    aim()
    notify()
  }

  function arrive() {
    flight?.step(1)
    land()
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
    flyTo(overlook(box, target.y, { phi: Math.min(around().phi, LOOKING_DOWN), theta: around().theta }))
  }

  const wantFlat = () => flight?.toPlan ?? flat

  function setFlat(on: boolean) {
    if (on === wantFlat()) return

    if (on) enterPlan()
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
    onZoom(listener: () => void) {
      zoomListeners.add(listener)
      return () => { zoomListeners.delete(listener) }
    },
    tick,
    frame,
    reset,
    setFloors,
    toFloor,
    focus,
    setFlat,
    height: () => target.y,
    place: () => (flat ? planTarget : target).clone(),
    distance: () => flat ? overThePlan().radius : isBehindYou() ? around().radius : 0,
    setDistance,
    isInside,
    isComingDown,
    stepDown,
    stepIn,
    stepOut,
    whereabouts,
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
