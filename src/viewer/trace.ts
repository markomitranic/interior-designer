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
