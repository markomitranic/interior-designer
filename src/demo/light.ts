import type * as THREE from 'three'
import type { Field } from 'interior-designer'

export const brightness = { type: 'range', label: 'Brightness', default: 100, min: 0, max: 100, step: 5, unit: '%' } satisfies Field

export function dimmed<Glowing extends THREE.MeshStandardMaterial>(material: Glowing, percent: number): Glowing {
  const copy = material.clone()
  copy.onBeforeCompile = material.onBeforeCompile
  copy.emissiveIntensity *= percent / 100
  return copy
}
