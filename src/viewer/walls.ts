import * as THREE from 'three'
import { levelOf } from './levels'
import { inBackdrop, ownType, typeOf } from './types'

export type WallMode = 'down' | 'cutaway' | 'up' | 'roof'

type Wall = {
  meshes: THREE.Mesh[]
  box: THREE.Box3
  centre: THREE.Vector3
  level: number
  opening: boolean
  outer: boolean
  cut: number | null
}

type Floor = { plane: THREE.Plane, bottom: number, centre: THREE.Vector3 }

const STUB = 0.2
const PLAN_CUT = 1.2
const OUTER_MARGIN = 0.4
const SHORT = 1

const lidMaterial = new THREE.MeshStandardMaterial({ color: '#c9c1b4', emissive: '#c9c1b4', emissiveIntensity: 0.15, roughness: 1 })

const isWallRoot = (object: THREE.Object3D) => ownType(object) === 'wall' && !(object.parent && typeOf(object.parent) === 'wall')

function cutMaterial(material: THREE.Material, floor: Floor, solid: boolean) {
  const clone = material.clone()
  clone.clippingPlanes = [floor.plane]
  clone.clipShadows = true
  if (solid) clone.side = THREE.DoubleSide
  return clone
}

function crossing(triangle: THREE.Vector3[], height: number, rising: boolean) {
  const from = triangle.findIndex((corner, index) => corner.y < height === rising && triangle[(index + 1) % 3].y < height !== rising)
  if (from < 0) return null

  const ends = [triangle[from], triangle[(from + 1) % 3]]
  const [low, high] = rising ? ends : ends.reverse()
  const { x, z } = low.clone().lerp(high, (height - low.y) / (high.y - low.y))
  return new THREE.Vector2(x, -z)
}

function edgesAt(mesh: THREE.Mesh, height: number) {
  const { index, attributes: { position } } = mesh.geometry
  const corner = (at: number) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(at) : at).applyMatrix4(mesh.matrixWorld)

  return Array.from({ length: (index ?? position).count / 3 }, (_, triangle) => triangle * 3).flatMap(first => {
    const triangle = [corner(first), corner(first + 1), corner(first + 2)]
    const from = crossing(triangle, height, true)
    const to = crossing(triangle, height, false)
    return from && to ? { from, to } : []
  })
}

function outlinesOf(edges: { from: THREE.Vector2, to: THREE.Vector2 }[]) {
  const outlines = new THREE.ShapePath()
  const left = new Set(edges)

  for (const first of left) {
    outlines.moveTo(first.from.x, first.from.y)

    for (let edge = first; left.delete(edge);) {
      const { to } = edge
      outlines.lineTo(to.x, to.y)
      edge = [first, ...left].reduce((best, next) => next.from.distanceToSquared(to) < best.from.distanceToSquared(to) ? next : best)
    }
  }

  return outlines
}

function lidOf(mesh: THREE.Mesh, height: number) {
  const geometry = new THREE.ShapeGeometry(outlinesOf(edgesAt(mesh, height)).toShapes())
  geometry.rotateX(-Math.PI / 2).translate(0, height, 0).applyMatrix4(mesh.matrixWorld.clone().invert())
  const lid = new THREE.Mesh(geometry, lidMaterial)
  lid.receiveShadow = true
  lid.raycast = () => {}
  return lid
}

function isOuter(box: THREE.Box3, around: THREE.Box3) {
  const size = box.getSize(new THREE.Vector3())
  const northOrSouth = box.min.z <= around.min.z + OUTER_MARGIN || box.max.z >= around.max.z - OUTER_MARGIN
  const eastOrWest = box.min.x <= around.min.x + OUTER_MARGIN || box.max.x >= around.max.x - OUTER_MARGIN

  if (Math.max(size.x, size.z) < SHORT) return northOrSouth || eastOrWest
  return size.x >= size.z ? northOrSouth : eastOrWest
}

export function createWalls(model: THREE.Object3D, lowest: number, isWall: (mesh: THREE.Object3D) => boolean, recast: () => void) {
  const walls: Wall[] = []
  const floors = new Map<number, Floor>()
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  const clones = new Map<string, THREE.Material>()
  const lids = new Map<THREE.Mesh, THREE.Mesh>()

  function floorFor(level: number) {
    const known = floors.get(level)
    if (known) return known

    const floor = { plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), bottom: 0, centre: new THREE.Vector3() }
    floors.set(level, floor)
    return floor
  }

  function survey() {
    raise()
    walls.length = 0
    originals.clear()
    model.updateMatrixWorld(true)

    model.traverse(object => {
      const opening = object.userData.opening === true && !inBackdrop(object)
      if (!opening && !isWallRoot(object)) return

      const meshes: THREE.Mesh[] = []
      object.traverse(child => {
        if ((child as THREE.Mesh).isMesh && (opening || isWall(child))) meshes.push(child as THREE.Mesh)
      })

      const box = new THREE.Box3().setFromObject(object)
      if (meshes.length && !box.isEmpty()) {
        walls.push({ meshes, box, centre: box.getCenter(new THREE.Vector3()), level: levelOf(object) ?? lowest, opening, outer: false, cut: null })
      }
    })

    for (const level of new Set(walls.map(wall => wall.level))) {
      const onLevel = walls.filter(wall => wall.level === level)
      const standing = onLevel.filter(wall => !wall.opening)
      const solid = standing.filter(wall => wall.meshes.some(mesh => mesh.userData.solid === true))

      const around = new THREE.Box3()
      for (const wall of solid.length ? solid : standing) around.union(wall.box)
      for (const wall of onLevel) wall.outer = isOuter(wall.box, around)

      const floor = floorFor(level)
      floor.bottom = around.min.y
      around.getCenter(floor.centre)
    }

    for (const wall of walls) for (const mesh of wall.meshes) originals.set(mesh, mesh.material)
  }

  function raise() {
    for (const wall of walls) setCut(wall, null)
  }

  function clipped(material: THREE.Material, wall: Wall, solid: boolean) {
    const id = `${material.uuid}:${wall.level}:${solid}`
    if (!clones.has(id)) clones.set(id, cutMaterial(material, floors.get(wall.level)!, solid))
    return clones.get(id)!
  }

  function uncover(mesh: THREE.Mesh) {
    const lid = lids.get(mesh)
    lid?.removeFromParent()
    lid?.geometry.dispose()
    lids.delete(mesh)
  }

  function cover(mesh: THREE.Mesh, height: number) {
    const lid = lidOf(mesh, height)
    lids.set(mesh, lid)
    mesh.add(lid)
  }

  function setCut(wall: Wall, cut: number | null) {
    if (wall.cut === cut) return
    wall.cut = cut
    recast()

    for (const mesh of wall.meshes) {
      const original = originals.get(mesh)!
      const solid = mesh.userData.solid === true
      mesh.material = cut === null ? original : Array.isArray(original) ? original.map(material => clipped(material, wall, solid)) : clipped(original, wall, solid)
      uncover(mesh)
      if (solid && cut !== null) cover(mesh, cut)
    }
  }

  const ahead = new THREE.Vector3()
  const offset = new THREE.Vector3()

  function facesCamera(wall: Wall, floor: Floor) {
    offset.subVectors(wall.centre, floor.centre).setY(0)
    return offset.dot(ahead) < 0
  }

  function update(camera: THREE.Camera, mode: WallMode, level: number) {
    const plan = (camera as THREE.OrthographicCamera).isOrthographicCamera
    camera.getWorldDirection(ahead).setY(0).normalize()

    for (const floor of floors.values()) {
      floor.plane.constant = floor.bottom + (plan ? PLAN_CUT : STUB)
    }

    for (const wall of walls) {
      const onLevel = wall.level === level
      const floor = floors.get(wall.level)!
      const cut = floor.plane.constant

      if (!onLevel || (wall.opening && !plan)) setCut(wall, null)
      else if (plan || mode === 'down') setCut(wall, cut)
      else if (mode === 'up' || mode === 'roof') setCut(wall, null)
      else setCut(wall, !wall.outer || facesCamera(wall, floor) ? cut : null)
    }
  }

  function forTracing() {
    const hidden = walls.filter(wall => wall.cut !== null).flatMap(wall => wall.meshes.filter(mesh => mesh.visible))
    for (const mesh of hidden) mesh.visible = false
    return () => { for (const mesh of hidden) mesh.visible = true }
  }

  survey()

  function dispose() {
    for (const clone of clones.values()) clone.dispose()
  }

  return { count: walls.length, survey, raise, update, forTracing, dispose }
}

export function isCutAway(object: THREE.Object3D, point: THREE.Vector3) {
  const material = (object as THREE.Mesh).material
  const first = Array.isArray(material) ? material[0] : material
  return first?.clippingPlanes?.some(plane => plane.distanceToPoint(point) < 0) ?? false
}
