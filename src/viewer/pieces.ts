import * as THREE from 'three'
import { placement, type Layout, type Placement } from '../studio/layout'
import { aboutOf, type About } from './about'
import { isShown, sizeOf } from './bounds'
import { isOption } from './decisions'
import { levelOf } from './levels'

export type Item = {
  name: string
  stowed: boolean
  standing: number
  size: THREE.Vector3Tuple
  about: About
}

type Original = { object: THREE.Object3D, parent: THREE.Object3D, level: number | null, ownLevel: unknown }

export const tuple = ({ x, y, z }: THREE.Vector3): THREE.Vector3Tuple => [x, y, z]

const yawOf = (object: THREE.Object3D) =>
  new THREE.Euler().setFromQuaternion(object.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y

export function put(object: THREE.Object3D, { at, turn }: Pick<Placement, 'at' | 'turn'>) {
  const parent = object.parent
  parent?.updateWorldMatrix(true, false)

  const local = new THREE.Vector3(...at)
  if (parent) parent.worldToLocal(local)

  object.position.copy(local)
  object.rotation.y = THREE.MathUtils.degToRad(turn) - (parent ? yawOf(parent) : 0)
  object.updateMatrixWorld(true)
}

export function placementOf(object: THREE.Object3D) {
  object.updateWorldMatrix(true, false)
  return placement(tuple(object.getWorldPosition(new THREE.Vector3())), THREE.MathUtils.radToDeg(yawOf(object)))
}

function nodesOf(object: THREE.Object3D) {
  const nodes: THREE.Object3D[] = []
  object.traverse(node => nodes.push(node))
  return nodes
}

export function copyPiece(source: THREE.Object3D) {
  const copy = source.clone(true)
  copy.rotation.copy(source.rotation)
  const from = nodesOf(source)
  const to = nodesOf(copy)

  from.forEach((node, index) => {
    const target = from.indexOf((node as THREE.SpotLight).target)
    if (target >= 0) (to[index] as THREE.SpotLight).target = to[target]
  })

  delete copy.userData.decision
  delete copy.userData.option
  copy.visible = true
  return copy
}

function setLevel(object: THREE.Object3D, level: unknown) {
  if (typeof level === 'number') object.userData.level = level
  else delete object.userData.level
}

export function createPieces() {
  let root = new THREE.Object3D()
  let layout: Layout['objects'] = {}
  const originals = new Map<string, Original>()
  const copies = new Map<string, THREE.Object3D>()
  const standing = new Map<THREE.Object3D, string>()

  function find(name: string) {
    const known = originals.get(name)
    if (known) return known

    const object = root.getObjectByName(name)
    if (!object?.parent) return null

    const original = { object, parent: object.parent, level: levelOf(object), ownLevel: object.userData.level }
    originals.set(name, original)
    return original
  }

  function seat({ object, parent, level, ownLevel }: Original, place: Placement) {
    const moved = place.level !== undefined && place.level !== (level ?? 0)
    const home = moved ? root : parent
    if (object.parent !== home) home.add(object)
    setLevel(object, moved ? place.level : ownLevel)
    put(object, place)
  }

  function copyOf(name: string, { object, level }: Original, place: Placement) {
    const copy = copies.get(name) ?? copyPiece(object)
    copy.name = name
    setLevel(copy, place.level ?? level)
    if (!copy.parent) root.add(copy)
    copies.set(name, copy)
    put(copy, place)
    return copy
  }

  function arrange(next: Layout) {
    layout = next.objects
    standing.clear()
    const missing: string[] = []

    for (const [name, original] of originals) {
      if (name in layout) continue
      original.parent.add(original.object)
      originals.delete(name)
    }

    for (const [name, copy] of copies) {
      if (layout[name]?.copyOf) continue
      copy.removeFromParent()
      copies.delete(name)
    }

    for (const [name, place] of Object.entries(layout)) {
      if (place.copyOf) continue

      const original = find(name)
      if (!original) {
        missing.push(name)
      } else if (place.stowed) {
        original.object.removeFromParent()
        put(original.object, place)
      } else {
        seat(original, place)
        standing.set(original.object, name)
      }
    }

    for (const [name, place] of Object.entries(layout)) {
      if (!place.copyOf) continue

      const original = originals.get(place.copyOf)
      if (original) standing.set(copyOf(name, original, place), name)
      else missing.push(name)
    }

    return missing
  }

  function load(model: THREE.Object3D, next: Layout) {
    root = model
    originals.clear()
    copies.clear()
    return arrange(next)
  }

  function pieceOf(object: THREE.Object3D | null) {
    for (let current = object; current; current = current.parent) {
      if (standing.has(current)) return current
    }

    return null
  }

  function isPicked({ object, parent }: Original) {
    if (isOption(object) && !object.visible) return false
    for (let current: THREE.Object3D | null = parent; current; current = current.parent) if (isOption(current) && !current.visible) return false
    return true
  }

  function items() {
    return Object.entries(layout).flatMap(([name, { copyOf, stowed }]): Item[] => {
      const original = originals.get(name)
      if (copyOf || !original) return []

      const duplicates = Object.values(layout).filter(place => place.copyOf === name).length
      return [{
        name,
        stowed: stowed === true,
        standing: duplicates + (!stowed && isPicked(original) ? 1 : 0),
        size: sizeOf(original.object),
        about: aboutOf(original.object),
      }]
    })
  }

  function namesIn(option: (object: THREE.Object3D) => boolean) {
    return [...originals].filter(([, { object, parent }]) => {
      if (option(object)) return true
      for (let current: THREE.Object3D | null = parent; current; current = current.parent) if (option(current)) return true
      return false
    }).map(([name]) => name)
  }

  function surfaces(counts: (mesh: THREE.Mesh) => boolean = () => true) {
    const meshes: THREE.Mesh[] = []
    root.traverse(node => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && counts(mesh) && isShown(mesh)) meshes.push(mesh)
    })
    return meshes
  }

  const isSolidWall = (mesh: THREE.Mesh) => mesh.userData.wall === true && mesh.userData.solid === true && !pieceOf(mesh)

  function stowed() {
    return Object.entries(layout).flatMap(([name, place]) => place.stowed ? originals.get(name)?.object ?? [] : [])
  }

  return {
    load,
    arrange,
    pieceOf,
    items,
    namesIn,
    surfaces,
    isSolidWall,
    stowed,
    isStanding: (object: THREE.Object3D) => standing.has(object),
    standing: (name: string) => copies.get(name) ?? (layout[name]?.stowed ? null : originals.get(name)?.object ?? null),
    nameOf: (object: THREE.Object3D) => standing.get(object) ?? null,
    originalOf: (name: string) => layout[name]?.copyOf ?? (name in layout ? name : null),
    levelOfOriginal: (name: string) => originals.get(name)?.level ?? 0,
    original: (name: string) => originals.get(name)?.object ?? null,
    root: () => root,
  }
}

export type Pieces = ReturnType<typeof createPieces>
