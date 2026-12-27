import * as THREE from 'three'
import type { HeldBy } from '../kit/flags'
import { adjust, another, discard, isAdjustable, propsOf } from '../kit/adjustable'
import { placement, type Layout, type Placement } from '../studio/layout'
import { aboutOf, type About } from './about'
import { footOf, isShown, shade, sizeOf } from './bounds'
import { isOption } from './decisions'
import { guessHeldBy, saysHeldBy } from './held'
import { levelOf, storeyAt, type Storey } from './levels'
import { typeOf } from './types'

export type Item = {
  name: string
  stowed: boolean
  standing: number
  size: THREE.Vector3Tuple
  about: About
}

export type Misfits = Record<string, string[]>

export type Arranged = { unplaced: string[], guessed: Record<string, HeldBy>, misfits: Misfits }

type Original = { object: THREE.Object3D, parent: THREE.Object3D }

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

function aimLights(source: THREE.Object3D, copy: THREE.Object3D) {
  const from = nodesOf(source)
  const to = nodesOf(copy)

  from.forEach((node, index) => {
    const target = from.indexOf((node as THREE.SpotLight).target)
    if (target >= 0) (to[index] as THREE.SpotLight).target = to[target]
  })
}

export function copyPiece(source: THREE.Object3D, last?: THREE.Object3D) {
  const copy = another(source, last)
  if (!last) adjust(copy, propsOf(source) ?? {})
  copy.rotation.copy(source.rotation)
  if (!isAdjustable(source)) aimLights(source, copy)

  delete copy.userData.decision
  delete copy.userData.option
  copy.visible = true
  shade(copy)
  return copy
}

export function createPieces() {
  let root = new THREE.Object3D()
  let layout: Layout['objects'] = {}
  let storeys: Storey[] = []
  let guessed: Arranged['guessed'] = {}
  const originals = new Map<string, Original>()
  const copies = new Map<string, THREE.Object3D>()
  const standing = new Map<THREE.Object3D, string>()

  function find(name: string) {
    const known = originals.get(name)
    if (known) return known

    const object = root.getObjectByName(name)
    if (!object?.parent) return null

    const original = { object, parent: object.parent }
    originals.set(name, original)
    return original
  }

  function seat(object: THREE.Object3D, home: THREE.Object3D, place: Placement) {
    if (object.parent !== home) home.add(object)
    put(object, place)

    const { level } = storeyAt(storeys, footOf(object))
    object.userData.level = level
    if (level >= (levelOf(home) ?? level)) return

    root.add(object)
    put(object, place)
  }

  function fit(object: THREE.Object3D, props: Layout['props'], misfits: Misfits) {
    if (!isAdjustable(object) || object.name in misfits) return
    misfits[object.name] = object.name ? adjust(object, props[object.name]) : ['Something adjustable has no name, so nobody can select it. Name the object its function returns.']
    shade(object)
  }

  function fitAll(props: Layout['props']) {
    const misfits: Misfits = {}
    originals.forEach(({ object }) => fit(object, props, misfits))
    const standing: THREE.Object3D[] = []
    root.traverse(node => standing.push(node))
    standing.forEach(object => fit(object, props, misfits))
    return misfits
  }

  function withStrays(misfits: Misfits, props: Layout['props']) {
    for (const name of Object.keys(props)) misfits[name] ??= [`layout.json has props for “${name}”, but nothing adjustable in the model has that name.`]
    return misfits
  }

  function copyOf(name: string, { object }: Original, place: Placement, last: Map<string, THREE.Object3D>, dress: (copy: THREE.Object3D) => void) {
    const copy = copies.get(name) ?? copyPiece(object, last.get(name))
    copy.name = name
    copies.set(name, copy)
    dress(copy)
    seat(copy, root, place)
    return copy
  }

  function holdUp(name: string, { object }: Original, stowed: boolean) {
    if (saysHeldBy(object)) return
    guessed[name] = guessHeldBy(object, storeyAt(storeys, footOf(object)).line, stowed)
    object.userData.heldBy = guessed[name]
  }

  function arrange(next: Layout, last = copies): Arranged {
    layout = next.objects
    standing.clear()
    const unplaced: string[] = []

    for (const [name, original] of originals) {
      if (name in layout) continue
      original.parent.add(original.object)
      originals.delete(name)
    }

    for (const [name, copy] of copies) {
      if (layout[name]?.copyOf) continue
      copy.removeFromParent()
      discard(copy)
      copies.delete(name)
    }

    const misfits = fitAll(next.props)

    for (const [name, place] of Object.entries(layout)) {
      if (place.copyOf) continue

      const original = find(name)
      if (!original) {
        unplaced.push(name)
      } else if (place.stowed) {
        original.object.removeFromParent()
        put(original.object, place)
        holdUp(name, original, true)
      } else {
        seat(original.object, original.parent, place)
        holdUp(name, original, false)
        standing.set(original.object, name)
      }
    }

    for (const [name, place] of Object.entries(layout)) {
      if (!place.copyOf) continue

      const original = originals.get(place.copyOf)
      if (original) standing.set(copyOf(name, original, place, last, copy => fit(copy, next.props, misfits)), name)
      else unplaced.push(name)
    }

    return { unplaced, guessed, misfits: withStrays(misfits, next.props) }
  }

  function load(model: THREE.Object3D, next: Layout, standsIn: Storey[]) {
    root = model
    storeys = standsIn
    guessed = {}
    originals.clear()
    const last = new Map(copies)
    copies.clear()
    const arranged = arrange(next, last)
    for (const [name, copy] of last) if (copies.get(name) !== copy) discard(copy)
    return arranged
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

  const isWall = (mesh: THREE.Object3D) => typeOf(mesh) === 'wall' && !pieceOf(mesh)

  const isSolidWall = (mesh: THREE.Mesh) => mesh.userData.solid === true && isWall(mesh)

  function stowed() {
    return Object.entries(layout).flatMap(([name, place]) => place.stowed ? originals.get(name)?.object ?? [] : [])
  }

  const clearCopies = () => copies.forEach(copy => copy.removeFromParent())

  return {
    load,
    clearCopies,
    arrange,
    adjust: (props: Layout['props']) => withStrays(fitAll(props), props),
    pieceOf,
    items,
    namesIn,
    surfaces,
    isWall,
    isSolidWall,
    stowed,
    isStanding: (object: THREE.Object3D) => standing.has(object),
    allStanding: () => [...standing.keys()],
    standing: (name: string) => copies.get(name) ?? (layout[name]?.stowed ? null : originals.get(name)?.object ?? null),
    nameOf: (object: THREE.Object3D) => standing.get(object) ?? null,
    originalOf: (name: string) => layout[name]?.copyOf ?? (name in layout ? name : null),
    original: (name: string) => originals.get(name)?.object ?? null,
    root: () => root,
  }
}

export type Pieces = ReturnType<typeof createPieces>
