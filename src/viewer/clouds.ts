import * as THREE from 'three'
import type { Weather } from '../kit/flags'
import { air, createAtmosphere } from './atmosphere'

const NOISE = 64

const { smoothstep } = THREE.MathUtils

export const weathers = {
  sunny: { coverage: 0.2, blanket: 0, bottom: 1.2, top: 2.4, thickness: 60, haze: 1, grey: 0 },
  cloudy: { coverage: 0.55, blanket: 0.35, bottom: 0.6, top: 1.9, thickness: 18, haze: 3, grey: 1 },
}

function random(seed: number) {
  let state = seed
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

function lattice(cells: number, next: () => number) {
  return Float32Array.from({ length: cells ** 3 * 3 }, next)
}

function worley(points: Float32Array, cells: number, x: number, y: number, z: number) {
  const [cx, cy, cz] = [x * cells, y * cells, z * cells]
  const [ix, iy, iz] = [Math.floor(cx), Math.floor(cy), Math.floor(cz)]
  let nearest = 1

  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const jx = (ix + dx + cells) % cells
    const jy = (iy + dy + cells) % cells
    const jz = (iz + dz + cells) % cells
    const at = ((jz * cells + jy) * cells + jx) * 3
    const ox = ix + dx + points[at] - cx
    const oy = iy + dy + points[at + 1] - cy
    const oz = iz + dz + points[at + 2] - cz
    nearest = Math.min(nearest, ox * ox + oy * oy + oz * oz)
  }

  return 1 - Math.sqrt(nearest)
}

function smooth(values: Float32Array, cells: number, x: number, y: number, z: number) {
  const [cx, cy, cz] = [x * cells, y * cells, z * cells]
  const [ix, iy, iz] = [Math.floor(cx), Math.floor(cy), Math.floor(cz)]
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  const [fx, fy, fz] = [fade(cx - ix), fade(cy - iy), fade(cz - iz)]
  const at = (dx: number, dy: number, dz: number) => values[(((iz + dz) % cells) * cells + ((iy + dy) % cells)) * cells + ((ix + dx) % cells)]
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t

  return lerp(
    lerp(lerp(at(0, 0, 0), at(1, 0, 0), fx), lerp(at(0, 1, 0), at(1, 1, 0), fx), fy),
    lerp(lerp(at(0, 0, 1), at(1, 0, 1), fx), lerp(at(0, 1, 1), at(1, 1, 1), fx), fy),
    fz,
  )
}

function noiseVolume() {
  const next = random(11)
  const points = [4, 8, 16, 32].map(cells => ({ cells, points: lattice(cells, next) }))
  const values = [2, 4, 8, 16, 32].map(cells => ({ cells, values: Float32Array.from({ length: cells ** 3 }, next) }))
  const raw = new Float32Array(NOISE ** 3 * 4)

  for (let z = 0; z < NOISE; z++) for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) {
    const [u, v, w] = [x / NOISE, y / NOISE, z / NOISE]
    const [w4, w8, w16, w32] = points.map(({ cells, points }) => worley(points, cells, u, v, w))
    const [v2, v4, v8, v16, v32] = values.map(({ cells, values }) => smooth(values, cells, u, v, w))
    const billows = v4 * 0.5 + v8 * 0.25 + v16 * 0.15 + v32 * 0.1
    const cells = w4 * 0.625 + w8 * 0.25 + w16 * 0.125
    const at = ((z * NOISE + y) * NOISE + x) * 4
    raw[at] = cells + billows * (1 - cells)
    raw[at + 1] = w8 * 0.625 + w16 * 0.25 + w32 * 0.125
    raw[at + 2] = v2 * 0.6 + v4 * 0.3 + v8 * 0.1
    raw[at + 3] = 1
  }

  const data = new Uint8Array(raw.length)
  for (let channel = 0; channel < 4; channel++) {
    let [low, high] = [Infinity, -Infinity]
    for (let at = channel; at < raw.length; at += 4) [low, high] = [Math.min(low, raw[at]), Math.max(high, raw[at])]
    for (let at = channel; at < raw.length; at += 4) data[at] = 255 * (raw[at] - low) / Math.max(high - low, 1e-6)
  }

  const texture = new THREE.Data3DTexture(data, NOISE, NOISE, NOISE)
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

const bake = new THREE.ShaderMaterial({
  uniforms: {
    noise: { value: null },
    sun: { value: new THREE.Vector3(0, 1, 0) },
    coverage: { value: 0 },
    blanket: { value: 0 },
    bottom: { value: 1 },
    top: { value: 2 },
    thickness: { value: 40 },
    haze: { value: 1 },
    sky: { value: null },
    grey: { value: 0 },
    dusk: { value: 0 },
    wind: { value: new THREE.Vector2() },
  },
  vertexShader: `
    uniform vec3 sun;
    uniform float haze;
    uniform float dusk;
    varying vec3 vWorldPosition;
    varying vec3 sunColor;
    varying vec3 fill;

    ${air}

    void main() {
      vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      vec3 glow = glowOfSky();
      float exposure = exposureFor(glow);
      sunColor = sunlightAt(vec3(0.0, GROUND + 4.0, 0.0)) * exposure * mix(1.0, 0.28, dusk);
      fill = mix(glow, vec3(dot(glow, vec3(0.2126, 0.7152, 0.0722))), 0.5) * exposure * mix(vec3(1.0), vec3(0.72, 0.74, 1.05), dusk);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform highp sampler3D noise;
    uniform vec3 sun;
    uniform float coverage;
    uniform float blanket;
    uniform float bottom;
    uniform float top;
    uniform float thickness;
    uniform float haze;
    uniform float grey;
    uniform float dusk;
    uniform vec2 wind;
    uniform samplerCube sky;
    varying vec3 vWorldPosition;
    varying vec3 sunColor;
    varying vec3 fill;

    ${air}

    const int STEPS = 56;
    const float FINE = 0.34;
    const int LIGHT_STEPS = 6;

    float night() {
      return 1.0 - smoothstep(-0.25, -0.02, sun.y);
    }

    vec3 deck() {
      float day = 0.74 + 0.2 * smoothstep(0.0, 0.8, sun.y);
      vec3 tone = mix(vec3(0.45, 0.62, 1.0), vec3(0.95, 0.98, 1.03), smoothstep(-0.09, 0.06, sun.y));
      return tone * day * smoothstep(-0.15, 0.1, sun.y) + vec3(0.006, 0.007, 0.01) * night();
    }

    float remap(float value, float low, float high) {
      return clamp((value - low) / (high - low), 0.0, 1.0);
    }

    float density(vec3 point) {
      float height = remap(length(point) - GROUND, bottom, top);
      vec3 drifted = point + vec3(wind.x, 0.0, wind.y);
      float spread = texture(noise, vec3(drifted.xz / 70.0, 0.37)).b;
      float cover = clamp(coverage * mix(0.55, 1.45, spread), 0.0, 1.0);
      float profile = smoothstep(0.0, 0.06, height) * (1.0 - smoothstep(0.3, 1.0, height));
      float base = texture(noise, drifted / 4.5).r;
      float shape = remap(base * profile, 1.0 - cover, 1.1 - cover);
      float layer = blanket * smoothstep(0.0, 0.1, height) * (1.0 - smoothstep(0.2, 0.75, height));
      if (shape <= 0.0) return layer;
      float detail = texture(noise, drifted / 0.8).g;
      float erosion = mix(detail, 1.0 - detail, smoothstep(0.0, 0.3, height)) * 0.35;
      return max(layer, remap(shape, erosion, 1.0));
    }

    float hash(vec2 seed) {
      vec3 p = fract(seed.xyx * vec3(0.1031, 0.1030, 0.0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    void main() {
      vec3 direction = normalize(vWorldPosition);
      vec3 clear = textureCube(sky, direction).rgb;
      vec3 hue = clear / max(dot(clear, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
      vec3 overcast = deck() * mix(vec3(1.0), mix(vec3(1.02, 0.96, 0.98), hue, 0.3), dusk);
      vec3 dark = vec3(0.0035, 0.0055, 0.012) * night();
      vec3 behind = mix(clear + dark, overcast * 0.95, grey * (1.0 - 0.85 * dusk));
      vec3 zenith = textureCube(sky, vec3(0.0, 1.0, 0.0)).rgb + dark;
      vec3 fromBelow = vec3(0.0, -0.15 * (1.0 - smoothstep(-0.025, 0.07, sun.y)), 0.0);
      vec3 lit = normalize(mix(sun + fromBelow, vec3(0.0, 1.0, 0.0), grey));

      vec3 light = vec3(0.0);
      float through = 1.0;
      float distance = 0.0;

      if (direction.y > 0.0 && coverage > 0.0) {
        vec3 origin = vec3(0.0, GROUND + 0.002, 0.0);
        float near = shell(origin, direction, GROUND + bottom);
        float far = min(shell(origin, direction, GROUND + top), near + 20.0);
        float stride = (far - near) / 40.0;
        float step = stride;
        float empty = 0.0;
        float travelled = near + stride * hash(gl_FragCoord.xy);
        float cosTheta = dot(direction, sun);
        float phase = mix(hg(cosTheta, 0.75), hg(cosTheta, -0.25), 0.35);
        float weight = 0.0;

        for (int i = 0; i < STEPS; i++) {
          if (travelled > far) break;
          vec3 point = origin + direction * travelled;
          float here = density(point);

          if (here > 0.0 && step == stride && grey < 1.0) {
            step = stride * FINE;
            travelled -= stride - step;
            empty = 0.0;
            continue;
          }

          if (here > 0.0) {
            empty = 0.0;
            float optical = 0.0;
            float reach = 0.04;
            vec3 towards = point;
            for (int j = 0; j < LIGHT_STEPS; j++) {
              towards += lit * reach;
              optical += density(towards) * reach;
              reach *= 1.7;
            }
            optical *= thickness;

            float scattered = 0.0;
            float energy = 1.0;
            for (int k = 0; k < 3; k++) {
              scattered += energy * exp(-optical * energy) * mix(phase, 1.0 / (4.0 * PI), 1.0 - energy);
              energy *= 0.5;
            }

            float height = remap(length(point) - GROUND, bottom, top);
            vec3 diffuse = mix(mix(clear * 0.45, fill, smoothstep(-0.02, 0.15, sun.y) * 0.6 + 0.4), overcast * 1.25, grey) / (1.0 + 0.1 * optical);
            diffuse = mix(diffuse, diffuse * 0.6 + (clear * 0.8 + sunColor * 0.08) * vec3(1.08, 1.0, 0.8) * exp(-optical * 0.35), grey * dusk);
            vec3 source = (sunColor * scattered + zenith * mix(0.3, 0.8, height)) * (1.0 - grey) + diffuse;

            float absorbed = 1.0 - exp(-here * thickness * step);
            light += through * source * absorbed;
            distance += through * absorbed * travelled;
            weight += through * absorbed;
            through *= 1.0 - absorbed;
            if (through < 0.01) break;
          } else if (step < stride && ++empty > 2.0) {
            step = stride;
          }

          travelled += step;
        }

        distance /= max(weight, 1e-4);
      }

      vec3 clouded = light + behind * through;
      float veiled = 1.0 - exp(-distance / mix(30.0, 22.0, grey));
      gl_FragColor = vec4(mix(clouded, behind, veiled * (1.0 - through)), through * (1.0 - grey));
    }
  `,
  side: THREE.BackSide,
  depthTest: false,
  depthWrite: false,
})

export type Clouds = ReturnType<typeof createClouds>

export function createClouds() {
  const target = new THREE.WebGLCubeRenderTarget(1, { type: THREE.HalfFloatType, depthBuffer: false })
  const camera = new THREE.CubeCamera(0.1, 10, target)
  const atmosphere = createAtmosphere()
  const studio = new THREE.Scene().add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), bake))
  let noise: THREE.Data3DTexture | null = null

  return {
    texture: target.texture,
    clearSky: atmosphere.texture,
    bake(renderer: THREE.WebGLRenderer, size: number, settings: { sun: THREE.Vector3, weather: Weather, drift: number }) {
      noise ??= noiseVolume()
      if (target.width !== size) target.setSize(size, size)
      const { uniforms } = bake
      const look = weathers[settings.weather]
      uniforms.noise.value = noise
      uniforms.sun.value.copy(settings.sun).normalize()
      uniforms.coverage.value = look.coverage
      const altitude = THREE.MathUtils.radToDeg(Math.asin(uniforms.sun.value.y))
      const dusk = smoothstep(altitude, -7, -1) * (1 - smoothstep(altitude, 4, 14))
      uniforms.dusk.value = dusk
      uniforms.blanket.value = look.blanket * (1 - 0.65 * dusk)
      uniforms.bottom.value = look.bottom
      uniforms.top.value = look.top
      uniforms.thickness.value = look.thickness
      uniforms.haze.value = look.haze
      uniforms.sky.value = atmosphere.texture
      uniforms.grey.value = look.grey
      uniforms.wind.value.set(settings.drift * 0.8, settings.drift * 0.6)
      if (look.grey < 1 || dusk > 0) atmosphere.bake(renderer, uniforms.sun.value, look.haze)
      camera.update(renderer, studio)
    },
  }
}
