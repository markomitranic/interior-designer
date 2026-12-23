import * as THREE from 'three'
import { placement, type Placement } from '../studio/layout'
import { boxAround, isShown, measuredBox, ownBox, pushInto } from './bounds'
import { hangs, heldBy } from './held'
import { createHold, footprintOf, type Hold } from './hold'
import { between, keepIn, settle, type Landing, type Rest } from './landing'
import type { Storey } from './levels'
import { placementOf, put, tuple, type Pieces } from './pieces'
import { metresPerPixel } from './scale'

export type Action = 'move' | 'lift' | 'turn'

export type Plane = 'map' | 'wall' | 'floor'

export type Guides = {
  distances: { from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, length: number }[]
  ghosts: THREE.Vector3Tuple[][]
  turn: { x: number, y: number, degrees: number, snapped: boolean } | null
  height: { x: number, y: number, above: number } | null
  handles: { centre: THREE.Vector3Tuple, corners: THREE.Vector3Tuple[], plane: Plane, lifts: boolean } | null
  doing: { action: Action, plane: Plane, fromHandle: boolean, held: boolean, atWall: boolean } | null
}

type Start = { piece: THREE.Object3D, from: Placement }

type Settling = { piece: THREE.Object3D, rest: Rest }

type Track = (clientX: number, clientY: number) => THREE.Vector3 | null

type Gesture = {
  mode: Action
  fromHandle: boolean
  held: boolean
  track: Track
  slide: ReturnType<Landing['slide']>
  settling: Settling[]
  hold: Hold
  hung: boolean
  atWall: boolean
  starts: Start[]
  ghosts: THREE.Vector3Tuple[][]
  grabbed: THREE.Vector3
  pivot: THREE.Vector3
  aim: number | null
  travel: number
  pointer: { x: number, y: number }
  degrees: number
  startY: number
  perPixel: number
  storey: Storey
  plot: THREE.Box3
  snap: boolean
}

type Options = {
  canvas: HTMLCanvasElement
  camera: () => THREE.Camera
  pieces: Pieces
  landing: Landing
  plot: () => THREE.Box3
  hit: (clientX: number, clientY: number) => THREE.Object3D | null
  invalidate: () => void
  onArranged: (placements: Record<string, Placement>) => void
}

const UP = new THREE.Vector3(0, 1, 0)
const DRAG_START = 3
const STILL_RADIUS = 14
const WALL_REACH = 15
const RAY_HEIGHT = 0.3
const SNAP = 15
const EYE_LEVEL = 0.6
const FARTHEST = 30
const FLATTEST = THREE.MathUtils.degToRad(30)
const HORIZON = 1000
const GAP = 0.05
const STEEPEST = 0.35
const STEP = 0.05
const PUSH_THROUGH = { pixels: 30, least: 0.08, most: 0.3 }

const angleOf = (point: THREE.Vector3, pivot: THREE.Vector3) => Math.atan2(-(point.z - pivot.z), point.x - pivot.x)

const snapped = (degrees: number) => Math.round(degrees / SNAP) * SNAP

function outlineOf(object: THREE.Object3D, hung: boolean): THREE.Vector3Tuple[] {
  const { min, max } = ownBox(object)
  if (min.x > max.x) return []

  const corners = hung
    ? [[min.x, min.y, min.z], [max.x, min.y, min.z], [max.x, max.y, min.z], [min.x, max.y, min.z]]
    : [[min.x, min.y, min.z], [max.x, min.y, min.z], [max.x, min.y, max.z], [min.x, min.y, max.z]]
  return corners.map(([x, y, z]) => tuple(new THREE.Vector3(x, y, z).applyMatrix4(object.matrixWorld)))
}

function cornersOf({ min, max }: THREE.Box3): THREE.Vector3Tuple[] {
  return [min.y, max.y].flatMap(y => [[min.x, y, min.z], [max.x, y, min.z], [min.x, y, max.z], [max.x, y, max.z]] as THREE.Vector3Tuple[])
}

export function createArrange({ canvas, camera, pieces, landing, plot, hit, invalidate, onArranged }: Options) {
  let selected: THREE.Object3D[] = []
  let gesture: Gesture | null = null
  let editable = true
  let version = 0
  let cached: { version: number, guides: Guides | null } = { version: -1, guides: null }

  const changed = () => {
    version++
    invalidate()
  }

  const isFlat = () => (camera() as THREE.OrthographicCamera).isOrthographicCamera === true

  function select(objects: THREE.Object3D[]) {
    selected = objects.filter(pieces.isStanding)
    changed()
  }

  function grip(clientX: number, clientY: number) {
    if (!editable || !selected.length) return null

    const found = landing.rayAt(clientX, clientY).intersectObjects(selected.filter(isShown), true).find(({ object }) => isShown(object))
    if (!found || isFlat()) return found?.point ?? null

    const front = pieces.pieceOf(hit(clientX, clientY))
    return front && selected.includes(front) ? found.point : null
  }

  function risePerPixel(at: THREE.Vector3) {
    if (isFlat()) return 0
    const raised = at.clone().setY(at.y + STEP).project(camera())
    const pixels = (raised.y - at.clone().project(camera()).y) * canvas.clientHeight / 2
    return STEP / Math.max(pixels, STEEPEST * STEP / metresPerPixel(camera(), canvas, at))
  }

  function trackFrom(grabbed: THREE.Vector3, startX: number, startY: number): Track {
    const eye = camera().getWorldPosition(new THREE.Vector3())

    if (isFlat() || Math.abs(eye.y - grabbed.y) > EYE_LEVEL) {
      const plane = new THREE.Plane(UP, -grabbed.y)
      return (clientX, clientY) => {
        const point = landing.rayAt(clientX, clientY).ray.intersectPlane(plane, new THREE.Vector3())
        return point && (isFlat() || Math.hypot(point.x - eye.x, point.z - eye.z) < FARTHEST) ? point : null
      }
    }

    const perPixel = metresPerPixel(camera(), canvas, grabbed)
    const right = new THREE.Vector3().setFromMatrixColumn(camera().matrixWorld, 0).setY(0).normalize()
    const ahead = new THREE.Vector3().crossVectors(UP, right)
    return (clientX, clientY) => grabbed.clone()
      .addScaledVector(right, (clientX - startX) * perPixel)
      .addScaledVector(ahead, (startY - clientY) * perPixel)
  }

  function circleFrom(anchor: THREE.Vector3, base: number): Track {
    const eye = camera().getWorldPosition(new THREE.Vector3())
    const side = base < eye.y ? 1 : -1
    const ahead = anchor.clone().sub(eye).setY(0).normalize()
    const right = new THREE.Vector3().crossVectors(ahead, UP)
    const seenFrom = side * Math.asin((eye.y - anchor.y) / eye.distanceTo(anchor))
    const tilt = new THREE.Quaternion().setFromAxisAngle(right, side * Math.max(0, FLATTEST - seenFrom))
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(UP.clone().applyQuaternion(tilt), anchor)
    const level = tilt.clone().invert()

    return (clientX, clientY) => {
      const { ray } = landing.rayAt(clientX, clientY)
      const point = ray.intersectPlane(plane, new THREE.Vector3()) ?? ray.at(HORIZON, new THREE.Vector3())
      return point.sub(anchor).applyQuaternion(level).add(anchor)
    }
  }

  function aimAt(point: THREE.Vector3, pivot: THREE.Vector3) {
    const isStill = Math.hypot(point.x - pivot.x, point.z - pivot.z) < STILL_RADIUS * metresPerPixel(camera(), canvas, pivot)
    return isStill ? null : angleOf(point, pivot)
  }

  function claims(event: PointerEvent) {
    if (gesture?.held) return true
    if (event.pointerType === 'touch' || event.button !== 0) return false
    const grabbed = grip(event.clientX, event.clientY)
    if (!grabbed) return false

    begin(event.altKey ? 'turn' : 'move', event, grabbed, false)
    return true
  }

  function takeHandle(mode: Action, event: PointerEvent) {
    if (!editable || !selected.length || event.pointerType === 'touch' || event.button !== 0) return
    begin(mode, event, boxAround(selected).getCenter(new THREE.Vector3()), true)
    changed()
  }

  const isHung = () => selected.length === 1 && heldBy(selected[0]) === 'wall'

  const isLoose = () => selected.length === 1 && heldBy(selected[0]) === 'surface'

  function slideFrom({ clientX, clientY }: PointerEvent) {
    if (isLoose()) return landing.shift(selected[0], clientX, clientY)
    return !isFlat() && isHung() ? landing.slide(selected[0], clientX, clientY) : null
  }

  function settlingFrom(pieces: THREE.Object3D[]): Settling[] {
    const [first, last] = [pieces.filter(piece => heldBy(piece) === 'floor'), pieces.filter(piece => heldBy(piece) === 'surface')]
    return [...first, ...last].map(piece => ({ piece, rest: landing.resting(piece) }))
  }

  function begin(mode: Action, event: PointerEvent, anchor: THREE.Vector3, fromHandle: boolean) {
    const starts = selected.map(piece => ({ piece, from: placementOf(piece) }))
    const box = boxAround(selected)
    const pivot = box.getCenter(new THREE.Vector3()).setY(box.min.y)
    const track = mode === 'turn' && !isFlat() ? circleFrom(anchor, box.min.y) : trackFrom(anchor, event.clientX, event.clientY)
    const grabbed = track(event.clientX, event.clientY) ?? anchor
    gesture = {
      mode,
      fromHandle,
      held: false,
      track,
      slide: slideFrom(event),
      settling: mode === 'move' && !isLoose() ? settlingFrom(selected) : [],
      hold: createHold(pieces, selected, THREE.MathUtils.clamp(metresPerPixel(camera(), canvas, grabbed) * PUSH_THROUGH.pixels, PUSH_THROUGH.least, PUSH_THROUGH.most)),
      hung: isHung(),
      atWall: false,
      starts,
      ghosts: selected.map(piece => outlineOf(piece, heldBy(piece) === 'wall')),
      grabbed,
      pivot,
      aim: aimAt(grabbed, pivot),
      travel: 0,
      pointer: { x: event.clientX, y: event.clientY },
      degrees: 0,
      startY: event.clientY,
      perPixel: risePerPixel(box.getCenter(new THREE.Vector3())),
      storey: landing.storeyOf(selected[0]),
      plot: plot().clone().union(box),
      snap: !event.ctrlKey,
    }
  }

  function turned({ starts, degrees, snap }: Gesture) {
    const [{ from }] = starts
    return snap ? snapped(from.turn + degrees) - from.turn : degrees
  }

  function applyTurn(gesture: Gesture) {
    const degrees = turned(gesture)
    const turn = THREE.MathUtils.degToRad(degrees)

    for (const { piece, from } of gesture.starts) {
      const offset = new THREE.Vector3(...from.at).sub(gesture.pivot).applyAxisAngle(UP, turn)
      put(piece, { at: tuple(offset.add(gesture.pivot).setY(from.at[1])), turn: from.turn + degrees })
    }
    keepIn(gesture.plot, selected)
  }

  function lift({ starts, storey, startY, perPixel }: Gesture, { clientY }: PointerEvent) {
    const rise = starts.reduce((rise, { piece, from }) => between(storey, measuredBox(piece), from.at[1] + rise) - from.at[1], (startY - clientY) * perPixel)
    for (const { piece, from } of starts) put(piece, { at: [from.at[0], from.at[1] + rise, from.at[2]], turn: from.turn })
  }

  function slideOrMove(gesture: Gesture) {
    const seenFrom = gesture.starts.map(({ piece }) => footprintOf(piece).centre)
    follow(gesture)
    gesture.atWall = gesture.snap && gesture.hold.settle(gesture.hung && isFlat(), seenFrom)
    keepIn(gesture.plot, selected)
    for (const { piece, rest } of gesture.settling) settle(piece, rest)
  }

  function follow({ slide, hung, track, starts, grabbed, fromHandle, pointer }: Gesture) {
    if (slide) {
      const spot = slide(pointer.x, pointer.y)
      if (spot) put(starts[0].piece, hung && fromHandle ? { ...spot, at: [spot.at[0], starts[0].from.at[1], spot.at[2]] } : spot)
      return
    }

    const point = track(pointer.x, pointer.y)
    if (!point) return

    const step = point.sub(grabbed)
    for (const { piece, from } of starts) put(piece, { at: [from.at[0] + step.x, from.at[1], from.at[2] + step.z], turn: from.turn })
  }

  function turn(gesture: Gesture, { clientX, clientY }: PointerEvent) {
    const point = gesture.track(clientX, clientY)
    const angle = point && aimAt(point, gesture.pivot)
    if (angle === null) return

    const step = angle - (gesture.aim ?? angle)
    gesture.aim = angle
    gesture.degrees += THREE.MathUtils.radToDeg(Math.atan2(Math.sin(step), Math.cos(step)))
    applyTurn(gesture)
  }

  function move(event: PointerEvent) {
    if (!gesture) return

    gesture.travel += Math.hypot(event.movementX, event.movementY)
    gesture.pointer = { x: event.clientX, y: event.clientY }
    gesture.snap = !event.ctrlKey
    if (gesture.travel < DRAG_START) return

    if (gesture.mode === 'move') slideOrMove(gesture)
    else if (gesture.mode === 'lift') lift(gesture, event)
    else turn(gesture, event)
    changed()
  }

  function finish() {
    if (!gesture) return
    if (gesture.fromHandle && !gesture.held && gesture.travel < DRAG_START) {
      gesture.held = true
      changed()
      return
    }

    const done = gesture
    gesture = null
    changed()
    if (done.travel < DRAG_START) return

    onArranged(Object.fromEntries(done.starts.map(({ piece }) => [pieces.nameOf(piece)!, placementOf(piece)])))
  }

  function putBack() {
    for (const { piece, from } of gesture?.starts ?? []) put(piece, from)
    gesture = null
    changed()
  }

  function cancel(event: KeyboardEvent) {
    if (!gesture || event.key !== 'Escape') return
    event.stopPropagation()
    putBack()
  }

  function snap(event: KeyboardEvent) {
    if (event.key !== 'Control' || !gesture) return

    gesture.snap = event.type === 'keyup'
    if (gesture.travel < DRAG_START) return

    if (gesture.mode === 'turn') applyTurn(gesture)
    else if (gesture.mode === 'move') slideOrMove(gesture)
    changed()
  }

  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', finish)
  window.addEventListener('keydown', cancel, true)
  window.addEventListener('keydown', snap)
  window.addEventListener('keyup', snap)

  function wallsFrom(box: THREE.Box3) {
    const walls = pieces.surfaces(pieces.isSolidWall)
    const height = Math.min(box.min.y + RAY_HEIGHT, box.max.y)
    const centre = box.getCenter(new THREE.Vector3())
    const ray = new THREE.Raycaster()
    ray.far = WALL_REACH

    const sides: [THREE.Vector3, THREE.Vector3][] = [
      [new THREE.Vector3(box.max.x, height, centre.z), new THREE.Vector3(1, 0, 0)],
      [new THREE.Vector3(box.min.x, height, centre.z), new THREE.Vector3(-1, 0, 0)],
      [new THREE.Vector3(centre.x, height, box.max.z), new THREE.Vector3(0, 0, 1)],
      [new THREE.Vector3(centre.x, height, box.min.z), new THREE.Vector3(0, 0, -1)],
    ]

    return sides.flatMap(([from, direction]) => {
      ray.set(from, direction)
      const hit = ray.intersectObjects(walls, false)[0]
      return hit ? [{ from: tuple(from), to: tuple(hit.point), length: hit.distance }] : []
    })
  }

  function turning(): Guides['turn'] {
    if (gesture?.mode !== 'turn' || gesture.aim === null) return null

    const { pointer, starts, snap } = gesture
    const degrees = turned(gesture)
    return { ...pointer, degrees: snap ? placement(starts[0].from.at, starts[0].from.turn + degrees).turn : degrees, snapped: snap }
  }

  function height(): Guides['height'] {
    if (!gesture || gesture.travel < DRAG_START) return null
    if (gesture.mode !== 'lift' && (!gesture.slide || !gesture.hung || gesture.fromHandle || gesture.mode === 'turn')) return null
    return { ...gesture.pointer, above: boxAround(selected).min.y - gesture.storey.line }
  }

  function measure(): Guides | null {
    if (!selected.length) return null

    const shown = selected.filter(isShown)
    if (!shown.length) return null

    const around = boxAround(shown)
    return {
      distances: wallsFrom(around),
      ghosts: gesture && gesture.travel >= DRAG_START ? gesture.ghosts : [],
      turn: turning(),
      height: height(),
      handles: gesture ? null : { centre: tuple(around.getCenter(new THREE.Vector3())), corners: cornersOf(around), plane: isFlat() ? 'map' : isHung() ? 'wall' : 'floor', lifts: !isFlat() && selected.every(hangs) },
      doing: gesture && (gesture.held || gesture.travel >= DRAG_START)
        ? { action: gesture.mode, plane: isFlat() ? 'map' : gesture.slide && gesture.hung ? 'wall' : 'floor', fromHandle: gesture.fromHandle, held: gesture.held, atWall: gesture.atWall }
        : null,
    }
  }

  function guides() {
    if (cached.version !== version) cached = { version, guides: measure() }
    return cached.guides
  }

  function beside() {
    const box = boxAround(selected)
    const size = box.getSize(new THREE.Vector3())
    const walls = wallsFrom(box)
    const others = pieces.surfaces(mesh => {
      const piece = pieces.pieceOf(mesh)
      return piece !== null && !selected.includes(piece)
    }).map(mesh => new THREE.Box3().setFromObject(mesh)).filter(other => other.max.y - other.min.y > GAP)

    const across = [new THREE.Vector3(size.x + GAP, 0, 0), new THREE.Vector3(-size.x - GAP, 0, 0)]
    const along = [new THREE.Vector3(0, 0, size.z + GAP), new THREE.Vector3(0, 0, -size.z - GAP)]
    const onWall = selected.every(piece => heldBy(piece) === 'wall')
    const nearest = onWall ? size.x > size.z ? across : along : [...across, ...along]
    const steps = [1, 2, 3, 4].flatMap(times => nearest.map(step => step.clone().multiplyScalar(times)))
    const outside = (step: THREE.Vector3) => pushInto(plot(), box.clone().translate(step))
    const hasRoom = (step: THREE.Vector3) => outside(step).lengthSq() === 0 && walls.every(({ from, to, length }) => {
      const towards = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).dot(step) > 0
      return !towards || length > step.length()
    })
    const isClear = (step: THREE.Vector3) => !others.some(other => other.intersectsBox(box.clone().translate(step)))

    const best = steps.find(step => hasRoom(step) && isClear(step)) ?? steps.find(hasRoom) ?? steps[0]
    return best.add(outside(best))
  }

  return {
    select,
    claims,
    takeHandle,
    movable: () => editable ? selected : [],
    isHolding: () => gesture?.held === true,
    grabs: (clientX: number, clientY: number) => grip(clientX, clientY) !== null,
    guides,
    beside,
    putBack,
    refresh() {
      selected = selected.filter(pieces.isStanding)
      changed()
    },
    setEditable(next: boolean) {
      editable = next
      if (!next) putBack()
    },
    dispose() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('keydown', cancel, true)
      window.removeEventListener('keydown', snap)
      window.removeEventListener('keyup', snap)
    },
  }
}
