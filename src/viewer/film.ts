import { N8AOPass } from 'n8ao'
import * as THREE from 'three'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createGlow } from './glow'
import { createGrid, type FloorPlane } from './grid'
import type { Mirrors } from './mirrors'
import { createOutline } from './outline'
import type { Quality } from './pace'

type Marks = { objects: THREE.Object3D[], colour: string, clashes: THREE.Vector3[] }

const look = {
  aoRadius: 0.9,
  distanceFalloff: 0.6,
  intensity: 4,
  denoiseRadius: 10,
  gammaCorrection: false,
  autoRenderBeauty: false,
}

const live = { ...look, aoSamples: 16, denoiseSamples: 8, accumulate: true }

const atOnce = { ...look, aoSamples: 64, denoiseSamples: 16, accumulate: false }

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

type Cull = { hide: () => () => void, test: (camera: THREE.Camera) => void }

type Stock = { renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight, mirrors: Mirrors, quality: Quality, print?: THREE.WebGLRenderTarget, cull?: Cull }

export function createFilm({ renderer, scene, sun, mirrors, quality, print, cull }: Stock) {
  const size = new THREE.Vector2()
  const exposed = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) })
  const shaded = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const developed = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })

  const occlusion = new N8AOPass(scene, new THREE.PerspectiveCamera(), 1, 1)
  occlusion.beautyRenderTarget.dispose()
  occlusion.beautyRenderTarget = exposed
  Object.assign(occlusion.configuration, print ? atOnce : live, { halfRes: quality.shade === 'half' })

  const output = new OutputPass()
  const grid = createGrid(renderer)
  const outline = print ? null : createOutline(renderer, scene)
  const glow = print ? null : createGlow(renderer)

  function fitTo(width: number, height: number) {
    if (size.x === width && size.y === height) return
    size.set(width, height)
    shaded.setSize(width, height)
    developed.setSize(width, height)
    occlusion.setSize(width, height)
    outline?.setSize(width, height)
  }

  function render(camera: THREE.Camera, floor: FloorPlane | null, marks?: Marks) {
    const { x, y } = print ? new THREE.Vector2(print.width, print.height) : renderer.getDrawingBufferSize(new THREE.Vector2())
    const scale = print ? 1 : Math.min(1, quality.pixelRatio / renderer.getPixelRatio())
    fitTo(Math.round(x * scale), Math.round(y * scale))
    aimAt(occlusion, camera)

    const { shadowMap } = renderer
    const recast = shadowMap.needsUpdate
    shadowMap.needsUpdate = recast && quality.shadows
    sun.shadow.intensity = quality.shadows ? 1 : 0

    const showGlass = mirrors.reflect(camera, size, quality.mirrors, !print)
    const reveal = cull && !recast ? cull.hide() : () => {}
    renderer.setRenderTarget(exposed)
    renderer.render(scene, camera)
    cull?.test(camera)
    reveal()
    showGlass()
    if (!print) mirrors.watch(camera, exposed.depthTexture!, size)
    shadowMap.needsUpdate = recast && !quality.shadows
    if (quality.shade !== 'none') occlusion.render(renderer, shaded, exposed, 0, false)
    output.renderToScreen = !print && !floor
    output.render(renderer, floor ? developed : print ?? developed, quality.shade === 'none' ? exposed : shaded, 0, false)
    if (floor) grid.render(camera, floor, developed, exposed.depthTexture!, print ?? null)
    if (marks?.clashes.length) glow?.render(camera, marks.clashes, exposed.depthTexture!)
    if (marks?.objects.length) outline?.render(camera, marks.objects, exposed.depthTexture!, marks.colour)
    renderer.setRenderTarget(null)
  }

  function dispose() {
    exposed.depthTexture?.dispose()
    exposed.dispose()
    shaded.dispose()
    developed.dispose()
    grid.dispose()
    occlusion.dispose()
    output.dispose()
    outline?.dispose()
    glow?.dispose()
  }

  return { render, restart: () => occlusion.firstFrame(), dispose }
}
