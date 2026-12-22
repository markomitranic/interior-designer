import * as THREE from 'three'
import { StructTypeNode, WebGPURenderer } from 'three/webgpu'
import { initUNetFromURL } from 'oidn-webgpu'
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker'

export type TraceProgress = {
  stage: 'building' | 'compiling' | 'rendering' | 'denoising'
  progress: number | null
}

export type Trace = {
  width: number
  height: number
  samples: number
  exposure: number
  type?: 'image/png' | 'image/jpeg' | 'image/webp'
  quality?: number
  canvas?: HTMLCanvasElement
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

const MIDDLE_GREY = 0.18
const BRIGHTEST = 64
const METER_AFTER = 4
const MAX_BOUNCES = 8
const MAX_LAYERS = 48
const FRAME_BUDGET = 3_050_400

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const yieldTask = () => new Promise<void>(resolve => setTimeout(resolve, 0))

async function meter(renderer: WebGPURenderer, tracer: WebGPUPathTracer) {
  const target = new THREE.RenderTarget(1, 1, { type: THREE.FloatType })

  try {
    tracer.renderTo(target, { output: 'accumulated' })
    const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height) as Float32Array
    let sum = 0
    let count = 0

    for (let index = 0; index < pixels.length; index += 4 * 5) {
      const light = 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2]
      sum += Math.log(Math.max(light, 0.002))
      count++
    }

    return Math.exp(sum / count)
  } finally {
    target.dispose()
  }
}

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

export async function trace(scene: THREE.Scene, camera: THREE.Camera, { width, height, samples, exposure, type = 'image/png', quality = 0.92, canvas = document.createElement('canvas'), onProgress, signal }: Trace) {
  canvas.width = width
  canvas.height = height

  const renderer = new WebGPURenderer({ canvas, antialias: false })
  await renderer.init()
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = exposure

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

  const state: { stage: TraceProgress['stage'], complete: boolean } = { stage: 'building', complete: false }
  let metered = false
  let meterPending: Promise<void> | null = null

  tracer.addEventListener('progress', ({ stage, samples: counts }) => {
    state.stage = stage
    if (metered || stage !== 'rendering' || !counts || counts.avg < METER_AFTER) return
    metered = true
    meterPending = meter(renderer, tracer).then(average => {
      const gain = Math.min(Math.max(MIDDLE_GREY / (average * exposure), 1), BRIGHTEST)
      renderer.toneMappingExposure = exposure * gain
    })
  })
  tracer.setDenoiser(new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: '/oidn/rt_hdr_alb_nrm.tza' }))

  const restore = unlitAsLight(scene)

  try {
    await tracer.setScene(scene, camera)
    signal?.throwIfAborted()

    tracer.addEventListener('complete', () => { state.complete = true })

    const queue = (renderer.backend as { device?: GPUDevice }).device?.queue
    let previousBatch = Promise.resolve()

    while (!state.complete) {
      signal?.throwIfAborted()
      tracer.renderSample()
      if (state.complete) break

      if (state.stage === 'rendering' && queue) {
        const currentBatch = queue.onSubmittedWorkDone()
        await previousBatch
        previousBatch = currentBatch
        await yieldTask()
      } else {
        await nextFrame()
      }
    }

    await meterPending
    tracer.renderTo(null, { output: 'beauty' })
    await queue?.onSubmittedWorkDone()

    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not take a picture.')), type, quality))
  } finally {
    restore()
    tracer.dispose()
    renderer.dispose()
  }
}
