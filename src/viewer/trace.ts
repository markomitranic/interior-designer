import * as THREE from 'three'
import { StructTypeNode, WebGPURenderer } from 'three/webgpu'
import { loadDenoiser, type GPUImageData } from 'oidn-webgpu'
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker'
import { realBulbs } from './bulbs'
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
const CHECKPOINTS = [2, 8, 24, 48, 96, 144]
const CHECK_FROM = 24
const PATCH = 32
const CLEAN = 0.016
const METERED_AT = 4
const STRAY_LIGHT = 12
const BLINDING = 200
const MIDDLE_GREY = 0.18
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

type Pass = {
  color: GPUImageData
  albedo?: GPUImageData
  normal?: GPUImageData
  progress: (output: GPUImageData, data: undefined, region: unknown, index: number, count: number) => void
  done: (output: GPUImageData) => void
}

const middleOf = (patches: Float32Array) => Math.max(patches.toSorted()[patches.length >> 1], 1e-5)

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
  let level = MIDDLE_GREY
  let failure: unknown = null

  async function denoiserInThisLight(url: string, { device }: { device: GPUDevice }) {
    const unet = await loadDenoiser(url, { device, hdr: true })

    function tileExecute({ color, albedo, normal, progress, done }: Pass) {
      const pass = new AbortController()
      unet.denoise({ color, albedo, normal }, {
        inputScale: MIDDLE_GREY / level,
        signal: pass.signal,
        progress: ({ output, region, index, count }) => progress(output, undefined, region, index, count),
      }).then(({ output }) => done(output)).catch(error => { if (!pass.signal.aborted) failure = error })
      return () => pass.abort()
    }

    return { tileExecute, dispose: () => unet.dispose() }
  }

  const denoiser = new OIDNDenoiser({ initUNetFromURL: denoiserInThisLight, auxWeightsUrl: '/oidn/rt_hdr_alb_nrm.tza' })
  denoiser.addEventListener('error', ({ error }) => { failure = error })
  tracer.setDenoiser(denoiser)
  oneGroupPerMaterial(scene)
  const dimBulbs = realBulbs(scene)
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
    let metered = false

    while (!state.complete) {
      signal?.throwIfAborted()
      if (failure) throw failure
      tracer.renderSample()
      if (state.complete) break

      if (state.stage === 'rendering' && queue) {
        const currentBatch = queue.onSubmittedWorkDone()
        await previousBatch
        previousBatch = currentBatch
        await yieldTask()
        if (!metered) {
          if (state.samples < METERED_AT) continue
          level = middleOf(patchLight(await readNegative('accumulated')))
          tracer.clampIndirect = level * STRAY_LIGHT
          tracer.clampDirect = level * BLINDING
          state.samples = 0
          metered = true
        } else if (state.samples >= checkpoints[0]) {
          const checkpoint = checkpoints.shift()!
          const negative = await readNegative('accumulated')
          onPreview?.(negative)
          if (checkpoint >= CHECK_FROM) {
            const patches = patchLight(negative)
            level = middleOf(patches)
            if (earlier && grainBetween(earlier, patches) < CLEAN) tracer.maxSamples = checkpoint
            earlier = patches
          }
        }
      } else {
        await nextFrame()
      }
    }

    return await readNegative('beauty')
  } finally {
    restore()
    dimBulbs()
    target.dispose()
    tracer.dispose()
    renderer.dispose()
  }
}
