import * as THREE from 'three'
import { pointerOf } from '../dom'
import type { Placement } from '../studio/layout'
import { boxAround, footOf, measuredBox, pushInto, undersideOf } from './bounds'
import { hangs, heldBy } from './held'
import { againstWall, createHold, GAP, type Hold } from './hold'
import { isRoof, levelOf, storeyAt, type Storey } from './levels'
import { placementOf, put, type Pieces } from './pieces'
import { inBackdrop } from './types'
import { isCutAway } from './walls'

type Options = {
  canvas: HTMLCanvasElement
  camera: () => THREE.Camera
  pieces: Pieces
  storeys: () => Storey[]
}

type Spot = Pick<Placement, 'at' | 'turn'>

export type Rest = () => number

const DOWN = new THREE.Vector3(0, -1, 0)
const UP = new THREE.Vector3(0, 1, 0)
const FLAT_ENOUGH = 0.7
const RUG = 0.05
const SUNK = 0.05
const STEP = 0.5
const EYE_HEIGHT = 1.5
const FARTHEST = 40
const SKY = 50
const UNDER_THE_NEXT = 0.01
const UNDERFOOT = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]

function normalOf(hit: THREE.Intersection) {
  return (hit.face?.normal ?? UP).clone().transformDirection(hit.object.matrixWorld)
}

const materialsOf = (mesh: THREE.Mesh) => [mesh.material].flat()

const isLeafy = (mesh: THREE.Mesh) => materialsOf(mesh).some(({ alphaTest }) => alphaTest > 0)

const seeThrough = (mesh: THREE.Mesh) => materialsOf(mesh).some(({ transparent }) => transparent)

export const between = ({ line, to }: Storey, { min }: THREE.Box3, at: number) => Math.max(line - min.y, Math.min(to - UNDER_THE_NEXT - Math.max(0, min.y), at))

export function settle(piece: THREE.Object3D, rest: Rest) {
  const { at: [x, , z], turn } = placementOf(piece)
  put(piece, { at: [x, rest(), z], turn })
}

export function keepIn(plot: THREE.Box3, pieces: THREE.Object3D[]) {
  const push = pushInto(plot, boxAround(pieces))
  if (push.lengthSq() === 0) return

  for (const piece of pieces) {
    const { at: [x, y, z], turn } = placementOf(piece)
    put(piece, { at: [x + push.x, y, z + push.z], turn })
  }
}

export function createLanding({ canvas, camera, pieces, storeys }: Options) {
  function rayAt(clientX: number, clientY: number) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, clientX, clientY), camera())
    return ray
  }

  const storeyOf = (piece: THREE.Object3D) => storeyAt(storeys(), footOf(piece))

  const surfacesAround = (piece: THREE.Object3D, { level }: Storey) =>
    pieces.surfaces(mesh => pieces.pieceOf(mesh) !== piece && !inBackdrop(mesh) && !isRoof(mesh) && (levelOf(mesh) ?? level) <= level)

  function onWall(ray: THREE.Raycaster, surfaces: THREE.Object3D[], { from }: Storey) {
    const hit = ray.intersectObjects(surfaces, false).find(({ object, point }) => point.y >= from && !isCutAway(object, point))
    if (!hit) return null

    const normal = normalOf(hit)
    if (Math.abs(normal.y) > 1 - FLAT_ENOUGH) return null
    if (normal.dot(ray.ray.direction) > 0) normal.negate()
    return { point: hit.point, distance: hit.distance, normal: normal.setY(0).normalize() }
  }

  function hanging(piece: THREE.Object3D, storey: Storey, wall: NonNullable<ReturnType<typeof onWall>>, height: number, aside = 0): Spot {
    const along = new THREE.Vector3().crossVectors(UP, wall.normal)
    return againstWall(piece, wall.point.clone().addScaledVector(along, aside).setY(between(storey, measuredBox(piece), height)), wall.normal)
  }

  function slide(piece: THREE.Object3D, clientX: number, clientY: number) {
    const storey = storeyOf(piece)
    const walls = surfacesAround(piece, storey).filter(pieces.isWall)
    const start = onWall(rayAt(clientX, clientY), walls, storey)
    if (!start) return null

    const offset = new THREE.Vector3(...placementOf(piece).at).sub(start.point)
    const aside = offset.dot(new THREE.Vector3().crossVectors(UP, start.normal))

    return (x: number, y: number) => {
      const wall = onWall(rayAt(x, y), walls, storey)
      return wall && hanging(piece, storey, wall, wall.point.y + offset.y, aside)
    }
  }

  function shift(piece: THREE.Object3D, clientX: number, clientY: number) {
    const { at: [x, y, z] } = placementOf(piece)
    const { lift } = footingOf(piece, surfaceUnder(piece, storeyOf(piece)))
    const land = dropping(piece, storeyOf(piece), lift)
    const { left, top, width, height } = canvas.getBoundingClientRect()
    const foot = new THREE.Vector3(x, y - lift, z).project(camera())
    const right = left + (foot.x + 1) / 2 * width - clientX
    const down = top + (1 - foot.y) / 2 * height - clientY
    return (x: number, y: number) => land(x + right, y + down)
  }

  function standsOn(piece: THREE.Object3D, { line, from, to }: Storey) {
    const anywhere = heldBy(piece) === 'surface'
    const low = new Map<THREE.Object3D, boolean>()

    const isLow = (other: THREE.Object3D) => {
      if (!low.has(other)) low.set(other, measuredBox(other).max.y < RUG)
      return low.get(other)!
    }

    return (hit: THREE.Intersection) => {
      const mesh = hit.object as THREE.Mesh
      const other = pieces.pieceOf(mesh)
      const { y } = hit.point
      if (y < from || y >= to || isCutAway(mesh, hit.point) || isLeafy(mesh) || (seeThrough(mesh) && !other)) return false
      if (Math.abs(normalOf(hit).y) < FLAT_ENOUGH) return false
      return anywhere || (y <= line + STEP && (!other || isLow(other)))
    }
  }

  function surfaceUnder(piece: THREE.Object3D, storey: Storey) {
    const surfaces = surfacesAround(piece, storey)
    const holds = standsOn(piece, storey)

    return (near: number) => {
      const box = boxAround([piece])
      const { x, z } = box.getCenter(new THREE.Vector3())
      const reach = box.getSize(new THREE.Vector3()).divideScalar(4)
      const ledges = UNDERFOOT
        .flatMap(([right, back]) => new THREE.Raycaster(new THREE.Vector3(x + right * reach.x, SKY, z + back * reach.z), DOWN)
          .intersectObjects(surfaces, false)
          .filter(({ object }) => (right === 0 && back === 0) || !pieces.pieceOf(object)))
        .filter(holds)
        .map(({ point }) => point.y)

      if (!ledges.length) return storey.line
      if (heldBy(piece) === 'floor') return Math.max(...ledges)
      return ledges.reduce((one, other) => Math.abs(other - near) < Math.abs(one - near) ? other : one)
    }
  }

  function footingOf(piece: THREE.Object3D, surface: ReturnType<typeof surfaceUnder>) {
    const { at: [, origin] } = placementOf(piece)
    const touches = (height: number) => Math.abs(height - surface(height)) <= SUNK
    const foot = !touches(origin) && touches(undersideOf(piece)) ? undersideOf(piece) : origin
    return { foot, lift: origin - foot + (touches(foot) ? Math.max(0, foot - surface(foot)) : 0) }
  }

  function resting(piece: THREE.Object3D): Rest {
    const surface = surfaceUnder(piece, storeyOf(piece))
    const { foot, lift } = footingOf(piece, surface)
    return () => surface(foot) + lift
  }

  function dropping(piece: THREE.Object3D, storey: Storey, lift = 0) {
    const surfaces = surfacesAround(piece, storey)
    const walls = surfaces.filter(pieces.isWall)
    const { at: [, stands], turn } = placementOf(piece)
    const box = measuredBox(piece)
    const hung = hangs(piece)
    const holds = standsOn(piece, storey)
    const reach = boxAround([piece]).getSize(new THREE.Vector3())
    const flat = (camera() as THREE.OrthographicCamera).isOrthographicCamera === true

    const above = stands - storeyOf(piece).line
    const waits = heldBy(piece) === 'wall' && above + box.min.y < RUG
    const height = between(storey, box, storey.line + (waits ? EYE_HEIGHT - (box.min.y + box.max.y) / 2 : above))

    const pointed = (ray: THREE.Raycaster) => ray.intersectObjects(surfaces, false).find(holds)?.point ?? null

    function gridUnder({ ray }: THREE.Raycaster) {
      const point = ray.intersectPlane(new THREE.Plane(UP, -storey.line), new THREE.Vector3())
      return point && (flat || Math.hypot(point.x - ray.origin.x, point.z - ray.origin.z) <= FARTHEST) ? point : null
    }

    return (clientX: number, clientY: number): Spot | null => {
      const ray = rayAt(clientX, clientY)
      const wall = onWall(ray, walls, storey)
      if (wall && heldBy(piece) === 'wall') return hanging(piece, storey, wall, height)

      let point = pointed(ray)
      if (wall && (!point || point.distanceTo(ray.ray.origin) > wall.distance)) {
        ray.set(wall.point.clone().addScaledVector(wall.normal, Math.max(reach.x, reach.z) / 2 + GAP), DOWN)
        point = pointed(ray)
      }

      point ??= gridUnder(ray)
      return point && { at: [point.x, hung ? height : point.y + lift, point.z], turn }
    }
  }

  return { storeyOf, surfaceUnder, resting, slide, shift, dropping, rayAt }
}

export type Landing = ReturnType<typeof createLanding>

type CarryOptions = {
  canvas: HTMLCanvasElement
  pieces: Pieces
  landing: Landing
  storey: () => Storey
  plot: () => THREE.Box3
  invalidate: () => void
}

export function createCarry({ canvas, pieces, landing, storey, plot, invalidate }: CarryOptions) {
  let end: ((dropped: boolean) => void) | null = null
  let carried: THREE.Object3D | null = null

  function carry(piece: THREE.Object3D, home: THREE.Object3D, onEnd: (spot: Spot | null) => void) {
    end?.(false)

    const floor = storey()
    piece.userData.level = floor.level
    piece.visible = true

    let land: ReturnType<Landing['dropping']> | null = null
    let hold: Hold | null = null
    let surface: ReturnType<Landing['surfaceUnder']> | null = null
    let spot: Spot | null = null

    const move = (event: PointerEvent) => {
      land ??= landing.dropping(piece, floor)
      surface ??= heldBy(piece) === 'floor' ? landing.surfaceUnder(piece, floor) : null
      hold ??= createHold(pieces, [piece], Infinity)
      spot = event.target === canvas ? land(event.clientX, event.clientY) : null
      if (spot) {
        home.add(piece)
        put(piece, spot)
        if (!event.ctrlKey) hold.settle(heldBy(piece) === 'wall')
        keepIn(plot(), [piece])
        if (surface) settle(piece, () => surface!(floor.line))
        spot = placementOf(piece)
      } else {
        piece.removeFromParent()
      }
      carried = spot && piece
      invalidate()
    }

    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      end?.(false)
    }

    const drop = () => end?.(true)
    const giveUp = () => end?.(false)

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', giveUp)
    window.addEventListener('keydown', cancel, true)

    end = dropped => {
      end = null
      carried = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', giveUp)
      window.removeEventListener('keydown', cancel, true)
      piece.removeFromParent()
      invalidate()
      onEnd(dropped ? spot : null)
    }
  }

  return { carry, carried: () => carried, dispose: () => end?.(false) }
}
