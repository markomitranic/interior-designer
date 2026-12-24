import * as THREE from 'three'
import { screenCoordinate, textureLoad } from 'three/tsl'
import { NodeMaterial, QuadMesh, StructTypeNode, WebGPURenderer } from 'three/webgpu'
import { initUNetFromURL } from 'oidn-webgpu'
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker'
import type { Negative } from './develop'

export type TraceProgress = {
  stage: 'building' | 'compiling' | 'rendering' | 'denoising'
  progress: number | null
}

export type Trace = {
  width: number
  height: number
  samples: number
  onPreview?: (negative: Negative) => void
  onProgress?: (progress: TraceProgress) => void
  signal?: AbortSignal
}

const structLengths = new WeakMap<StructTypeNode, number>()
const measureStruct = StructTypeNode.prototype.getLength

StructTypeNode.prototype.getLength = function () {
  const length = structLengths.get(this) ?? measureStruct.call(this)
  structLengths.set(this, length)
  return length
}

const MAX_BOUNCES = 8
const MAX_LAYERS = 24
const CHECKPOINTS = [2, 8, 24, 48, 72, 96]
const CHECK_FROM = 24
const PATCH = 32
const CLEAN = 0.022
const FRAME_BUDGET = 3_050_400

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const yieldTask = () => new Promise<void>(resolve => setTimeout(resolve, 0))

type Glowing = THREE.Mesh & { visibleToShadowRays?: boolean }

function unlitAsLight(scene: THREE.Scene) {
  const swapped: { mesh: Glowing, material: THREE.MeshBasicMaterial }[] = []

  scene.traverse(node => {
    const mesh = node as Glowing
    const material = mesh.material as THREE.MeshBasicMaterial
    if (!mesh.isMesh || !material?.isMeshBasicMaterial) return

    swapped.push({ mesh, material })
    mesh.material = new THREE.MeshStandardMaterial({ color: '#000000', emissive: material.color, emissiveMap: material.map, alphaMap: material.alphaMap, side: material.side, transparent: material.transparent, opacity: material.opacity })
    mesh.visibleToShadowRays = false
  })

  return () => {
    for (const { mesh, material } of swapped) {
      ;(mesh.material as THREE.Material).dispose()
      mesh.material = material
      mesh.visibleToShadowRays = true
    }
  }
}

function gatherByMaterial(geometry: THREE.BufferGeometry) {
  const { groups, index } = geometry
  const materials = new Set(groups.map(group => group.materialIndex))
  if (materials.size === groups.length) return

  const total = index?.count ?? geometry.attributes.position.count
  const corners: number[] = []
  geometry.clearGroups()

  for (const material of materials) {
    const start = corners.length
    for (const group of groups) {
      if (group.materialIndex !== material) continue
      const end = Math.min(group.start + group.count, total)
      for (let corner = group.start; corner < end; corner++) corners.push(index ? index.getX(corner) : corner)
    }
    geometry.addGroup(start, corners.length - start, material)
  }

  geometry.setIndex(corners)
  geometry.boundsTree = undefined
}

function oneGroupPerMaterial(scene: THREE.Scene) {
  const plain = new Set<THREE.BufferGeometry>()
  const painted = new Set<THREE.BufferGeometry>()
  scene.traverse(node => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh) (Array.isArray(mesh.material) ? painted : plain).add(mesh.geometry)
  })

  painted.forEach(gatherByMaterial)
  plain.forEach(geometry => { if (!painted.has(geometry)) geometry.clearGroups() })
}

function patchLight({ pixels, width, height }: Negative) {
  const across = Math.floor(width / PATCH)
  const patches = new Float32Array(across * Math.floor(height / PATCH))

  for (let y = 0; y < Math.floor(height / PATCH) * PATCH; y++) {
    for (let x = 0; x < across * PATCH; x++) {
      patches[Math.floor(y / PATCH) * across + Math.floor(x / PATCH)] += THREE.DataUtils.fromHalfFloat(pixels[(y * width + x) * 4 + 1]) / PATCH ** 2
    }
  }

  return patches
}

const grainBetween = (before: Float32Array, after: Float32Array) =>
  Math.sqrt(after.reduce((sum, light, patch) => sum + Math.log((light + 1e-4) / (before[patch] + 1e-4)) ** 2, 0) / after.length)

class ColorKeepingDenoiser extends OIDNDenoiser {
  onColors = (_colors: THREE.Texture) => {}

  override denoise(picture: THREE.Texture, colors?: THREE.Texture | null, normals?: THREE.Texture | null) {
    if (colors) this.onColors(colors)
    return super.denoise(picture, colors, normals)
  }
}

async function roomForLargeHouses(): Promise<Record<string, number>> {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return {}
  const { maxStorageBufferBindingSize, maxBufferSize } = adapter.limits
  return { maxStorageBufferBindingSize, maxBufferSize }
}

export async function trace(scene: THREE.Scene, camera: THREE.Camera, { width, height, samples, onPreview, onProgress, signal }: Trace): Promise<Negative> {
  const renderer = new WebGPURenderer({ antialias: false, requiredLimits: await roomForLargeHouses() })
  await renderer.init()
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)

  const tracer = new WebGPUPathTracer(renderer)
  tracer.maxSamples = samples
  tracer.maxBounces = MAX_BOUNCES
  tracer.maxTransparentBounces = MAX_LAYERS
  tracer.renderDelay = 0
  tracer.fadeDuration = 0
  tracer.minSamples = 0
  tracer.dynamicLowRes = false
  tracer.adaptiveFrameBudget = false
  tracer.frameBudget = FRAME_BUDGET
  tracer.renderToCanvas = false
  tracer.setBVHWorker(GenerateMeshBVHWorker)
  if (onProgress) tracer.addEventListener('progress', onProgress)

  const state: { stage: TraceProgress['stage'], samples: number, complete: boolean } = { stage: 'building', samples: 0, complete: false }
  tracer.addEventListener('progress', ({ stage, samples: counts }) => {
    state.stage = stage
    state.samples = counts?.avg ?? 0
  })

  const target = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType })
  const colorTarget = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false })
  const denoiser = new ColorKeepingDenoiser({ initUNetFromURL, auxWeightsUrl: '/oidn/rt_hdr_alb_nrm.tza' })
  denoiser.onColors = colors => {
    const material = new NodeMaterial()
    material.fragmentNode = textureLoad(colors, screenCoordinate)
    renderer.setRenderTarget(colorTarget)
    new QuadMesh(material).render(renderer)
    renderer.setRenderTarget(null)
    material.dispose()
  }
  tracer.setDenoiser(denoiser)
  oneGroupPerMaterial(scene)
  const restore = unlitAsLight(scene)

  async function readNegative(output: 'accumulated' | 'beauty') {
    tracer.renderTo(target, { output })
    return { width, height, pixels: await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height) as Uint16Array }
  }

  try {
    await tracer.setScene(scene, camera)
    signal?.throwIfAborted()

    tracer.addEventListener('complete', () => { state.complete = true })

    const queue = (renderer.backend as { device?: GPUDevice }).device?.queue
    let previousBatch = Promise.resolve()
    const checkpoints = CHECKPOINTS.filter(count => count < samples)
    let earlier: Float32Array | null = null

    while (!state.complete) {
      signal?.throwIfAborted()
      tracer.renderSample()
      if (state.complete) break

      if (state.stage === 'rendering' && queue) {
        const currentBatch = queue.onSubmittedWorkDone()
        await previousBatch
        previousBatch = currentBatch
        await yieldTask()
        if (state.samples >= checkpoints[0]) {
          const checkpoint = checkpoints.shift()!
          const negative = await readNegative('accumulated')
          onPreview?.(negative)
          if (checkpoint >= CHECK_FROM) {
            const patches = patchLight(negative)
            if (earlier && grainBetween(earlier, patches) < CLEAN) tracer.maxSamples = checkpoint
            earlier = patches
          }
        }
      } else {
        await nextFrame()
      }
    }

    const colors = await renderer.readRenderTargetPixelsAsync(colorTarget, 0, 0, width, height) as Uint16Array
    return { ...await readNegative('beauty'), colors }
  } finally {
    restore()
    target.dispose()
    colorTarget.dispose()
    tracer.dispose()
    renderer.dispose()
  }
}
