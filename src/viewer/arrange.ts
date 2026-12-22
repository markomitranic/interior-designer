import * as THREE from 'three'
import { pointerOf } from '../dom'
import { placement, type Layout, type Placement } from '../studio/layout'
import { inBackdrop, isShown, ownBox } from './bounds'

export type Guides = {
  distances: { from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, length: number }[]
  ghosts: THREE.Vector3Tuple[][]
  turn: { x: number, y: number, degrees: number, snapped: boolean } | null
}

type Start = { piece: THREE.Object3D, from: Placement }

type Gesture = {
  mode: 'move' | 'turn'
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
  invalidate: () => void
  onArranged: (placements: Record<string, Placement>) => void
}

const UP = new THREE.Vector3(0, 1, 0)
const DRAG_START = 3
const STILL_RADIUS = 14
const WALL_REACH = 15
const RAY_HEIGHT = 0.3
const SNAP = 15

const tuple = ({ x, y, z }: THREE.Vector3): THREE.Vector3Tuple => [x, y, z]

const yawOf = (object: THREE.Object3D) =>
  new THREE.Euler().setFromQuaternion(object.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y

const angleOf = (point: THREE.Vector3, pivot: THREE.Vector3) => Math.atan2(-(point.z - pivot.z), point.x - pivot.x)

function put(object: THREE.Object3D, { at, turn }: Placement) {
  const parent = object.parent
  parent?.updateWorldMatrix(true, false)

  const local = new THREE.Vector3(...at)
  if (parent) parent.worldToLocal(local)

  object.position.copy(local)
  object.rotation.y = THREE.MathUtils.degToRad(turn) - (parent ? yawOf(parent) : 0)
  object.updateMatrixWorld(true)
}

function placementOf(object: THREE.Object3D) {
  object.updateWorldMatrix(true, false)
  return placement(tuple(object.getWorldPosition(new THREE.Vector3())), THREE.MathUtils.radToDeg(yawOf(object)))
}

const snapped = (degrees: number) => Math.round(degrees / SNAP) * SNAP

function footprint(object: THREE.Object3D): THREE.Vector3Tuple[] {
  const box = ownBox(object)
  if (box.isEmpty()) return []

  const corners = [[box.min.x, box.min.z], [box.max.x, box.min.z], [box.max.x, box.max.z], [box.min.x, box.max.z]]
  return corners.map(([x, z]) => tuple(new THREE.Vector3(x, box.min.y, z).applyMatrix4(object.matrixWorld)))
}

function boundsOf(pieces: THREE.Object3D[]) {
  const box = new THREE.Box3()
  for (const piece of pieces) box.union(new THREE.Box3().setFromObject(piece))
  return box
}

export function createArrange({ canvas, camera, invalidate, onArranged }: Options) {
  let pieces = new Map<THREE.Object3D, string>()
  let walls: THREE.Mesh[] = []
  let selected: THREE.Object3D[] = []
  let gesture: Gesture | null = null
  let editable = true
  let version = 0
  let cached: { version: number, guides: Guides | null } = { version: -1, guides: null }

  const changed = () => {
    version++
    invalidate()
  }

  const isPlan = () => (camera() as THREE.OrthographicCamera).isOrthographicCamera === true

  function arrange(model: THREE.Object3D, layout: Layout) {
    const found = new Map<THREE.Object3D, string>()
    const missing: string[] = []

    for (const [name, place] of Object.entries(layout.objects)) {
      const object = model.getObjectByName(name)
      if (!object) {
        missing.push(name)
        continue
      }

      put(object, place)
      found.set(object, name)
    }

    walls = []
    model.traverse(node => {
      if ((node as THREE.Mesh).isMesh && node.userData.wall === true && node.userData.solid === true && !inBackdrop(node)) walls.push(node as THREE.Mesh)
    })

    pieces = found
    selected = selected.filter(piece => found.has(piece))
    changed()
    return missing
  }

  function pieceOf(object: THREE.Object3D | null) {
    for (let current = object; current; current = current.parent) {
      if (pieces.has(current)) return current
    }

    return null
  }

  function select(objects: THREE.Object3D[]) {
    selected = objects.filter(object => pieces.has(object))
    changed()
  }

  function grabs(clientX: number, clientY: number) {
    if (!editable || !isPlan() || !selected.length) return false

    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, clientX, clientY), camera())
    return ray.intersectObjects(selected.filter(isShown), true).some(hit => isShown(hit.object))
  }

  function ground(clientX: number, clientY: number, height: number) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, clientX, clientY), camera())
    return ray.ray.intersectPlane(new THREE.Plane(UP, -height), new THREE.Vector3())
  }

  function fromPivot(pivot: THREE.Vector3, clientX: number, clientY: number) {
    const centre = pivot.clone().project(camera())
    const onScreen = pointerOf(canvas, clientX, clientY)
    return Math.hypot((onScreen.x - centre.x) * canvas.clientWidth / 2, (onScreen.y - centre.y) * canvas.clientHeight / 2)
  }

  function claims(event: PointerEvent) {
    if (event.pointerType === 'touch' || (event.button !== 0 && event.button !== 2)) return false
    if (!grabs(event.clientX, event.clientY)) return false

    const box = boundsOf(selected)
    const grabbed = ground(event.clientX, event.clientY, box.min.y)
    if (!grabbed) return false

    const pivot = box.getCenter(new THREE.Vector3()).setY(box.min.y)
    gesture = {
      mode: event.button === 2 || event.altKey ? 'turn' : 'move',
      starts: selected.map(piece => ({ piece, from: placementOf(piece) })),
      ghosts: selected.map(footprint),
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

  function move(event: PointerEvent) {
    if (!gesture) return

    gesture.travel += Math.hypot(event.movementX, event.movementY)
    gesture.pointer = { x: event.clientX, y: event.clientY }
    gesture.snap = event.shiftKey
    if (gesture.travel < DRAG_START) return

    const point = ground(event.clientX, event.clientY, gesture.grabbed.y)
    if (!point) return

    if (gesture.mode === 'move') {
      const step = point.clone().sub(gesture.grabbed)
      for (const { piece, from } of gesture.starts) put(piece, { at: [from.at[0] + step.x, from.at[1], from.at[2] + step.z], turn: from.turn })
    } else {
      if (fromPivot(gesture.pivot, event.clientX, event.clientY) < STILL_RADIUS) return

      const angle = angleOf(point, gesture.pivot)
      const step = angle - (gesture.aim ?? angle)
      gesture.aim = angle
      gesture.degrees += THREE.MathUtils.radToDeg(Math.atan2(Math.sin(step), Math.cos(step)))
      applyTurn(gesture)
    }

    changed()
  }

  function finish() {
    if (!gesture) return

    const done = gesture
    gesture = null
    changed()
    if (done.travel < DRAG_START) return

    onArranged(Object.fromEntries(done.starts.map(({ piece }) => [pieces.get(piece)!, placementOf(piece)])))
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
    const height = Math.min(box.min.y + RAY_HEIGHT, box.max.y)
    const centre = box.getCenter(new THREE.Vector3())
    const shown = walls.filter(isShown)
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
      const hit = ray.intersectObjects(shown, false)[0]
      if (!hit) return []

      return [{ from: tuple(from), to: tuple(hit.point), length: hit.distance }]
    })
  }

  function turning(): Guides['turn'] {
    if (gesture?.mode !== 'turn' || gesture.aim === null) return null

    const { pointer, starts, snap } = gesture
    const degrees = turned(gesture)
    return { ...pointer, degrees: snap ? placement(starts[0].from.at, starts[0].from.turn + degrees).turn : degrees, snapped: snap }
  }

  function measure(): Guides | null {
    if (!isPlan() || !selected.length) return null

    const shown = selected.filter(isShown)
    if (!shown.length) return null

    return {
      distances: wallsFrom(boundsOf(shown)),
      ghosts: gesture && gesture.travel >= DRAG_START ? gesture.ghosts : [],
      turn: turning(),
    }
  }

  function guides() {
    if (cached.version !== version) cached = { version, guides: measure() }
    return cached.guides
  }

  return {
    arrange,
    pieceOf,
    select,
    claims,
    grabs,
    guides,
    refresh: changed,
    setEditable(next: boolean) {
      editable = next
      if (!next) gesture = null
    },
    isPiece: (object: THREE.Object3D) => pieces.has(object),
    dispose() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('keydown', cancel, true)
      window.removeEventListener('keydown', snap)
      window.removeEventListener('keyup', snap)
    },
  }
}
