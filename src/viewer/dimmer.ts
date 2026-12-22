import * as THREE from 'three'

export type Lights = Record<string, number>

type Glowing = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]>

const isLamp = (node: THREE.Object3D): node is THREE.PointLight | THREE.SpotLight =>
  (node as THREE.PointLight).isPointLight || (node as THREE.SpotLight).isSpotLight

export function emits(object: THREE.Object3D) {
  let found = false
  object.traverse(node => { found ||= isLamp(node) })
  return found
}

function dimmed(material: THREE.MeshStandardMaterial, brightness: number) {
  if (!material.emissive) return material

  const copy = material.clone()
  copy.onBeforeCompile = material.onBeforeCompile
  copy.customProgramCacheKey = material.customProgramCacheKey
  copy.emissiveIntensity = material.emissiveIntensity * brightness
  return copy
}

export function createDimmer() {
  const lamps = new Map<THREE.Light, number>()
  const glowing = new Map<Glowing, Glowing['material']>()

  function restore() {
    for (const [lamp, intensity] of lamps) lamp.intensity = intensity
    for (const [mesh, material] of glowing) {
      for (const copy of [mesh.material].flat()) if (![material].flat().includes(copy)) copy.dispose()
      mesh.material = material
    }
    lamps.clear()
    glowing.clear()
  }

  function dim(object: THREE.Object3D, brightness: number) {
    object.traverse(node => {
      if (isLamp(node)) {
        lamps.set(node, node.intensity)
        node.intensity *= brightness
      }

      const mesh = node as Glowing
      if (!mesh.isMesh || ![mesh.material].flat().some(({ emissive }) => emissive)) return
      glowing.set(mesh, mesh.material)
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(material => dimmed(material, brightness))
        : dimmed(mesh.material, brightness)
    })
  }

  function apply(lights: Lights, find: (name: string) => THREE.Object3D | null) {
    restore()
    for (const [name, brightness] of Object.entries(lights)) {
      const object = find(name)
      if (object) dim(object, brightness)
    }
  }

  return { apply, restore }
}
