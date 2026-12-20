import { N8AOPass } from 'n8ao'
import * as THREE from 'three'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

const occlusionLook = {
  aoRadius: 0.9,
  distanceFalloff: 0.6,
  intensity: 4,
  aoSamples: 16,
  denoiseSamples: 8,
  denoiseRadius: 10,
  gammaCorrection: false,
  autoRenderBeauty: false,
  accumulate: true,
}

const isOrtho = (camera: THREE.Camera) => (camera as THREE.OrthographicCamera).isOrthographicCamera === true

function aimAt(occlusion: N8AOPass, camera: THREE.Camera) {
  if (occlusion.camera === camera) return
  const reshape = isOrtho(occlusion.camera) !== isOrtho(camera)
  occlusion.camera = camera
  if (!reshape) return

  const { depthBufferType } = occlusion.configuration
  occlusion.configureAOPass(depthBufferType, isOrtho(camera))
  occlusion.configureDenoisePass(depthBufferType, isOrtho(camera))
  occlusion.configureEffectCompositer(depthBufferType, isOrtho(camera))
}

export function createFilm(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const size = new THREE.Vector2()
  const exposed = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) })
  const shaded = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })

  const occlusion = new N8AOPass(scene, new THREE.PerspectiveCamera(), 1, 1)
  occlusion.beautyRenderTarget.dispose()
  occlusion.beautyRenderTarget = exposed
  Object.assign(occlusion.configuration, occlusionLook)

  const output = new OutputPass()
  output.renderToScreen = true

  function fitTo(width: number, height: number) {
    if (size.x === width && size.y === height) return
    size.set(width, height)
    shaded.setSize(width, height)
    occlusion.setSize(width, height)
  }

  function render(camera: THREE.Camera) {
    const { x, y } = renderer.getDrawingBufferSize(new THREE.Vector2())
    fitTo(x, y)
    aimAt(occlusion, camera)

    renderer.setRenderTarget(exposed)
    renderer.render(scene, camera)
    occlusion.render(renderer, shaded, exposed, 0, false)
    output.render(renderer, exposed, shaded, 0, false)
  }

  function dispose() {
    exposed.depthTexture?.dispose()
    exposed.dispose()
    shaded.dispose()
    occlusion.dispose()
    output.dispose()
  }

  return { render, restart: () => occlusion.firstFrame(), dispose }
}
