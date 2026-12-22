import * as THREE from 'three'
import { footprintOf } from './hold'
import type { Pieces } from './pieces'
import { bends, treeOf } from './raycast'
import { metresPerPixel } from './scale'
import { isCutAway } from './walls'

type Hit = Pick<THREE.Intersection, 'object' | 'point' | 'instanceId'>

type Edge = { object: THREE.Object3D, line: THREE.Line3, handicap: number, reaches: (point: THREE.Vector3) => boolean, pixels: number, nearest: THREE.Vector3 }

export type Caught = { kind: 'corner' | 'edge', point: THREE.Vector3, object: THREE.Object3D }

type Options = {
  canvas: HTMLCanvasElement
  camera: THREE.Camera
  pieces: Pieces
  cast: (clientX: number, clientY: number) => Hit | null
}

const CORNER_PIXELS = 12
const EDGE_PIXELS = 8
const BESIDE_PIXELS = 3
const CREASE = 30
const MOST_TRIANGLES = 50_000
const MOST_EDGES = 60
const MOST_LOOKS = 12
const MEETS = 0.005
const PARALLEL = 0.8
const ROUNDED = 0.02
const BEHIND = 0.03
const PIXELS_PER_DEPTH = 0.1
const DETAIL_PIXELS = 6

const around = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const ring = [...around, [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]

const always = () => true

const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry()).attributes.position as THREE.BufferAttribute

const creases = new WeakMap<THREE.BufferGeometry, THREE.BufferAttribute | null>()

function creasesOf(geometry: THREE.BufferGeometry) {
  const known = creases.get(geometry)
  if (known !== undefined) return known

  const triangles = (geometry.index?.count ?? geometry.attributes.position.count) / 3
  const found = triangles > MOST_TRIANGLES ? null : new THREE.EdgesGeometry(geometry, CREASE).attributes.position as THREE.BufferAttribute
  creases.set(geometry, found)
  return found
}

function placeOf({ object, instanceId }: Hit) {
  const place = object.matrixWorld.clone()
  if (instanceId === undefined) return place

  const own = new THREE.Matrix4()
  ;(object as THREE.InstancedMesh).getMatrixAt(instanceId, own)
  return place.multiply(own)
}

function linesOf(position: THREE.BufferAttribute, place: THREE.Matrix4) {
  const end = (index: number) => new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(place)
  return Array.from({ length: position.count / 2 }, (_, index) => new THREE.Line3(end(index * 2), end(index * 2 + 1)))
}

function linesAlong(hit: Hit) {
  const mesh = hit.object as THREE.Mesh
  if (!mesh.isMesh || !mesh.geometry.attributes.position || bends(mesh)) return []

  const { geometry } = mesh
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const place = placeOf(hit)
  const ownSize = new THREE.Matrix4().compose(box.getCenter(new THREE.Vector3()), new THREE.Quaternion(), box.getSize(new THREE.Vector3()))
  const sharp = creasesOf(geometry)

  function reaches(point: THREE.Vector3) {
    const closest = treeOf(geometry).closestPointToPoint(point.clone().applyMatrix4(place.clone().invert()))
    return closest !== null && closest.point.applyMatrix4(place).distanceTo(point) < ROUNDED
  }

  return [
    ...(sharp ? linesOf(sharp, place) : []).map(line => ({ line, reaches: always })),
    ...linesOf(boxEdges, place.clone().multiply(ownSize)).map(line => ({ line, reaches })),
  ]
}

function footprintLines(piece: THREE.Object3D, height: number) {
  const points = footprintOf(piece).corners.map(({ x, y }) => new THREE.Vector3(x, height, y))
  return points.map((point, index) => new THREE.Line3(point, points[(index + 1) % points.length]))
}

const directionOf = (line: THREE.Line3) => line.delta(new THREE.Vector3()).normalize()

function meetingOf(one: Edge, other: Edge) {
  if (Math.abs(directionOf(one.line).dot(directionOf(other.line))) > PARALLEL) return null

  const point = new THREE.Vector3()
  return one.line.distanceSqToLine3(other.line, point, new THREE.Vector3()) < MEETS ** 2 ? point : null
}

export function snapTo(clientX: number, clientY: number, { canvas, camera, pieces, cast }: Options): Caught | null {
  const flat = camera instanceof THREE.OrthographicCamera
  const { left, top, width, height } = canvas.getBoundingClientRect()
  const raycaster = new THREE.Raycaster()
  raycaster.setFromCamera(new THREE.Vector2((clientX - left) / width * 2 - 1, 1 - (clientY - top) / height * 2), camera)
  const { ray } = raycaster

  const pixelsTo = (point: THREE.Vector3) => ray.distanceToPoint(point) / metresPerPixel(camera, canvas, point)
  const depthOf = (point: THREE.Vector3) => -point.clone().applyMatrix4(camera.matrixWorldInverse).z

  const rankOf = (point: THREE.Vector3, handicap: number) => pixelsTo(point) + depthOf(point) * PIXELS_PER_DEPTH + handicap

  function isSeen(point: THREE.Vector3) {
    const seen = point.clone().project(camera)
    const x = left + (seen.x + 1) / 2 * width
    const y = top + (1 - seen.y) / 2 * height
    return around.some(([right, down]) => {
      const hit = cast(x + right * BESIDE_PIXELS, y + down * BESIDE_PIXELS)
      return !hit || depthOf(hit.point) > depthOf(point) - BEHIND
    })
  }

  const hits = new Map<string, Hit>()
  for (const [right, down] of [[0, 0], ...ring]) {
    const hit = cast(clientX + right * CORNER_PIXELS, clientY + down * CORNER_PIXELS)
    if (hit) hits.set(`${hit.object.uuid}:${hit.instanceId}`, hit)
  }

  const found = [...hits.values()].flatMap(hit => {
    const handicap = flat && pieces.pieceOf(hit.object) ? DETAIL_PIXELS : 0
    return linesAlong(hit).map(({ line, reaches }) => ({ object: hit.object, line, handicap, reaches }))
  })

  const near = new Map<THREE.Object3D, number>()
  for (const { object, point } of flat ? hits.values() : []) {
    const piece = pieces.pieceOf(object)
    if (piece) near.set(piece, Math.max(point.y, near.get(piece) ?? point.y))
  }
  for (const [piece, height] of near) for (const line of footprintLines(piece, height)) found.push({ object: piece, line, handicap: 0, reaches: always })

  const edges = found.flatMap((edge): Edge[] => {
    const { object, line } = edge
    if (flat && Math.hypot(line.end.x - line.start.x, line.end.z - line.start.z) < MEETS) return []

    const nearest = new THREE.Vector3()
    ray.distanceSqToSegment(line.start, line.end, undefined, nearest)
    const pixels = pixelsTo(nearest)
    return pixels > CORNER_PIXELS || isCutAway(object, nearest) ? [] : [{ ...edge, pixels, nearest }]
  }).sort((one, other) => rankOf(one.nearest, one.handicap) - rankOf(other.nearest, other.handicap)).slice(0, MOST_EDGES)

  const corners = edges.flatMap((edge, index) => edges.slice(index + 1).flatMap(other => {
    const point = meetingOf(edge, other)
    if (!point || pixelsTo(point) > CORNER_PIXELS || isCutAway(edge.object, point)) return []
    return [{ kind: 'corner' as const, object: edge.object, point, reaches: edge.reaches, rank: rankOf(point, Math.max(edge.handicap, other.handicap)) }]
  })).sort((one, other) => one.rank - other.rank)

  const sides = edges
    .filter(({ pixels }) => pixels <= EDGE_PIXELS)
    .map(({ object, nearest, reaches }) => ({ kind: 'edge' as const, object, point: nearest, reaches }))

  return [...corners.slice(0, MOST_LOOKS), ...sides.slice(0, MOST_LOOKS)].find(({ point, reaches }) => reaches(point) && isSeen(point)) ?? null
}
