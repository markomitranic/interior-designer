declare module 'n8ao' {
  import type { Camera, Color, Scene, WebGLRenderTarget } from 'three'
  import { Pass } from 'three/examples/jsm/postprocessing/Pass.js'

  export class N8AOPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number)
    camera: Camera
    width: number
    height: number
    beautyRenderTarget: WebGLRenderTarget
    configuration: {
      aoRadius: number
      aoSamples: number
      denoiseSamples: number
      denoiseRadius: number
      distanceFalloff: number
      intensity: number
      color: Color
      gammaCorrection: boolean
      autoRenderBeauty: boolean
      accumulate: boolean
      halfRes: boolean
      depthBufferType: number
    }
    configureAOPass(depthBufferType: number, ortho: boolean): void
    configureDenoisePass(depthBufferType: number, ortho: boolean): void
    configureEffectCompositer(depthBufferType: number, ortho: boolean): void
    firstFrame(): void
  }
}
