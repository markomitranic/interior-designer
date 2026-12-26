import type * as THREE from 'three'

const isModel = (made: unknown): made is THREE.Object3D => (made as THREE.Object3D | null)?.isObject3D === true

export async function build(address: string, path: string) {
  const { default: exported } = await import(/* @vite-ignore */ address)
  const made = typeof exported === 'function' ? await exported() : exported
  if (!isModel(made)) throw new Error(`${path} must export default a THREE.Object3D, or a function that returns one.`)
  return made
}
