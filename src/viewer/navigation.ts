import * as THREE from 'three'
import { isTyping, pointerOf } from '../dom'

const UP = new THREE.Vector3(0, 1, 0)
const OVERVIEW = new THREE.Vector3(1, 0.9, 1.3).normalize()
const TILTED = THREE.MathUtils.degToRad(42)
const HOMEPAGE = new THREE.Vector3().setFromSphericalCoords(1, TILTED, THREE.MathUtils.degToRad(22))
const FLIGHT_MS = 650
const NOTCH = 0.8
export const TALL = 1.75
export const EYES = 0.93
const EYE = TALL * EYES
const LOWEST = 0.15 * EYES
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
const NARROWEST = Math.tan(THREE.MathUtils.degToRad(1))
const TOP = 0.01
const SNAPS_FLAT = THREE.MathUtils.degToRad(10)
const FULLY_OPEN = THREE.MathUtils.degToRad(38)
const CLEARANCE = 0.5
const OFF_THE_WALLS = 1.5
const FLATTEN_MS = 220
const OPEN_MS = 250
const LIFT = 6
const SIDEWAYS_MOST = 12

type Pose = { target: THREE.Vector3, position: THREE.Vector3 }

type Flight = { step: (progress: number) => void, start: number, lasts?: number, entering?: boolean, flattening?: boolean }

type Drag = { mode: 'look' | 'pan', travel: number, up: number, sideways: number }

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

export function createNavigation(canvas: HTMLCanvasElement, claims: (event: PointerEvent) => boolean, changeFloor: (floor: number) => void) {
  const perspective = new THREE.PerspectiveCamera(40, 1, 0.05, 2000)
  perspective.position.set(8, 7, 10)
  const target = new THREE.Vector3()
  const lens = new THREE.PerspectiveCamera()
  let opening = { from: 1, start: -Infinity }
  let open = 1
  let pulledBack = 0

  const plan = new THREE.OrthographicCamera()
  const planTarget = new THREE.Vector3()
  let heading = 0

  const keys = new Set<string>()
  const listeners = new Set<() => void>()
  let flat = true
  let panning = false
  let tilted = false
  let leaning = TILTED
  let pivotAt = 0.5
  let zoomed = false
  let drag: Drag | null = null
  let flight: Flight | null = null
  let farthest = 600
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
  const isFirstPerson = () => perspective.position.distanceTo(target) < SNAP
  const isIndoors = () => isFirstPerson() && perspective.position.y < ceiling
  const isInside = () => !flat && isIndoors()

  function standOnNearestFloor() {
    const under = floors.findLast(floor => floor + LOWEST <= target.y) ?? floors[0]
    if (under === ground) return
    ground = under
    changeFloor(ground)
  }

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
    perspective.updateMatrixWorld()
    narrow()
    plan.up.set(Math.sin(heading), 0, -Math.cos(heading))
    plan.lookAt(planTarget)
  }

  const tilt = () => new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target)).phi

  const toTheFloor = (away: THREE.Vector3) => {
    const { radius, phi } = new THREE.Spherical().setFromVector3(away)
    return radius + (target.y - ground) / Math.cos(Math.min(phi, FULLY_OPEN))
  }

  function narrow() {
    const goal = walking || isFirstPerson() ? 1 : THREE.MathUtils.smoothstep(tilt(), 0, FULLY_OPEN)
    open = THREE.MathUtils.lerp(opening.from, goal, ease(Math.min(1, (performance.now() - opening.start) / OPEN_MS)))

    const wide = Math.tan(THREE.MathUtils.degToRad(perspective.fov) / 2)
    const half = THREE.MathUtils.lerp(NARROWEST, wide, open)
    const away = perspective.position.clone().sub(target)
    pulledBack = (isFirstPerson() ? away.length() : toTheFloor(away)) * (wide / half - 1)
    lens.position.copy(perspective.position).addScaledVector(away.normalize(), pulledBack)
    lens.quaternion.copy(perspective.quaternion)
    Object.assign(lens, { fov: THREE.MathUtils.radToDeg(2 * Math.atan(half)), aspect: perspective.aspect, near: perspective.near + pulledBack / 2, far: perspective.far + pulledBack })
    lens.updateProjectionMatrix()
  }

  function shift(camera: THREE.Camera, pivot: THREE.Vector3, step: THREE.Vector3) {
    pivot.add(step)
    camera.position.add(step)
  }

  function look(x: number, y: number) {
    if (flight?.flattening) return

    const angle = Math.PI * 2 * LOOK_SPEED / canvas.clientHeight
    if (flat) heading += x * angle
    if (flat && !lifts(x, y)) return
    if (flat) leavePlan()
    else turnView(x * angle, 0)
    turnView(0, y * angle)

    if (tilt() > SNAPS_FLAT) tilted = true
    if (!isFirstPerson() && (tilted ? tilt() <= SNAPS_FLAT : tilt() <= TOP)) flatten()
  }

  function lifts(x: number, y: number) {
    if (!drag) return false
    drag.up = Math.max(0, drag.up - y)
    drag.sideways = THREE.MathUtils.clamp(drag.sideways + Math.abs(x) - 2 * Math.abs(y), 0, SIDEWAYS_MOST)
    return y < 0 && drag.up > LIFT && drag.sideways === 0
  }

  const spread = () => Math.tan(THREE.MathUtils.degToRad(perspective.fov) / 2)

  function leavePlan() {
    flat = false
    tilted = false
    const reach = 1 / (plan.zoom * spread())
    target.set(planTarget.x, Math.min(target.y, ground + reach * pivotAt), planTarget.z)
    perspective.position.setFromSphericalCoords(reach - (target.y - ground), TOP, -heading).add(target)
  }

  function enterPlan() {
    const away = perspective.position.clone().sub(target)
    flat = true
    flight = null
    heading = -new THREE.Spherical().setFromVector3(away).theta
    pivotAt = Math.max(0.5, (target.y - ground) / toTheFloor(away))
    plan.zoom = 1 / (toTheFloor(away) * spread())
    plan.updateProjectionMatrix()
    shift(plan, planTarget, new THREE.Vector3(target.x - planTarget.x, 0, target.z - planTarget.z))
  }

  function tiltTo(phi: number, radius: number, lasts: number) {
    const from = new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
    const step = (progress: number) => {
      const around = from.radius * (radius / from.radius) ** progress
      perspective.position.setFromSphericalCoords(around, THREE.MathUtils.lerp(from.phi, phi, progress), from.theta).add(target)
    }
    flight = { step, start: performance.now(), lasts, flattening: phi === TOP }
  }

  const flatten = () => tiltTo(TOP, perspective.position.distanceTo(target), FLATTEN_MS)

  function interrupt() {
    if (flight?.flattening) enterPlan()
    flight = null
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

  function grab(event: PointerEvent) {
    if (event.pointerType === 'touch' || walking || (!panning && claims(event))) return

    if (event.button > 2) return
    interrupt()
    drag = { mode: event.button === 0 && !panning ? 'look' : 'pan', travel: 0, up: 0, sideways: 0 }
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

    if (drag.mode === 'look') look(event.movementX, event.movementY)
    else pan(event.movementX, event.movementY)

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
    const before = walking
    if (!locked()) walkAsked = null
    if (locked() && walkAsked === null && !drag) document.exitPointerLock()
    walking = locked() && walkAsked !== null
    if (walking && !before) lookFromHere()
    if (before && !walking) orbitWhatYouSee()
    if (walking !== before) opening = { from: open, start: performance.now() }
    notify()
  }

  const gaze = () => target.clone().sub(perspective.position).normalize()

  function lookFromHere() {
    if (flight?.entering) return
    flight = null
    const ahead = gaze()
    target.copy(perspective.position).addScaledVector(ahead, CLOSEST)
  }

  function orbitWhatYouSee() {
    if (isIndoors() || flight?.entering) return

    const ahead = gaze()
    const reach = (ground + EYE - perspective.position.y) / ahead.y
    if (reach > SNAP && reach < farthest) target.copy(perspective.position).addScaledVector(ahead, reach)
  }

  const press = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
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
    if (paused) return

    const upward = held('ArrowUp') - held('ArrowDown')
    const forward = held('KeyW') - held('KeyS') + (flat ? upward : 0)
    const strafe = held('KeyD') - held('KeyA') + (flat ? held('ArrowRight') - held('ArrowLeft') : 0)
    const turn = held('KeyQ') - held('KeyE')
    const rise = flat ? 0 : upward
    if (!forward && !strafe && !turn && !rise) return
    if (flight?.entering) return

    interrupt()
    const camera = flat ? plan : perspective
    const pivot = flat ? planTarget : target

    const ahead = flat
      ? UP.clone().applyQuaternion(plan.quaternion)
      : target.clone().sub(perspective.position)
    ahead.setY(0).normalize()

    const right = new THREE.Vector3().crossVectors(ahead, UP).normalize()
    const speed = (flat ? Math.max(1.2, 0.8 / plan.zoom) : MOVE_SPEED) * delta

    shift(camera, pivot, ahead.multiplyScalar(forward * speed).addScaledVector(right, strafe * speed).setY(rise * RISE_SPEED * delta))
    if (rise) standOnNearestFloor()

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

    interrupt()
    zoomed = true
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

    const progress = Math.min(1, (now - flight.start) / (flight.lasts ?? FLIGHT_MS))
    flight.step(ease(progress))
    if (progress === 1) interrupt()
    aim()
    notify()
  }

  function openUp(now: number) {
    if (flight || opening.start === -Infinity) return
    if (now - opening.start > OPEN_MS) opening.start = -Infinity
    aim()
    notify()
  }

  function tick(now: number) {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now

    glide(now)
    openUp(now)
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

  function stepInside(box: THREE.Box3) {
    if (flat) leavePlan()

    const way = box.clampPoint(target, new THREE.Vector3()).setY(ground + EYE).sub(target)
    let covered = 0
    const from = new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
    const step = (progress: number) => {
      target.addScaledVector(way, progress - covered)
      covered = progress
      const radius = from.radius * (CLOSEST / from.radius) ** progress
      const phi = THREE.MathUtils.lerp(from.phi, Math.PI / 2 - GAZE, progress)
      perspective.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(radius, phi, from.theta))
    }
    flight = { step, start: performance.now(), entering: true }
  }

  function stepDown(room: THREE.Box3) {
    if (isFirstPerson()) return

    const from = new THREE.Spherical().setFromVector3(perspective.position.clone().sub(target))
    const way = room.clampPoint(perspective.position, new THREE.Vector3()).sub(perspective.position).setY(0)
    if (way.length() > OFF_THE_WALLS) way.set(0, 0, 0)
    way.setY(ground + EYE - perspective.position.y)
    let covered = 0
    const step = (progress: number) => {
      perspective.position.addScaledVector(way, progress - covered)
      covered = progress
      const radius = from.radius * (CLOSEST / from.radius) ** progress
      const phi = THREE.MathUtils.lerp(from.phi, Math.PI / 2, progress)
      target.copy(perspective.position).sub(new THREE.Vector3().setFromSphericalCoords(radius, phi, from.theta))
    }
    flight = { step, start: performance.now(), entering: true }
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
    zoomed = false
    if (flat) {
      flight = null
      planTarget.copy(fitPlan(plan, box, perspective.aspect))
      aim()
      notify()
      return
    }

    farthest = Math.max(FARTHEST, frameFrom(box, target.clone(), viewing(), animate) * 3)
  }

  function setFloors(heights: number[], top: number) {
    floors = heights
    ceiling = top
  }

  function reset(box: THREE.Box3, floor: number, animate = true) {
    heading = 0
    ground = floor
    zoomed = false

    const centre = box.getCenter(new THREE.Vector3())
    const pivot = new THREE.Vector3(centre.x, floor + EYE, centre.z)
    farthest = Math.max(FARTHEST, frameFrom(box, pivot, HOMEPAGE, animate && !flat) * 3)
    if (flat) frame(box)
  }

  function toFloor(floor: number) {
    raiseTo(target.y + floor - ground)
    ground = floor
    aim()
    notify()
  }

  function focus(box: THREE.Box3) {
    if (flat) return travelMap(box)

    const centre = box.getCenter(new THREE.Vector3())
    frameFrom(box, new THREE.Vector3(centre.x, target.y, centre.z), viewing(), true)
  }

  const wantFlat = () => flat || Boolean(flight?.flattening)

  function setFlat(on: boolean, box: THREE.Box3) {
    if (on === wantFlat()) return

    drag = null
    if (flat) leavePlan()
    const around = isFirstPerson() ? fitDistance(perspective, box.getBoundingSphere(new THREE.Sphere())) : perspective.position.distanceTo(target)
    const overTheWalls = Math.min((ceiling + CLEARANCE - target.y) / Math.cos(TILTED), around + target.y - ground)
    if (on) leaning = isFirstPerson() ? TILTED : Math.max(tilt(), SNAPS_FLAT)
    if (on) tiltTo(TOP, around, FLIGHT_MS)
    else tiltTo(leaning, zoomed ? around : Math.max(around, overTheWalls), FLIGHT_MS)
    aim()
    notify()
  }

  function setPanning(on: boolean) {
    if (panning === on) return
    panning = on
    if (drag && on) drag.mode = 'pan'
  }

  function raiseTo(height: number) {
    if (!flight?.entering) flight = null
    shift(perspective, target, new THREE.Vector3(0, height - target.y, 0))
  }

  function setHeight(height: number) {
    raiseTo(height)
    standOnNearestFloor()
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
    canvas.removeEventListener('contextmenu', noMenu)
    canvas.removeEventListener('wheel', wheel)
    if (locked()) document.exitPointerLock()
  }

  aim()

  return {
    camera: () => flat ? plan : lens,
    isFlat: () => flat,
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
    isInside,
    stepInside,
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
