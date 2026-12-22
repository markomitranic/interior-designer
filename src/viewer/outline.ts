import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { isShown } from './bounds'

const OUTLINE_LAYER = 29
const THICKNESS = 2
const VISIBLE_OPACITY = 0.95
const OCCLUDED_OPACITY = 0.3
const COLOUR = '#2f6df6'

const maskFragment = `
float sceneDepth = texture2D(tSceneDepth, gl_FragCoord.xy / maskResolution).r;
float eps = max(fwidth(gl_FragCoord.z) * 1.5, 2e-6);
float seen = gl_FragCoord.z <= sceneDepth + eps ? 1.0 : 0.0;
gl_FragColor = vec4(1.0, seen, 0.0, 1.0);
`

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const fragmentShader = `
uniform sampler2D tMask;
uniform vec2 resolution;
uniform vec3 color;
uniform float thickness;
uniform float visibleOpacity;
uniform float occludedOpacity;
varying vec2 vUv;

void main() {
  vec2 center = texture2D(tMask, vUv).rg;
  if (center.r >= 0.999) discard;

  vec2 texel = 1.0 / resolution;
  float minDist = thickness + 2.0;
  float seenWeight = 0.0;
  float totalWeight = 0.0;
  int reach = int(ceil(thickness + 1.0));

  for (int y = -5; y <= 5; y++) {
    if (abs(y) > reach) continue;
    for (int x = -5; x <= 5; x++) {
      if (abs(x) > reach) continue;
      float d = length(vec2(float(x), float(y)));
      if (d > thickness + 1.0) continue;

      vec2 sampleMask = texture2D(tMask, vUv + vec2(float(x), float(y)) * texel).rg;
      if (sampleMask.r > 0.05) {
        float edgeDist = max(0.0, d - sampleMask.r + 0.5);
        minDist = min(minDist, edgeDist);
        float w = 1.0 / (d * d + 0.25);
        seenWeight += (sampleMask.g / sampleMask.r) * w;
        totalWeight += w;
      }
    }
  }

  float outer = smoothstep(thickness + 0.5, thickness - 0.5, minDist);
  float coverage = outer * (1.0 - center.r);
  if (coverage <= 0.001) discard;

  float visible = totalWeight > 0.0 ? clamp(seenWeight / totalWeight, 0.0, 1.0) : 1.0;
  float opacity = mix(occludedOpacity, visibleOpacity, visible);
  gl_FragColor = vec4(color, coverage * opacity);
}
`

function srgbColour(hex: string) {
  const rgb = { r: 0, g: 0, b: 0 }
  new THREE.Color(hex).getRGB(rgb, THREE.SRGBColorSpace)
  return new THREE.Vector3(rgb.r, rgb.g, rgb.b)
}

function planesOf(mesh: THREE.Mesh) {
  const planes: THREE.Plane[] = []
  for (const material of [mesh.material].flat()) {
    for (const plane of material.clippingPlanes ?? []) {
      if (!planes.includes(plane)) planes.push(plane)
    }
  }
  return planes
}

function visibleMeshes(targets: THREE.Object3D[]) {
  const plain: THREE.Mesh[] = []
  const clipped = new Map<THREE.Plane, THREE.Mesh[]>()

  for (const target of targets) {
    if (!isShown(target)) continue
    target.traverseVisible(node => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || ![mesh.material].flat().some(material => material.visible)) return

      const planes = planesOf(mesh)
      if (!planes.length) {
        plain.push(mesh)
      } else {
        const list = clipped.get(planes[0]) ?? []
        list.push(mesh)
        clipped.set(planes[0], list)
      }
    })
  }

  return { plain, clipped }
}

export function createOutline(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const mask = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.UnsignedByteType,
    samples: 4,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })

  const maskUniforms = {
    tSceneDepth: { value: null as THREE.Texture | null },
    maskResolution: { value: new THREE.Vector2(1, 1) },
  }

  const maskMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false })
  maskMaterial.onBeforeCompile = shader => {
    shader.uniforms.tSceneDepth = maskUniforms.tSceneDepth
    shader.uniforms.maskResolution = maskUniforms.maskResolution
    shader.fragmentShader = `uniform sampler2D tSceneDepth;\nuniform vec2 maskResolution;\n${shader.fragmentShader.replace('#include <dithering_fragment>', maskFragment)}`
  }
  maskMaterial.customProgramCacheKey = () => 'selection-mask'

  const composite = new THREE.ShaderMaterial({
    uniforms: {
      tMask: { value: mask.texture },
      resolution: { value: new THREE.Vector2(1, 1) },
      color: { value: srgbColour(COLOUR) },
      thickness: { value: THICKNESS },
      visibleOpacity: { value: VISIBLE_OPACITY },
      occludedOpacity: { value: OCCLUDED_OPACITY },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })

  const quad = new FullScreenQuad(composite)
  const savedClear = new THREE.Color()

  function setSize(width: number, height: number) {
    mask.setSize(width, height)
    maskUniforms.maskResolution.value.set(width, height)
    composite.uniforms.resolution.value.set(width, height)
  }

  function renderBatch(camera: THREE.Camera, meshes: THREE.Mesh[], planes: THREE.Plane[] | null) {
    maskMaterial.clippingPlanes = planes
    for (const mesh of meshes) mesh.layers.enable(OUTLINE_LAYER)
    renderer.render(scene, camera)
    for (const mesh of meshes) mesh.layers.disable(OUTLINE_LAYER)
  }

  function render(camera: THREE.Camera, targets: THREE.Object3D[], sceneDepth: THREE.Texture) {
    const { plain, clipped } = visibleMeshes(targets)
    if (!plain.length && !clipped.size) return

    const { overrideMaterial, background } = scene
    const layers = camera.layers.mask
    const { autoClear } = renderer
    renderer.getClearColor(savedClear)
    const savedAlpha = renderer.getClearAlpha()

    maskUniforms.tSceneDepth.value = sceneDepth
    scene.overrideMaterial = maskMaterial
    scene.background = null
    camera.layers.set(OUTLINE_LAYER)
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(mask)
    renderer.clear()
    renderer.autoClear = false

    if (plain.length) renderBatch(camera, plain, null)
    for (const [plane, meshes] of clipped) renderBatch(camera, meshes, [plane])

    maskMaterial.clippingPlanes = null
    scene.overrideMaterial = overrideMaterial
    scene.background = background
    camera.layers.mask = layers
    renderer.setClearColor(savedClear, savedAlpha)

    renderer.setRenderTarget(null)
    composite.uniforms.thickness.value = Math.min(THICKNESS * renderer.getPixelRatio(), 4)
    quad.render(renderer)
    renderer.autoClear = autoClear
  }

  function dispose() {
    mask.dispose()
    maskMaterial.dispose()
    composite.dispose()
    quad.dispose()
  }

  return { setSize, render, dispose }
}
