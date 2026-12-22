import * as THREE from 'three'
import { measuredBox, ownBox } from './bounds'
import { placementOf, put, tuple, type Pieces } from './pieces'
import { isInside } from './raycast'

type Face = { normal: THREE.Vector2, along: THREE.Vector2, offset: number, shape: THREE.Triangle }

type Wall = { mesh: THREE.Mesh, faces: Face[] }

type Footprint = { corners: THREE.Vector2[], centre: THREE.Vector2, bottom: number, top: number }

export type Hold = ReturnType<typeof createHold>

export const GAP = 0.004
const SLACK = 0.01
const TINY = 0.0001
const MEANT = 0.05
const UPRIGHT = 0.3
const ROUNDS = 4
const CLINGS = 0.3

const onPlan = ({ x, z }: THREE.Vector3) => new THREE.Vector2(x, z)

function facesOf(mesh: THREE.Mesh): Face[] {
  const { position } = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry).attributes
  mesh.updateWorldMatrix(true, false)

  return Array.from({ length: Math.floor(position.count / 3) }, (_, triangle) => triangle * 3).flatMap(first => {
    const points = [first, first + 1, first + 2].map(at => new THREE.Vector3().fromBufferAttribute(position, at).applyMatrix4(mesh.matrixWorld))
    const facing = new THREE.Triangle().setFromPointsAndIndices(points, 0, 1, 2).getNormal(new THREE.Vector3())
    const normal = onPlan(facing).normalize()
    if (Math.abs(facing.y) >= UPRIGHT || normal.lengthSq() === 0) return []

    const along = new THREE.Vector2(-normal.y, normal.x)
    const [a, b, c] = points.map(point => new THREE.Vector3(onPlan(point).dot(along), point.y, 0))
    return [{ normal, along, offset: onPlan(points[0]).dot(normal), shape: new THREE.Triangle(a, b, c) }]
  })
}

export function againstWall(piece: THREE.Object3D, point: THREE.Vector3, normal: THREE.Vector3) {
  return {
    at: tuple(point.clone().addScaledVector(normal, GAP - measuredBox(piece).min.z)),
    turn: THREE.MathUtils.radToDeg(Math.atan2(normal.x, normal.z)),
  }
}

export function footprintOf(piece: THREE.Object3D): Footprint {
  const { min, max } = ownBox(piece)
  const place = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(piece.matrixWorld)
  const corners = [place(min.x, min.y, min.z), place(max.x, min.y, min.z), place(max.x, min.y, max.z), place(min.x, min.y, max.z)]
  return { corners: corners.map(onPlan), centre: onPlan(place((min.x + max.x) / 2, 0, (min.z + max.z) / 2)), bottom: corners[0].y, top: place(min.x, max.y, min.z).y }
}

const covers = ({ shape }: Face, [left, right]: [number, number], [bottom, top]: [number, number]) =>
  new THREE.Box3(new THREE.Vector3(left, bottom, -1), new THREE.Vector3(right, top, 1)).intersectsTriangle(shape)

const distanceTo = (face: Face, point: THREE.Vector2) => point.dot(face.normal) - face.offset

function depthIn(face: Face, { corners, bottom, top }: Footprint) {
  const depths = corners.map(corner => GAP - distanceTo(face, corner))
  const deepest = Math.max(...depths)
  if (deepest < TINY) return 0

  const behind = corners.flatMap((corner, index) => {
    const next = (index + 1) % corners.length
    const crossing = depths[index] > 0 !== depths[next] > 0
    return [
      ...(depths[index] > 0 ? [corner] : []),
      ...(crossing ? [corner.clone().lerp(corners[next], depths[index] / (depths[index] - depths[next]))] : []),
    ]
  }).map(point => point.dot(face.along))

  const slack = Math.min(SLACK, (top - bottom) / 4)
  return covers(face, [Math.min(...behind) + SLACK, Math.max(...behind) - SLACK], [bottom + slack, top - slack]) ? deepest : 0
}

const shifted = (print: Footprint, by: THREE.Vector2): Footprint =>
  ({ ...print, corners: print.corners.map(corner => corner.clone().add(by)), centre: print.centre.clone().add(by) })

export function createHold(pieces: Pieces, objects: THREE.Object3D[], reach: number) {
  const walls = pieces.surfaces(pieces.isSolidWall).map((mesh): Wall => ({ mesh, faces: facesOf(mesh) }))
  const letThrough = new Set<Wall>()

  const isStuck = ({ mesh }: Wall, { centre, bottom, top }: Footprint) => isInside(mesh, new THREE.Vector3(centre.x, (bottom + top) / 2, centre.y))

  const isIn = (wall: Wall, prints: Footprint[]) => prints.some(print =>
    isStuck(wall, print) || wall.faces.some(face => print.corners.some(corner => distanceTo(face, corner) >= GAP) && depthIn(face, print) > 0))

  function nearestWayOut(wall: Wall, prints: Footprint[], seenFrom: THREE.Vector2[]) {
    return prints
      .flatMap((print, index) => {
        const ways = wall.faces.map(face => ({ wall, face, depth: depthIn(face, print) })).filter(({ depth }) => depth > 0)
        const back = ways.filter(({ face }) => distanceTo(face, seenFrom[index]) > 0)
        return back.length || !isStuck(wall, print) ? back : ways
      })
      .sort((one, other) => one.depth - other.depth)
      .slice(0, 1)
  }

  const centres = () => objects.map(object => footprintOf(object).centre)

  const start = objects.map(footprintOf)
  for (const wall of walls) {
    if (reach === Infinity || !isIn(wall, start)) continue
    const [out] = nearestWayOut(wall, start, centres())
    if (!out || out.depth > MEANT) letThrough.add(wall)
  }

  function keepOut(reach: number, seenFrom: THREE.Vector2[]) {
    const prints = objects.map(footprintOf)
    const push = new THREE.Vector2()
    for (const wall of letThrough) if (!isIn(wall, prints)) letThrough.delete(wall)

    for (let round = 0; round < ROUNDS; round++) {
      const here = prints.map(print => shifted(print, push))
      const ways = walls.flatMap(wall => letThrough.has(wall) ? [] : nearestWayOut(wall, here, seenFrom))
      for (const { wall, depth } of ways) if (depth >= reach) letThrough.add(wall)

      const nearest = ways.filter(({ depth }) => depth < reach).sort((one, other) => one.depth - other.depth).at(0)
      if (!nearest) break
      push.addScaledVector(nearest.face.normal, nearest.depth)
    }
    if (push.lengthSq() === 0) return false

    for (const object of objects) {
      const { at: [x, y, z], turn } = placementOf(object)
      put(object, { at: [x + push.x, y, z + push.y], turn })
    }
    return true
  }

  function cling(seenFrom: THREE.Vector2) {
    const [piece] = objects
    const { centre, bottom, top } = footprintOf(piece)
    const near = (eye: THREE.Vector2) => walls.flatMap(({ faces }) => faces)
      .map(face => ({ face, distance: Math.abs(distanceTo(face, centre)), aside: centre.dot(face.along) }))
      .filter(({ face, distance, aside }) => distance < Math.min(reach, CLINGS) && distanceTo(face, eye) > 0 && covers(face, [aside - SLACK, aside + SLACK], [bottom, top]))
      .sort((one, other) => one.distance - other.distance)
      .at(0)

    const wall = near(seenFrom) ?? near(centre)
    if (!wall) return false

    const at = new THREE.Vector3(...placementOf(piece).at)
    const normal = new THREE.Vector3(wall.face.normal.x, 0, wall.face.normal.y)
    put(piece, againstWall(piece, at.addScaledVector(normal, -distanceTo(wall.face, onPlan(at))), normal))
    return true
  }

  function settle(onWall: boolean, seenFrom = centres()) {
    const clings = onWall && cling(seenFrom[0])
    const pushed = clings ? keepOut(Infinity, centres()) : keepOut(reach, seenFrom)
    return (clings || pushed) && letThrough.size === 0
  }

  return { settle }
}
