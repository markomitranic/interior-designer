import * as THREE from 'three'
import { isShown, ownBox } from './bounds'
import { tuple, type Pieces } from './pieces'
import { bends, isInside, treeOf } from './raycast'

export type Contact = { name: string, at: THREE.Vector3Tuple, points: THREE.Vector3[] }

type Part = { mesh: THREE.Mesh, box: THREE.Box3 }

type Body = { box: THREE.Box3, around: THREE.Box3, volume: number }

const TOLERANCE = 0.01
const RUG = 0.05
const SPACING = 0.06
const CELLS = 2 ** 16
const WALL = 'Wall'

function above(points: THREE.Vector3[]) {
  const middle = points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(points.length)
  return tuple(middle.setY(Math.max(...points.map(({ y }) => y))))
}

const isLeafy = (mesh: THREE.Mesh) => [mesh.material].flat().some(({ alphaTest }) => alphaTest > 0)

function isOneSide(plane: THREE.Plane, { a, b, c }: THREE.Triangle) {
  const side = Math.sign(plane.distanceToPoint(a))
  return side !== 0 && side === Math.sign(plane.distanceToPoint(b)) && side === Math.sign(plane.distanceToPoint(c))
}

const canTouch = (mesh: THREE.Mesh) => mesh.geometry.attributes.position !== undefined && !bends(mesh) && !isLeafy(mesh)

function partOf(mesh: THREE.Mesh): Part {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  return { mesh, box: mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld) }
}

function partsOf(object: THREE.Object3D) {
  const parts: Part[] = []
  object.traverseVisible(node => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && canTouch(mesh)) parts.push(partOf(mesh))
  })
  return parts
}

function slimPlace({ geometry, matrixWorld }: THREE.Mesh) {
  const size = geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(new THREE.Vector3().setFromMatrixScale(matrixWorld))
  const centre = geometry.boundingBox!.getCenter(new THREE.Vector3())
  const slimmed = (length: number) => length > 0 ? Math.max(length - TOLERANCE * 2, length / 3) / length : 1
  return matrixWorld.clone()
    .multiply(new THREE.Matrix4().makeTranslation(centre))
    .scale(new THREE.Vector3(slimmed(size.x), slimmed(size.y), slimmed(size.z)))
    .multiply(new THREE.Matrix4().makeTranslation(centre.negate()))
}

function bodyOf(object: THREE.Object3D): Body {
  const box = ownBox(object)
  const size = box.getSize(new THREE.Vector3()).multiply(object.getWorldScale(new THREE.Vector3()))
  return { box, around: box.clone().applyMatrix4(object.matrixWorld), volume: size.x * size.y * size.z }
}

const isThin = ({ min, max }: THREE.Box3) => max.y - min.y < RUG

const isOnRug = ({ around: one }: Body, { around: other }: Body) =>
  (isThin(one) || isThin(other)) && Math.abs(one.min.y - other.min.y) < RUG

function cellOf({ x, y, z }: THREE.Vector3) {
  const at = (value: number) => Math.round(value / SPACING) + CELLS / 2
  return (at(x) * CELLS + at(y)) * CELLS + at(z)
}

function createTrail() {
  const cells = new Map<number, THREE.Vector3>()

  function add(point: THREE.Vector3) {
    const cell = cellOf(point)
    if (!cells.has(cell)) cells.set(cell, point.clone())
  }

  return { add, has: (point: THREE.Vector3) => cells.has(cellOf(point)), points: () => [...cells.values()] }
}

type Trail = ReturnType<typeof createTrail>

function crosses(one: THREE.Mesh, other: THREE.Mesh) {
  treeOf(one.geometry)
  return treeOf(other.geometry).intersectsGeometry(one.geometry, other.matrixWorld.clone().invert().multiply(one.matrixWorld))
}

function follow(mesh: THREE.Mesh, place: THREE.Matrix4, other: THREE.Mesh, otherPlace: THREE.Matrix4, trail: Trail) {
  const crossing = new THREE.Line3()
  const planes = new Map<number, THREE.Plane>()
  const point = new THREE.Vector3()
  const small = (SPACING / otherPlace.getMaxScaleOnAxis()) ** 2

  treeOf(other.geometry).bvhcast(treeOf(mesh.geometry), otherPlace.clone().invert().multiply(place), {
    intersectsTriangles(theirs, ours, index) {
      if (!planes.has(index)) planes.set(index, theirs.getPlane(new THREE.Plane()))
      if (isOneSide(planes.get(index)!, ours)) return false
      if (ours.a.distanceToSquared(ours.b) < small && ours.a.distanceToSquared(ours.c) < small && trail.has(point.copy(ours.a).applyMatrix4(otherPlace))) return false
      if (!theirs.intersectsTriangle(ours, crossing, true)) return false
      crossing.applyMatrix4(otherPlace)
      const length = crossing.distance()
      if (length === 0) return false
      const steps = Math.ceil(length / SPACING)
      for (let step = 0; step <= steps; step++) trail.add(crossing.at(step / steps, point))
      return false
    },
  })
}

function fill(object: THREE.Object3D, { min, max }: THREE.Box3, trail: Trail) {
  const at = [0, 0.5, 1]
  for (const x of at) for (const y of at) for (const z of at) {
    trail.add(new THREE.Vector3(min.x + (max.x - min.x) * x, min.y + (max.y - min.y) * y, min.z + (max.z - min.z) * z).applyMatrix4(object.matrixWorld))
  }
}

export function findContacts(pieces: Pieces, objects: THREE.Object3D[]): Contact[] {
  const shown = objects.filter(isShown)
  if (!shown.length) return []

  const trails = new Map<string, Trail>()
  const trailOf = (name: string) => {
    if (!trails.has(name)) trails.set(name, createTrail())
    return trails.get(name)!
  }

  const bodies = new Map<THREE.Object3D, Body>()
  const body = (piece: THREE.Object3D) => {
    if (!bodies.has(piece)) bodies.set(piece, bodyOf(piece))
    return bodies.get(piece)!
  }

  const others = pieces.surfaces(canTouch).flatMap(mesh => {
    const piece = pieces.pieceOf(mesh)
    return pieces.isSolidWall(mesh) || (piece && !objects.includes(piece)) ? [{ ...partOf(mesh), piece }] : []
  })

  for (const object of shown) {
    const ours = body(object)
    if (ours.box.isEmpty()) continue

    const near = others.filter(({ box, piece }) => box.intersectsBox(ours.around) && !(piece && isOnRug(ours, body(piece))))
    if (!near.length) continue

    const parts = partsOf(object)
    for (const other of near) {
      const theirs = other.piece && body(other.piece)
      const slimsThem = theirs !== null && theirs.volume < ours.volume
      const otherPlace = slimsThem ? slimPlace(other.mesh) : other.mesh.matrixWorld
      for (const { mesh, box } of parts) {
        if (!other.box.intersectsBox(box) || !crosses(mesh, other.mesh)) continue
        const place = slimsThem ? mesh.matrixWorld : slimPlace(mesh)
        follow(mesh, place, other.mesh, otherPlace, trailOf(other.piece ? pieces.nameOf(other.piece)! : WALL))
      }
    }

    const centre = ours.around.getCenter(new THREE.Vector3())
    if (near.some(({ mesh, piece }) => !piece && isInside(mesh, centre))) fill(object, ours.box, trailOf(WALL))
  }

  return [...trails]
    .map(([name, trail]) => ({ name, points: trail.points() }))
    .filter(({ points }) => points.length > 0)
    .sort((one, other) => other.points.length - one.points.length)
    .map(({ name, points }) => ({ name, points, at: above(points) }))
}
