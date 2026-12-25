import type * as THREE from 'three'
import { builtOf, rememberSettings } from '../kit/adjustable'
import { detailsOf, isMeasure, isObject, isRecord, isSame } from './details'

type Looks = Map<THREE.Object3D, unknown[]>

type Kept = { made: unknown, said: unknown[], restore: () => void, isIntact: () => boolean, looks: () => Looks, settled: Looks }

type Pass = { keeps: boolean, heard: unknown[], settings: () => unknown[], kept: Map<string, Kept>, putBack: (() => void) | null }

const isPlain = (value: unknown): boolean =>
  isRecord(value) ? Object.values(value).every(isPlain) : Object(value) !== value && (typeof value !== 'number' || Number.isFinite(value))

const written = (values: unknown[]) => JSON.stringify(values, (_, value) => value === undefined ? 'undefined' : value)

const objectsIn = (value: unknown): THREE.Object3D[] => isObject(value) ? [value] : isRecord(value) ? Object.values(value).flatMap(objectsIn) : []

const isOnlyObjects = (value: unknown): boolean => isObject(value) || (isRecord(value) ? Object.values(value).every(isOnlyObjects) : Object(value) !== value)

const handOut = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(handOut) : isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, part]) => [key, handOut(part)])) : value

function nodesIn(objects: THREE.Object3D[]): THREE.Object3D[] {
  return objects.flatMap(object => {
    const built = builtOf(object)
    return [object, ...nodesIn(object.children.filter(child => child !== built))]
  })
}

function rememberNode(node: THREE.Object3D) {
  const { children, parent, userData, ...rest } = node
  const was = Object.entries(rest).map(([key, value]) => ({ key, value, copy: isMeasure(value) ? value.clone() : null }))
  const properties = { ...userData }
  const list = [...children]
  const putSettingsBack = rememberSettings(node)

  return () => {
    putSettingsBack()
    for (const { key, value, copy } of was) {
      if (Reflect.get(node, key) !== value) Reflect.set(node, key, value)
      if (copy) (value as THREE.Vector3).copy(copy)
    }
    node.userData = { ...properties }
    for (const child of node.children) child.parent = null
    node.children = [...list]
    for (const child of node.children) {
      if (child.parent) child.removeFromParent()
      child.parent = node
    }
  }
}

export function remember(objects: THREE.Object3D[]) {
  const states = nodesIn(objects).map(rememberNode)
  const loose = objects.filter(({ parent }) => !parent)

  return () => {
    loose.forEach(object => object.removeFromParent())
    states.forEach(restore => restore())
  }
}

function beyondRestoring(node: THREE.Object3D): unknown[] {
  const { geometry, material, instanceMatrix, instanceColor, userData } = node as THREE.InstancedMesh
  return [geometry, material, instanceMatrix, instanceColor, builtOf(node), ...Object.values(userData)]
}

function looksOf(objects: THREE.Object3D[]): Looks {
  return new Map(nodesIn(objects).map(node => {
    const { geometry, material } = node as THREE.Mesh
    return [node, [geometry, ...[material].flat(), ...node.scale.toArray()]]
  }))
}

const isSettled = ({ looks, settled }: Kept) => [...looks()].every(([node, look]) => isSame(settled.get(node) ?? [], look))

export function createKeeper(hold: () => () => void, isShared: (resource: unknown) => boolean) {
  let last = new Map<string, Kept>()
  let pass: Pass | null = null

  function keep(made: unknown, said: unknown[]): Kept {
    const objects = objectsIn(made)
    const parts = [...new Set(nodesIn(objects).flatMap(beyondRestoring))].filter(part => Object(part) === part && !isShared(part))
    const details = () => {
      const seen = new Set<unknown>()
      return parts.flatMap(part => detailsOf(part, seen))
    }

    const before = details()
    return { made, said, restore: remember(objects), isIntact: () => isSame(before, details()), looks: () => looksOf(objects), settled: new Map() }
  }

  function call(pass: Pass, address: string, args: unknown[], make: () => unknown) {
    const { heard, kept, settings } = pass
    const asked = written(args)
    const call = `${address} ${asked} ${written(settings())}`
    let times = 1
    while (kept.has(`${call} ${times}`)) times++
    const key = `${call} ${times}`

    const known = last.get(key)
    if (known) pass.putBack ??= hold()
    if (known && isSettled(known)) {
      known.restore()
      heard.push(...known.said)
      kept.set(key, known)
      return handOut(known.made)
    }

    const before = heard.length
    const made = make()
    const isFinal = args.every(isPlain) && written(args) === asked
    if (isFinal && objectsIn(made).length && isOnlyObjects(made)) kept.set(key, keep(made, heard.slice(before)))
    return handOut(made)
  }

  return {
    keep: (address: string, make: (...args: unknown[]) => unknown) => new Proxy(make, {
      apply: (make, self, args) => pass?.keeps && args.every(isPlain) ? call(pass, address, args, () => Reflect.apply(make, self, args)) : Reflect.apply(make, self, args),
    }),

    start(keeps: boolean, heard: unknown[], settings: () => unknown[]) {
      pass = { keeps, heard, settings, kept: new Map(), putBack: null }
    },

    finish(isShown: boolean) {
      const { kept, putBack } = pass!
      pass = null
      if (!isShown) putBack?.()
      last = new Map([...isShown ? [] : last, ...kept].filter(([key, { isIntact }]) => !kept.has(key) || isIntact()))
      for (const known of last.values()) if (isShown) known.settled = known.looks()
    },
  }
}
