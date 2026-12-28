import * as THREE from 'three'
import type { Weather } from '../kit/flags'
import { air } from './atmosphere'
import { createClouds, weathers } from './clouds'
import moonPhoto from './moon.jpg'

const DOME = 1000
const MOON_DISTANCE = 900
const MOON_RADIUS = Math.tan(THREE.MathUtils.degToRad(0.26 * 7)) * MOON_DISTANCE
const MOON = { high: new THREE.Color(0.96, 0.95, 0.91), low: new THREE.Color(1, 0.74, 0.32) }
const STARS = 1800
const QUICK = 256
const SHARP = 1024
const SETTLED = 250
const DRIFT_PER_HOUR = 3

function domeMaterial(sky: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { sky: { value: sky }, sun: { value: new THREE.Vector3() }, haze: { value: 1 }, disc: { value: 1 } },
    vertexShader: `
      uniform vec3 sun;
      uniform float haze;
      varying vec3 vWorldPosition;
      varying vec3 tint;

      ${air}

      void main() {
        vec3 light = sunlightAt(vec3(0.0, GROUND + 0.05, 0.0));
        tint = light / max(max(light.r, max(light.g, light.b)), 1e-6);
        vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      uniform samplerCube sky;
      uniform vec3 sun;
      uniform float disc;
      varying vec3 vWorldPosition;
      varying vec3 tint;

      const float SUN_RADIUS = 0.0138;

      void main() {
        vec3 direction = normalize(vWorldPosition - cameraPosition);
        vec4 baked = textureCube(sky, direction);
        float angle = acos(clamp(dot(direction, sun), -1.0, 1.0));
        float clear = textureCube(sky, sun).a * disc * smoothstep(-0.03, 0.01, sun.y) * smoothstep(-0.004, 0.004, direction.y);
        float core = (1.0 - smoothstep(SUN_RADIUS * 0.8, SUN_RADIUS, angle)) * 60.0 * baked.a;
        float bloom = exp(-angle / 0.02) * 6.0 + exp(-angle / 0.07) * 0.9;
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

function moonMaterial(sky: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { sun: { value: new THREE.Vector3() }, glow: { value: 1 }, tint: { value: new THREE.Color() }, map: { value: null }, mapped: { value: 0 }, sky: { value: sky } },
    vertexShader: `
      varying vec3 facing;
      varying vec3 surface;
      varying vec3 seen;
      void main() {
        facing = normalize(mat3(modelMatrix) * normal);
        surface = normal;
        seen = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sun;
      uniform float glow;
      uniform vec3 tint;
      uniform sampler2D map;
      uniform float mapped;
      uniform samplerCube sky;
      varying vec3 facing;
      varying vec3 surface;
      varying vec3 seen;

      const float pi = 3.141592653589793;

      void main() {
        vec2 spot = vec2(0.5 + atan(surface.x, surface.z) / (2.0 * pi), 0.5 - asin(clamp(surface.y, -1.0, 1.0)) / pi);
        vec3 albedo = mapped > 0.5 ? texture2D(map, spot).rgb / 0.7 : vec3(1.0);
        float relief = dot(albedo, vec3(0.333)) - 1.0;
        float lit = smoothstep(-0.05, 0.1, dot(facing, sun) + relief * 0.06);
        float clear = textureCube(sky, normalize(seen)).a;
        gl_FragColor = vec4(tint * albedo * (lit * 0.95 * glow + 0.05) * clear, 1.0);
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

async function moonMap() {
  const bitmap = await createImageBitmap(await (await fetch(moonPhoto)).blob())
  const texture = new THREE.Texture(bitmap)
  texture.flipY = false
  texture.needsUpdate = true
  return texture
}

function starMaterial(sky: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { sky: { value: sky }, shown: { value: 0 } },
    vertexShader: `
      uniform samplerCube sky;
      varying float clear;
      void main() {
        clear = texture(sky, normalize(position)).a;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 1.6;
      }
    `,
    fragmentShader: `
      uniform float shown;
      varying float clear;
      void main() {
        gl_FragColor = vec4(0.74, 0.79, 1.0, shown * clear);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}

function starField(sky: THREE.Texture) {
  const points: number[] = []
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  while (points.length < STARS * 3) {
    const direction = new THREE.Vector3(next() * 2 - 1, next(), next() * 2 - 1)
    if (direction.lengthSq() > 1 || direction.y < 0.04) continue
    points.push(...direction.normalize().multiplyScalar(DOME * 0.95).toArray())
  }

  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return new THREE.Points(geometry, starMaterial(sky))
}

export function createHeavens(onChange: () => void) {
  const clouds = createClouds()
  const sky = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), domeMaterial(clouds.texture))
  sky.name = 'Sky'
  sky.scale.setScalar(DOME)
  sky.renderOrder = -6

  const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_RADIUS, 32, 16), moonMaterial(clouds.texture))
  moon.name = 'Moon'
  moon.renderOrder = -5

  let mapping: Promise<void> | null = null
  moon.onBeforeRender = () => {
    mapping ??= moonMap().then(texture => {
      moon.material.uniforms.map.value = texture
      moon.material.uniforms.mapped.value = 1
      onChange()
    }, () => {})
  }

  const stars = starField(clouds.texture)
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
  let sharp = SHARP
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
    clearSky: clouds.clearSky,
    set({ sun, moonFrom, night, moonGlow, hours, weather }: { sun: THREE.Vector3, moonFrom: THREE.Vector3, night: number, moonGlow: number, hours: number, weather: Weather }) {
      Object.assign(baking, { weather, drift: hours * DRIFT_PER_HOUR })
      baking.sun.copy(sun)
      const playing = baked !== 0 && performance.now() - bakedAt < SETTLED
      baked = 0
      wanted = playing ? QUICK : sharp
      clearTimeout(settling)
      if (playing) settling = setTimeout(() => {
        wanted = sharp
        onChange()
      }, SETTLED)
      const { uniforms } = sky.material
      uniforms.sun.value.copy(sun).normalize()
      uniforms.haze.value = weathers[weather].haze
      const clear = weather === 'sunny'
      moon.position.copy(moonFrom).normalize().multiplyScalar(MOON_DISTANCE)
      moon.lookAt(0, 0, 0)
      moon.visible = clear && moonFrom.y > -0.02
      const shader = moon.material as THREE.ShaderMaterial
      shader.uniforms.sun.value.copy(sun).normalize()
      shader.uniforms.glow.value = moonGlow
      shader.uniforms.tint.value.copy(MOON.low).lerp(MOON.high, THREE.MathUtils.smoothstep(moon.position.y / MOON_DISTANCE, 0, 0.3))
      stars.material.uniforms.shown.value = night
      stars.visible = clear && night > 0.01
    },
    sharpen() {
      wanted = SHARP
    },
    setSharpness(size: number) {
      if (size === sharp) return
      sharp = size
      wanted = size
    },
    showSunDisc(shown: boolean) {
      sky.material.uniforms.disc.value = shown ? 1 : 0
    },
  }
}
