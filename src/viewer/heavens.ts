import * as THREE from 'three'
import type { Weather } from '../kit/flags'
import { air, createClouds, weathers } from './clouds'

const DOME = 1000
const MOON_DISTANCE = 900
const MOON_RADIUS = Math.tan(THREE.MathUtils.degToRad(0.26 * 5)) * MOON_DISTANCE
const STARS = 1800
const QUICK = 256
const SHARP = 1024
const SETTLED = 250
const DRIFT_PER_HOUR = 3

function domeMaterial(sky: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { sky: { value: sky }, sun: { value: new THREE.Vector3() }, turbidity: { value: 2 }, disc: { value: 1 } },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      uniform samplerCube sky;
      uniform vec3 sun;
      uniform float turbidity;
      uniform float disc;
      varying vec3 vWorldPosition;

      ${air}

      const float SUN_RADIUS = 0.0138;

      void main() {
        vec3 direction = normalize(vWorldPosition - cameraPosition);
        vec4 baked = textureCube(sky, direction);
        float angle = acos(clamp(dot(direction, sun), -1.0, 1.0));
        float clear = textureCube(sky, sun).a * disc * smoothstep(-0.03, 0.01, sun.y) * smoothstep(-0.004, 0.004, direction.y);
        vec3 light = extinction(max(sun.y, 0.0), turbidity);
        vec3 tint = light / max(light.r, max(light.g, light.b));
        float core = (1.0 - smoothstep(SUN_RADIUS * 0.8, SUN_RADIUS, angle)) * 60.0 * baked.a;
        float bloom = exp(-angle / 0.012) * 2.5 + exp(-angle / 0.06) * 0.35;
        gl_FragColor = vec4(baked.rgb + tint * (core + bloom) * clear, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
}

function moonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { sun: { value: new THREE.Vector3() }, glow: { value: 1 } },
    vertexShader: `
      varying vec3 facing;
      varying vec3 surface;
      void main() {
        facing = normalize(mat3(modelMatrix) * normal);
        surface = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sun;
      uniform float glow;
      varying vec3 facing;
      varying vec3 surface;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
          f.z);
      }

      float fbm(vec3 p) {
        return noise(p) * 0.5 + noise(p * 2.03) * 0.25 + noise(p * 4.01) * 0.15 + noise(p * 8.1) * 0.1;
      }

      void main() {
        float seas = smoothstep(0.46, 0.62, fbm(surface * 1.8 + vec3(4.1, 1.3, 0.0)));
        float albedo = mix(1.0, 0.5, seas) * mix(0.85, 1.1, fbm(surface * 11.0));
        float lit = smoothstep(-0.03, 0.06, dot(facing, sun));
        gl_FragColor = vec4(vec3(0.96, 0.95, 0.91) * albedo * lit * 0.95 * glow, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}

function starField() {
  const points: number[] = []
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  while (points.length < STARS * 3) {
    const direction = new THREE.Vector3(next() * 2 - 1, next(), next() * 2 - 1)
    if (direction.lengthSq() > 1 || direction.y < 0.04) continue
    points.push(...direction.normalize().multiplyScalar(DOME * 0.95).toArray())
  }

  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }))
}

export function createHeavens(onChange: () => void) {
  const clouds = createClouds()
  const sky = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), domeMaterial(clouds.texture))
  sky.name = 'Sky'
  sky.scale.setScalar(DOME)
  sky.renderOrder = -6

  const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_RADIUS, 32, 16), moonMaterial())
  moon.name = 'Moon'
  moon.renderOrder = -5

  const stars = starField()
  stars.name = 'Stars'
  stars.renderOrder = -5

  const group = new THREE.Group()
  group.add(sky, moon, stars)
  for (const part of group.children) {
    part.userData.shadow = false
    part.frustumCulled = false
  }

  const baking = { sun: new THREE.Vector3(0, 1, 0), weather: 'sunny' as Weather, drift: 0 }
  let baked = 0
  let bakedAt = -Infinity
  let wanted = SHARP
  let settling: ReturnType<typeof setTimeout> | undefined
  sky.onBeforeRender = renderer => {
    if (baked === wanted) return
    clouds.bake(renderer, wanted, baking)
    baked = wanted
    bakedAt = performance.now()
  }

  return {
    group,
    sky,
    set({ sun, moonFrom, night, moonGlow, hours, weather }: { sun: THREE.Vector3, moonFrom: THREE.Vector3, night: number, moonGlow: number, hours: number, weather: Weather }) {
      Object.assign(baking, { weather, drift: hours * DRIFT_PER_HOUR })
      baking.sun.copy(sun)
      const playing = baked !== 0 && performance.now() - bakedAt < SETTLED
      baked = 0
      wanted = playing ? QUICK : SHARP
      clearTimeout(settling)
      if (playing) settling = setTimeout(() => {
        wanted = SHARP
        onChange()
      }, SETTLED)
      const { uniforms } = sky.material
      uniforms.sun.value.copy(sun).normalize()
      uniforms.turbidity.value = weathers[weather].turbidity
      const clear = weather === 'sunny'
      moon.position.copy(moonFrom).normalize().multiplyScalar(MOON_DISTANCE)
      moon.lookAt(0, 0, 0)
      moon.visible = clear && moonFrom.y > -0.02
      const shader = moon.material as THREE.ShaderMaterial
      shader.uniforms.sun.value.copy(sun).normalize()
      shader.uniforms.glow.value = moonGlow
      stars.material.opacity = night
      stars.visible = clear && night > 0.01
    },
    sharpen() {
      wanted = SHARP
    },
    showSunDisc(shown: boolean) {
      sky.material.uniforms.disc.value = shown ? 1 : 0
    },
  }
}
