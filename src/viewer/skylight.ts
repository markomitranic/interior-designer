import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

type Equirect = { pixels: Float32Array, width: number, height: number }

const SKY_LAYER = 30
const FACE = 1024

export const SKY_LIGHT_WIDTH = 1024
export const SKY_VIEW_WIDTH = 4096

const SUN_DISTANCE = 1000
const SUN_RADIUS = Math.tan(THREE.MathUtils.degToRad(0.4)) * SUN_DISTANCE
const BELOW_HORIZON = 0.3

const unwrap = new THREE.ShaderMaterial({
  uniforms: { sky: { value: null } },
  vertexShader: `
    varying vec2 spot;
    void main() {
      spot = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    uniform samplerCube sky;
    varying vec2 spot;
    void main() {
      float around = (spot.x - 0.5) * 6.28318531;
      float up = (spot.y - 0.5) * 3.14159265;
      vec3 direction = vec3(cos(up) * cos(around), sin(up), cos(up) * sin(around));
      gl_FragColor = textureCube(sky, direction);
    }
  `,
  depthTest: false,
  depthWrite: false,
})

const luminance = (red: number, green: number, blue: number) => 0.2126 * red + 0.7152 * green + 0.0722 * blue

function unwrapped(renderer: THREE.WebGLRenderer, cube: THREE.CubeTexture, width: number): Equirect {
  const height = width / 2
  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType, depthBuffer: false })
  const quad = new FullScreenQuad(unwrap)
  const before = renderer.getRenderTarget()
  const pixels = new Float32Array(width * height * 4)

  unwrap.uniforms.sky.value = cube
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
  renderer.setRenderTarget(before)

  target.dispose()
  quad.dispose()
  return { pixels, width, height }
}

export function photographSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene, skies: THREE.Object3D[], from: THREE.Vector3, width: number) {
  const target = new THREE.WebGLCubeRenderTarget(FACE, { type: THREE.HalfFloatType })
  const camera = new THREE.CubeCamera(0.1, 5000, target)
  const { background } = scene

  camera.layers.set(SKY_LAYER)
  camera.position.copy(from)
  for (const sky of skies) sky.layers.enable(SKY_LAYER)
  scene.background = null
  camera.update(renderer, scene)
  scene.background = background
  for (const sky of skies) sky.layers.disable(SKY_LAYER)

  const photo = unwrapped(renderer, target.texture, width)
  target.dispose()
  return photo
}

export function plainSky(color: THREE.Color, horizon: THREE.Color): Equirect {
  const [width, height] = [256, 128]
  const pixels = new Float32Array(width * height * 4)
  const tone = new THREE.Color()

  for (let row = 0; row < height; row++) {
    tone.lerpColors(horizon, color, Math.max(0, row / height - 0.5) * 2)
    for (let column = 0; column < width; column++) tone.toArray(pixels, (row * width + column) * 4)
  }

  return { pixels, width, height }
}

function eachTexel({ width, height }: Equirect, visit: (index: number, up: number, solid: number) => void) {
  for (let row = 0; row < height; row++) {
    const angle = ((row + 0.5) / height - 0.5) * Math.PI
    const solid = Math.cos(angle) * (Math.PI / height) * (2 * Math.PI / width)
    for (let column = 0; column < width; column++) visit((row * width + column) * 4, Math.sin(angle), solid)
  }
}

function fillBelowHorizon(sky: Equirect) {
  const { pixels, width, height } = sky
  const start = Math.ceil(height / 2 + 1) * width * 4
  const tone = [0, 0, 0]
  for (let column = 0; column < width; column++) for (let channel = 0; channel < 3; channel++) tone[channel] += pixels[start + column * 4 + channel] / width * BELOW_HORIZON
  for (let index = 0; index < start; index += 4) pixels.set(tone, index)
}

function skylightOf({ pixels, ...size }: Equirect) {
  const light = new THREE.Color(0, 0, 0)
  eachTexel({ pixels, ...size }, (index, up, solid) => {
    if (up <= 0) return
    light.r += pixels[index] * up * solid
    light.g += pixels[index + 1] * up * solid
    light.b += pixels[index + 2] * up * solid
  })
  return light
}

function toTexture({ pixels, width, height }: Equirect, scale = 1) {
  const half = new Uint16Array(pixels.length)
  for (let index = 0; index < pixels.length; index += 4) {
    half[index] = THREE.DataUtils.toHalfFloat(Math.min(pixels[index] * scale, 65000))
    half[index + 1] = THREE.DataUtils.toHalfFloat(Math.min(pixels[index + 1] * scale, 65000))
    half[index + 2] = THREE.DataUtils.toHalfFloat(Math.min(pixels[index + 2] * scale, 65000))
    half[index + 3] = 15360
  }

  const texture = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.wrapS = THREE.RepeatWrapping
  texture.needsUpdate = true
  return texture
}

export function lightFrom(light: Equirect, skylight: number) {
  fillBelowHorizon(light)
  const falling = skylightOf(light)
  const scale = skylight / luminance(falling.r, falling.g, falling.b)
  return { environment: toTexture(light, scale), scale, falling: falling.multiplyScalar(scale) }
}

export function studioBackground(floor: THREE.Color, falling: THREE.Color, sun: THREE.ColorRepresentation, strength: number, from: THREE.Vector3) {
  const sunlight = new THREE.Color(sun).multiplyScalar(strength * from.y / from.length())
  return falling.clone().add(sunlight).multiply(floor).multiplyScalar(1 / Math.PI)
}

export function softSun(color: THREE.ColorRepresentation, strength: number, from: THREE.Vector3, centre: THREE.Vector3) {
  const spread = Math.PI * (SUN_RADIUS / SUN_DISTANCE) ** 2
  const sun = Object.assign(new THREE.RectAreaLight(color, strength / spread, SUN_RADIUS * 2, SUN_RADIUS * 2), { isCircular: true })
  sun.position.copy(centre).addScaledVector(from.clone().normalize(), SUN_DISTANCE)
  sun.lookAt(centre)
  sun.updateMatrixWorld()
  return sun
}

export const backgroundFrom = (view: Equirect, scale: number) => {
  fillBelowHorizon(view)
  return toTexture(view, scale)
}
