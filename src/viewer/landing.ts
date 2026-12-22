import * as THREE from 'three'
import { pointerOf } from '../dom'
import type { Placement } from '../studio/layout'
import { boxAround, measuredBox } from './bounds'
import { againstWall, createHold, GAP, type Hold } from './hold'
import { floorOf, levelOf } from './levels'
import { placementOf, put, tuple, type Pieces } from './pieces'
import { isCutAway } from './walls'

type Options = {
  canvas: HTMLCanvasElement
  camera: () => THREE.Camera
  pieces: Pieces
}

type Spot = Pick<Placement, 'at' | 'turn'> & { level: number }

const DOWN = new THREE.Vector3(0, -1, 0)
const UP = new THREE.Vector3(0, 1, 0)
const THIN = 0.15
const HANGS_ABOVE = 0.9
const FLAT_ENOUGH = 0.7
const RUG = 0.05
const TABLETOP = { across: 0.6, tall: 0.7 }
const FARTHEST = 40
const SKY = 50

function normalOf(hit: THREE.Intersection) {
  return (hit.face?.normal ?? UP).clone().transformDirection(hit.object.matrixWorld)
}

const isWall = (mesh: THREE.Mesh) => mesh.userData.wall === true

const seeThrough = (mesh: THREE.Mesh) => [mesh.material].flat().some(material => material.transparent || material.alphaTest > 0)

export function createLanding({ canvas, camera, pieces }: Options) {
  function rayAt(clientX: number, clientY: number) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(pointerOf(canvas, clientX, clientY), camera())
    return ray
  }

  const floorUnder = (piece: THREE.Object3D) => floorOf(pieces.root(), levelOf(piece) ?? 0) ?? 0

  function hangs(piece: THREE.Object3D) {
    const box = measuredBox(piece)
    const { x: across, z: deep } = box.getSize(new THREE.Vector3())
    return deep < THIN && deep * 2 <= across && placementOf(piece).at[1] + box.min.y - floorUnder(piece) > HANGS_ABOVE
  }

  function ledgesUnder(piece: THREE.Object3D) {
    const { x, z } = boxAround([piece]).getCenter(new THREE.Vector3())
    return new THREE.Raycaster(new THREE.Vector3(x, SKY, z), DOWN)
      .intersectObjects(pieces.surfaces(mesh => pieces.pieceOf(mesh) !== piece), false)
      .filter(hit => normalOf(hit).y > FLAT_ENOUGH)
      .map(({ point }) => point.y)
  }

  function onWall(ray: THREE.Raycaster, surfaces: THREE.Object3D[]) {
    const hit = ray.intersectObjects(surfaces, false).find(({ object, point }) => !isCutAway(object, point))
    if (!hit) return null

    const normal = normalOf(hit)
    if (Math.abs(normal.y) > 1 - FLAT_ENOUGH) return null
    if (normal.dot(ray.ray.direction) > 0) normal.negate()
    return { point: hit.point, distance: hit.distance, normal: normal.setY(0).normalize(), level: levelOf(hit.object) }
  }

  function hanging(piece: THREE.Object3D, wall: NonNullable<ReturnType<typeof onWall>>, height: number, aside = 0): Spot {
    const along = new THREE.Vector3().crossVectors(UP, wall.normal)
    return { ...againstWall(piece, wall.point.clone().addScaledVector(along, aside).setY(height), wall.normal), level: wall.level ?? 0 }
  }

  function slide(piece: THREE.Object3D, clientX: number, clientY: number) {
    const walls = pieces.surfaces(isWall)
    const start = onWall(rayAt(clientX, clientY), walls)
    if (!start) return null

    const offset = new THREE.Vector3(...placementOf(piece).at).sub(start.point)
    const aside = offset.dot(new THREE.Vector3().crossVectors(UP, start.normal))

    return (x: number, y: number) => {
      const wall = onWall(rayAt(x, y), walls)
      return wall && hanging(piece, wall, wall.point.y + offset.y, aside)
    }
  }

  function standsOn(piece: THREE.Object3D) {
    const box = measuredBox(piece)
    const { x, z } = box.getSize(new THREE.Vector3())
    const small = Math.max(x, z) <= TABLETOP.across && box.max.y <= TABLETOP.tall && box.min.y < RUG
    const low = new Map<THREE.Object3D, boolean>()

    const isLow = (other: THREE.Object3D) => {
      if (!low.has(other)) low.set(other, measuredBox(other).max.y < RUG)
      return low.get(other)!
    }

    return (hit: THREE.Intersection) => {
      if (isCutAway(hit.object, hit.point) || seeThrough(hit.object as THREE.Mesh) || Math.abs(normalOf(hit).y) < FLAT_ENOUGH) return false
      const other = pieces.pieceOf(hit.object)
      return !other || small || isLow(other)
    }
  }

  function dropping(piece: THREE.Object3D) {
    const surfaces = pieces.surfaces()
    const walls = surfaces.filter(isWall)
    const { at: [, height], turn } = placementOf(piece)
    const hung = hangs(piece)
    const holds = standsOn(piece)
    const reach = boxAround([piece]).getSize(new THREE.Vector3())
    const flat = (camera() as THREE.OrthographicCamera).isOrthographicCamera === true

    const surfaceUnder = (ray: THREE.Raycaster) => ray.intersectObjects(surfaces, false).find(holds)

    function bareFloor(ray: THREE.Raycaster): Spot | null {
      const point = ray.ray.intersectPlane(new THREE.Plane(UP, 0), new THREE.Vector3())
      if (!point || (!flat && Math.hypot(point.x - ray.ray.origin.x, point.z - ray.ray.origin.z) > FARTHEST)) return null
      return { at: tuple(point), turn, level: 0 }
    }

    return (clientX: number, clientY: number): Spot | null => {
      const ray = rayAt(clientX, clientY)
      const wall = onWall(ray, walls)
      if (wall && hung) return hanging(piece, wall, height)

      let hit = surfaceUnder(ray)
      if (wall && (!hit || hit.distance > wall.distance)) {
        ray.set(wall.point.clone().addScaledVector(wall.normal, Math.max(reach.x, reach.z) / 2 + GAP), DOWN)
        hit = surfaceUnder(ray)
      }

      if (!hit) return bareFloor(ray)
      return { at: [hit.point.x, hung ? height : hit.point.y, hit.point.z], turn, level: levelOf(hit.object) ?? 0 }
    }
  }

  return { hangs, floorUnder, ledgesUnder, slide, dropping, rayAt }
}

export type Landing = ReturnType<typeof createLanding>

type CarryOptions = {
  canvas: HTMLCanvasElement
  pieces: Pieces
  landing: Landing
  invalidate: () => void
}

export function createCarry({ canvas, pieces, landing, invalidate }: CarryOptions) {
  let end: ((dropped: boolean) => void) | null = null
  let carried: THREE.Object3D | null = null

  function carry(piece: THREE.Object3D, home: THREE.Object3D, onEnd: (spot: Spot | null) => void) {
    end?.(false)

    delete piece.userData.level

    let land: ReturnType<Landing['dropping']> | null = null
    let hold: Hold | null = null
    let hung = false
    let spot: Spot | null = null

    const move = (event: PointerEvent) => {
      if (!land) hung = landing.hangs(piece)
      land ??= landing.dropping(piece)
      hold ??= createHold(pieces, [piece], Infinity)
      spot = event.target === canvas ? land(event.clientX, event.clientY) : null
      if (spot) {
        home.add(piece)
        put(piece, spot)
        if (!event.ctrlKey) hold.settle(hung)
        spot = { ...spot, ...placementOf(piece) }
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
