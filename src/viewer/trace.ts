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
const LONGER_AFTER = 4
const LONGEST = 4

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
    mesh.material = new THREE.MeshStandardMaterial({ color: '#000000', emissive: material.color, emissiveMap: material.map, side: material.side, transparent: material.transparent, opacity: material.opacity })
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

export async function trace(scene: THREE.Scene, camera: THREE.Camera, { width, height, samples, exposure, canvas = document.createElement('canvas'), onProgress, signal }: Trace) {
  canvas.width = width
  canvas.height = height

  const renderer = new WebGPURenderer({ canvas, antialias: false, trackTimestamp: true })
  await renderer.init()
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = exposure

  const tracer = new WebGPUPathTracer(renderer)
  tracer.maxSamples = samples
  tracer.renderDelay = 0
  tracer.fadeDuration = 0
  tracer.minSamples = 1
  tracer.dynamicLowRes = false
  tracer.setBVHWorker(GenerateMeshBVHWorker)
  if (onProgress) tracer.addEventListener('progress', onProgress)

  let metered = false
  tracer.addEventListener('progress', ({ stage, samples: counts }) => {
    if (metered || stage !== 'rendering' || !counts || counts.avg < METER_AFTER) return
    metered = true
    meter(renderer, tracer).then(average => {
      const gain = Math.min(Math.max(MIDDLE_GREY / (average * exposure), 1), BRIGHTEST)
      renderer.toneMappingExposure = exposure * gain
      tracer.maxSamples = Math.round(samples * Math.min(Math.max(gain / LONGER_AFTER, 1), LONGEST))
    })
  })
  tracer.setDenoiser(new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: '/oidn/rt_hdr_alb_nrm.tza' }))

  const restore = unlitAsLight(scene)

  try {
    await tracer.setScene(scene, camera)
    signal?.throwIfAborted()

    await new Promise<void>((resolve, reject) => {
      let drawn = false
      tracer.addEventListener('complete', () => {
        drawn = true
        resolve()
      })
      const step = () => {
        if (drawn) return
        if (signal?.aborted) return reject(signal.reason)
        tracer.renderSample()
        requestAnimationFrame(step)
      }
      step()
    })

    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not take a picture.')), 'image/png'))
  } finally {
    restore()
    tracer.dispose()
    renderer.dispose()
  }
}
