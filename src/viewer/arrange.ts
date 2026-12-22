import * as THREE from 'three'
import { pointerOf } from '../dom'
import { placement, type Placement } from '../studio/layout'
import { boxAround, isShown, ownBox } from './bounds'
import type { Landing } from './landing'
import { placementOf, put, tuple, type Pieces } from './pieces'

export type Guides = {
  distances: { from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, length: number }[]
  ghosts: THREE.Vector3Tuple[][]
  turn: { x: number, y: number, degrees: number, snapped: boolean } | null
}

type Start = { piece: THREE.Object3D, from: Placement }

type Track = (clientX: number, clientY: number) => THREE.Vector3 | null

type Gesture = {
  mode: 'move' | 'turn'
  track: Track
  slide: ReturnType<Landing['slide']>
  starts: Start[]
  ghosts: THREE.Vector3Tuple[][]
  grabbed: THREE.Vector3
  pivot: THREE.Vector3
  aim: number | null
  travel: number
  pointer: { x: number, y: number }
  degrees: number
  snap: boolean
}

type Options = {
  canvas: HTMLCanvasElement
  camera: () => THREE.Camera
  pieces: Pieces
  landing: Landing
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
const DEGREES_PER_PIXEL = 0.5
const GAP = 0.05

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

export function createArrange({ canvas, camera, pieces, landing, hit, invalidate, onArranged }: Options) {
  let selected: THREE.Object3D[] = []
  let gesture: Gesture | null = null
  let editable = true
  let planning = true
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
    if (!editable || !planning || !selected.length) return null

    const found = landing.rayAt(clientX, clientY).intersectObjects(selected.filter(isShown), true).find(({ object }) => isShown(object))
    if (!found || isFlat()) return found?.point ?? null

    const front = pieces.pieceOf(hit(clientX, clientY))
    return front && selected.includes(front) ? found.point : null
  }

  function trackFrom(grabbed: THREE.Vector3, startX: number, startY: number): Track {
    const eye = camera().getWorldPosition(new THREE.Vector3())

    if (isFlat() || Math.abs(eye.y - grabbed.y) > EYE_LEVEL) {
      const plane = new THREE.Plane(UP, -grabbed.y)
      return (clientX, clientY) => {
        const point = landing.rayAt(clientX, clientY).ray.intersectPlane(plane, new THREE.Vector3())
        return point && (isFlat() || point.distanceTo(eye) < FARTHEST) ? point : null
      }
    }

    const perPixel = grabbed.distanceTo(eye) * 2 * Math.tan(THREE.MathUtils.degToRad((camera() as THREE.PerspectiveCamera).fov) / 2) / canvas.clientHeight
    const right = new THREE.Vector3().setFromMatrixColumn(camera().matrixWorld, 0).setY(0).normalize()
    const ahead = new THREE.Vector3().crossVectors(UP, right)
    return (clientX, clientY) => grabbed.clone()
      .addScaledVector(right, (clientX - startX) * perPixel)
      .addScaledVector(ahead, (startY - clientY) * perPixel)
  }

  function fromPivot(pivot: THREE.Vector3, clientX: number, clientY: number) {
    const centre = pivot.clone().project(camera())
    const onScreen = pointerOf(canvas, clientX, clientY)
    return Math.hypot((onScreen.x - centre.x) * canvas.clientWidth / 2, (onScreen.y - centre.y) * canvas.clientHeight / 2)
  }

  function claims(event: PointerEvent) {
    if (event.pointerType === 'touch' || (event.button !== 0 && event.button !== 2)) return false
    const grabbed = grip(event.clientX, event.clientY)
    if (!grabbed) return false

    const box = boxAround(selected)
    const pivot = box.getCenter(new THREE.Vector3()).setY(box.min.y)
    gesture = {
      mode: event.button === 2 || event.altKey ? 'turn' : 'move',
      track: trackFrom(grabbed, event.clientX, event.clientY),
      slide: !isFlat() && selected.length === 1 && landing.hangs(selected[0]) ? landing.slide(selected[0], event.clientX, event.clientY) : null,
      starts: selected.map(piece => ({ piece, from: placementOf(piece) })),
      ghosts: selected.map(piece => outlineOf(piece, landing.hangs(piece))),
      grabbed,
      pivot,
      aim: fromPivot(pivot, event.clientX, event.clientY) < STILL_RADIUS ? null : angleOf(grabbed, pivot),
      travel: 0,
      pointer: { x: event.clientX, y: event.clientY },
      degrees: 0,
      snap: event.shiftKey,
    }

    return true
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
  }

  function slideOrMove({ slide, track, starts, grabbed }: Gesture, { clientX, clientY }: PointerEvent) {
    if (slide) {
      const spot = slide(clientX, clientY)
      if (spot) put(starts[0].piece, spot)
      return
    }

    const point = track(clientX, clientY)
    if (!point) return

    const step = point.sub(grabbed)
    for (const { piece, from } of starts) put(piece, { at: [from.at[0] + step.x, from.at[1], from.at[2] + step.z], turn: from.turn })
  }

  function turn(gesture: Gesture, { clientX, clientY, movementX }: PointerEvent) {
    if (!isFlat()) {
      gesture.degrees += movementX * DEGREES_PER_PIXEL
      applyTurn(gesture)
      return
    }

    const point = gesture.track(clientX, clientY)
    if (!point || fromPivot(gesture.pivot, clientX, clientY) < STILL_RADIUS) return

    const angle = angleOf(point, gesture.pivot)
    const step = angle - (gesture.aim ?? angle)
    gesture.aim = angle
    gesture.degrees += THREE.MathUtils.radToDeg(Math.atan2(Math.sin(step), Math.cos(step)))
    applyTurn(gesture)
  }

  function move(event: PointerEvent) {
    if (!gesture) return

    gesture.travel += Math.hypot(event.movementX, event.movementY)
    gesture.pointer = { x: event.clientX, y: event.clientY }
    gesture.snap = event.shiftKey
    if (gesture.travel < DRAG_START) return

    if (gesture.mode === 'move') slideOrMove(gesture, event)
    else turn(gesture, event)
    changed()
  }

  function finish() {
    if (!gesture) return

    const done = gesture
    gesture = null
    changed()
    if (done.travel < DRAG_START) return

    onArranged(Object.fromEntries(done.starts.map(({ piece }) => [pieces.nameOf(piece)!, placementOf(piece)])))
  }

  function cancel(event: KeyboardEvent) {
    if (!gesture || event.key !== 'Escape') return

    event.stopPropagation()
    for (const { piece, from } of gesture.starts) put(piece, from)
    gesture = null
    changed()
  }

  function snap(event: KeyboardEvent) {
    if (event.key !== 'Shift' || gesture?.mode !== 'turn') return

    gesture.snap = event.type === 'keydown'
    if (gesture.travel < DRAG_START) return

    applyTurn(gesture)
    changed()
  }

  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', finish)
  window.addEventListener('keydown', cancel, true)
  window.addEventListener('keydown', snap)
  window.addEventListener('keyup', snap)

  function wallsFrom(box: THREE.Box3) {
    const walls = pieces.surfaces(({ userData }) => userData.wall === true && userData.solid === true)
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
    if (gesture?.mode !== 'turn' || (isFlat() && gesture.aim === null)) return null

    const { pointer, starts, snap } = gesture
    const degrees = turned(gesture)
    return { ...pointer, degrees: snap ? placement(starts[0].from.at, starts[0].from.turn + degrees).turn : degrees, snapped: snap }
  }

  function measure(): Guides | null {
    if (!planning || !selected.length) return null

    const shown = selected.filter(isShown)
    if (!shown.length) return null

    return {
      distances: wallsFrom(boxAround(shown)),
      ghosts: gesture && gesture.travel >= DRAG_START ? gesture.ghosts : [],
      turn: turning(),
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
    const onWall = selected.every(landing.hangs)
    const nearest = onWall ? size.x > size.z ? across : along : [...across, ...along]
    const steps = [1, 2, 3, 4].flatMap(times => nearest.map(step => step.clone().multiplyScalar(times)))
    const hasRoom = (step: THREE.Vector3) => walls.every(({ from, to, length }) => {
      const towards = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).dot(step) > 0
      return !towards || length > step.length()
    })
    const isClear = (step: THREE.Vector3) => !others.some(other => other.intersectsBox(box.clone().translate(step)))

    return steps.find(step => hasRoom(step) && isClear(step)) ?? steps.find(hasRoom) ?? steps[0]
  }

  return {
    select,
    claims,
    grabs: (clientX: number, clientY: number) => grip(clientX, clientY) !== null,
    guides,
    beside,
    refresh() {
      selected = selected.filter(pieces.isStanding)
      changed()
    },
    setPlanning(next: boolean) {
      planning = next
      gesture = null
      changed()
    },
    setEditable(next: boolean) {
      editable = next
      if (!next) gesture = null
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
