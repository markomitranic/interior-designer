import * as THREE from 'three'

const VEIL_LAYER = 31

export type Veil = { pixels: Uint16Array, width: number, height: number }

export function photographVeil(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, veils: THREE.Mesh[], width: number, height: number): Veil {
  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 })
  const pixels = new Uint16Array(width * height * 4)
  const solid = new Set<THREE.Material>()
  const seeThrough = new Set<THREE.Material>()

  scene.traverse(node => {
    const { material } = node as THREE.Mesh
    if (!material || veils.includes(node as THREE.Mesh)) return
    for (const each of [material].flat()) if (each.visible) (each.transparent ? seeThrough : solid).add(each)
  })

  const { background } = scene
  const layers = camera.layers.mask
  const { autoClear } = renderer
  const clearColor = renderer.getClearColor(new THREE.Color())
  const clearAlpha = renderer.getClearAlpha()

  for (const mesh of veils) mesh.layers.set(VEIL_LAYER)
  for (const material of solid) material.colorWrite = false
  for (const material of seeThrough) material.visible = false
  scene.background = null
  renderer.setClearColor('#000000', 0)
  renderer.setRenderTarget(target)
  renderer.clear()
  renderer.autoClear = false
  renderer.shadowMap.autoUpdate = false

  camera.layers.set(0)
  renderer.render(scene, camera)
  camera.layers.set(VEIL_LAYER)
  renderer.render(scene, camera)
  renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)

  renderer.shadowMap.autoUpdate = true
  renderer.autoClear = autoClear
  renderer.setRenderTarget(null)
  renderer.setClearColor(clearColor, clearAlpha)
  scene.background = background
  camera.layers.mask = layers
  for (const material of seeThrough) material.visible = true
  for (const material of solid) material.colorWrite = true
  for (const mesh of veils) mesh.layers.set(0)
  target.dispose()

  return { pixels, width, height }
}
