import * as THREE from 'three'
import { adjust, propsOf, rememberSettings, type Props } from './adjustable'

type Test = { name: string, run: (model: THREE.Object3D) => void | Promise<void> }

export const tests: Test[] = []

export function test(name: Test['name'], run: Test['run']) {
  tests.push({ name, run })
}

const TENTH_OF_A_MILLIMETRE = 1e-4

const rounded = (value: unknown) => typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : JSON.stringify(value)

export function expect<Value extends number | string | boolean>(actual: Value) {
  const must = (holds: boolean, words: string) => {
    if (!holds) throw new Error(`Expected ${rounded(actual)} ${words}.`)
  }

  const isWithin = (wanted: number, slack: number) => Math.abs(Number(actual) - wanted) <= slack + TENTH_OF_A_MILLIMETRE

  return {
    toBe: (wanted: Value) => must(typeof wanted === 'number' ? isWithin(wanted, 0) : actual === wanted, `to be ${rounded(wanted)}`),
    toBeAbout: (wanted: Value & number, within: number) => must(isWithin(wanted, within), `to be ${rounded(wanted)}, give or take ${rounded(within)}`),
    toBeAtLeast: (least: Value & number) => must(Number(actual) >= least - TENTH_OF_A_MILLIMETRE, `to be at least ${rounded(least)}`),
    toBeAtMost: (most: Value & number) => must(Number(actual) <= most + TENTH_OF_A_MILLIMETRE, `to be at most ${rounded(most)}`),
  }
}

export type Measured = Record<'size' | 'centre' | 'min' | 'max', THREE.Vector3Tuple>

export function measure(object: THREE.Object3D, name?: string, props?: Props): Measured {
  const found = name === undefined ? object : object.getObjectByName(name)
  if (!found) throw new Error(`Nothing in the model is called “${name}”.`)

  const putBack = rememberSettings(found)
  try {
    if (props && (!propsOf(found) || adjust(found, props).length)) throw new Error(`“${found.name}” can’t be set to ${JSON.stringify(props)}.`)
    found.updateWorldMatrix(true, true)
    const box = new THREE.Box3().setFromObject(found, true)
    if (box.isEmpty()) throw new Error(`“${found.name}” has nothing in it to measure.`)
    return {
      size: box.getSize(new THREE.Vector3()).toArray(),
      centre: box.getCenter(new THREE.Vector3()).toArray(),
      min: box.min.toArray(),
      max: box.max.toArray(),
    }
  } finally {
    putBack()
  }
}

export const gap = (one: Measured, other: Measured) =>
  Math.hypot(...one.min.map((_, axis) => Math.max(0, one.min[axis] - other.max[axis], other.min[axis] - one.max[axis])))
