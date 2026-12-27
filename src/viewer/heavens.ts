import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'

const DOME = 1000
const MOON_DISTANCE = 900
const MOON_RADIUS = Math.tan(THREE.MathUtils.degToRad(0.26)) * MOON_DISTANCE
const STARS = 1800
const SECONDS_PER_HOUR = 3600

function moonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { sun: { value: new THREE.Vector3() }, glow: { value: 1 } },
    vertexShader: `
      varying vec3 facing;
      void main() {
        facing = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sun;
      uniform float glow;
      varying vec3 facing;
      void main() {
        float lit = smoothstep(-0.05, 0.15, dot(facing, sun));
        gl_FragColor = vec4(vec3(0.92, 0.93, 0.88) * (0.04 + lit * 1.6) * glow, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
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

export function createHeavens() {
  const sky = new Sky()
  sky.name = 'Sky'
  sky.scale.setScalar(DOME)
  sky.renderOrder = -6
  sky.material.fog = false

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

  return {
    group,
    sky,
    set({ sun, moonFrom, night, moonGlow, hours }: { sun: THREE.Vector3, moonFrom: THREE.Vector3, night: number, moonGlow: number, hours: number }) {
      const { uniforms } = sky.material
      uniforms.sunPosition.value.copy(sun)
      uniforms.time.value = hours * SECONDS_PER_HOUR
      moon.position.copy(moonFrom).normalize().multiplyScalar(MOON_DISTANCE)
      moon.visible = moonFrom.y > -0.02
      const shader = moon.material as THREE.ShaderMaterial
      shader.uniforms.sun.value.copy(sun).normalize()
      shader.uniforms.glow.value = moonGlow
      stars.material.opacity = night
      stars.visible = night > 0.01
    },
    showSunDisc(shown: boolean) {
      sky.material.uniforms.showSunDisc.value = shown ? 1 : 0
    },
  }
}
