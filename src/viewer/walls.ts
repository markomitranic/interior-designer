import * as THREE from 'three'
import { levelOf } from './levels'

export type WallMode = 'up' | 'cutaway' | 'down'

type Wall = {
  meshes: THREE.Mesh[]
  box: THREE.Box3
  centre: THREE.Vector3
  level: number | null
  outer: boolean
  cut: boolean
}

type Floor = { plane: THREE.Plane, bottom: number, centre: THREE.Vector3 }

const STUB = 0.2
const PLAN_CUT = 1.2
const OUTER_MARGIN = 0.4

const cap = '#include <dithering_fragment>\n\tif (!gl_FrontFacing) gl_FragColor = vec4(0.43, 0.41, 0.38, 1.0);'

const isWallRoot = (object: THREE.Object3D) => object.userData.wall === true && !object.parent?.userData.wall
const levelKey = (level: number | null) => String(level)

function cutMaterial(material: THREE.Material, plane: THREE.Plane) {
  const clone = material.clone()
  clone.side = THREE.DoubleSide
  clone.clippingPlanes = [plane]
  clone.clipShadows = true
  clone.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', cap)
  }
  clone.customProgramCacheKey = () => 'wall-cut'
  return clone
}

function isOuter(box: THREE.Box3, around: THREE.Box3) {
  const size = box.getSize(new THREE.Vector3())

  if (size.x >= size.z) {
    return box.min.z <= around.min.z + OUTER_MARGIN || box.max.z >= around.max.z - OUTER_MARGIN
  }

  return box.min.x <= around.min.x + OUTER_MARGIN || box.max.x >= around.max.x - OUTER_MARGIN
}

export function createWalls(model: THREE.Object3D) {
  model.updateMatrixWorld(true)

  const walls: Wall[] = []
  model.traverse(object => {
    if (!isWallRoot(object)) return

    const meshes: THREE.Mesh[] = []
    object.traverse(child => {
      if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh)
    })

    const box = new THREE.Box3().setFromObject(object)
    if (meshes.length && !box.isEmpty()) {
      walls.push({ meshes, box, centre: box.getCenter(new THREE.Vector3()), level: levelOf(object), outer: false, cut: false })
    }
  })

  const floors = new Map<string, Floor>()
  for (const key of new Set(walls.map(wall => levelKey(wall.level)))) {
    const around = new THREE.Box3()
    for (const wall of walls) if (levelKey(wall.level) === key) around.union(wall.box)
    for (const wall of walls) if (levelKey(wall.level) === key) wall.outer = isOuter(wall.box, around)

    floors.set(key, { plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), bottom: around.min.y, centre: around.getCenter(new THREE.Vector3()) })
  }

  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  const clones = new Map<string, THREE.Material>()

  for (const wall of walls) for (const mesh of wall.meshes) originals.set(mesh, mesh.material)

  function clipped(material: THREE.Material, floor: Floor, key: string) {
    const id = `${material.uuid}:${key}`
    if (!clones.has(id)) clones.set(id, cutMaterial(material, floor.plane))
    return clones.get(id)!
  }

  function setCut(wall: Wall, cut: boolean) {
    if (wall.cut === cut) return
    wall.cut = cut

    const key = levelKey(wall.level)
    const floor = floors.get(key)!

    for (const mesh of wall.meshes) {
      const original = originals.get(mesh)!
      mesh.material = !cut ? original : Array.isArray(original) ? original.map(material => clipped(material, floor, key)) : clipped(original, floor, key)
    }
  }

  const ahead = new THREE.Vector3()
  const offset = new THREE.Vector3()

  function facesCamera(wall: Wall, floor: Floor) {
    offset.subVectors(wall.centre, floor.centre).setY(0)
    return offset.dot(ahead) < 0
  }

  function update(camera: THREE.Camera, mode: WallMode, level: number | null, lowest: number | null) {
    const plan = (camera as THREE.OrthographicCamera).isOrthographicCamera
    camera.getWorldDirection(ahead).setY(0).normalize()

    for (const floor of floors.values()) floor.plane.constant = floor.bottom + (plan ? PLAN_CUT : STUB)

    for (const wall of walls) {
      const onLevel = level === null || (wall.level ?? lowest) === level
      const floor = floors.get(levelKey(wall.level))!

      if (!onLevel) setCut(wall, false)
      else if (plan || mode === 'down') setCut(wall, true)
      else if (mode === 'up') setCut(wall, false)
      else setCut(wall, !wall.outer || facesCamera(wall, floor))
    }
  }

  function dispose() {
    for (const clone of clones.values()) clone.dispose()
  }

  return { count: walls.length, update, dispose }
}

export function isClippedAway(hit: THREE.Intersection) {
  const material = (hit.object as THREE.Mesh).material
  const first = Array.isArray(material) ? material[0] : material
  return first?.clippingPlanes?.some(plane => plane.distanceToPoint(hit.point) < 0) ?? false
}
