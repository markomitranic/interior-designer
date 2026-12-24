export const brightness = { type: 'range', label: 'Brightness', default: 100, min: 0, max: 100, step: 5, unit: '%' }

export function dimmed(material, percent) {
  const copy = material.clone()
  copy.onBeforeCompile = material.onBeforeCompile
  copy.emissiveIntensity *= percent / 100
  return copy
}
