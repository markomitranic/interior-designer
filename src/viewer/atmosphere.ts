import * as THREE from 'three'

const SIZE = 64

export const air = `
  const float PI = 3.141592653589793;
  const float GROUND = 6360.0;
  const float SPACE = 6460.0;
  const vec3 RAYLEIGH = vec3(6.6, 13.9, 31.5) * 1e-3;
  const vec3 OZONE = vec3(2.0, 1.5, 0.1) * 1e-3;
  const float MIE = 3.996e-3;
  const float MIE_LOST = 4.44e-3;
  const int LOOK_STEPS = 32;
  const int SUN_STEPS = 16;

  float shell(vec3 origin, vec3 direction, float radius) {
    float b = dot(origin, direction);
    float c = dot(origin, origin) - radius * radius;
    return -b + sqrt(max(0.0, b * b - c));
  }

  vec3 airAt(vec3 point) {
    float height = max(0.0, length(point) - GROUND);
    return vec3(exp(-height / 8.0), exp(-height / 1.2) * haze, max(0.0, 1.0 - abs(height - 25.0) / 15.0));
  }

  vec3 lostIn(vec3 air) {
    return RAYLEIGH * air.x + MIE_LOST * air.y + OZONE * air.z;
  }

  vec3 sunlightAt(vec3 point) {
    float along = dot(point, sun);
    float lowest = along < 0.0 ? sqrt(max(0.0, dot(point, point) - along * along)) : length(point);
    float risen = smoothstep(-2.0, 1.0, lowest - GROUND);
    if (risen <= 0.0) return vec3(0.0);

    float densest = max(0.0, -along);
    float from = -sqrt(densest);
    float to = sqrt(max(0.0, shell(point, sun, SPACE) - densest));
    float step = (to - from) / float(SUN_STEPS);
    vec3 lost = vec3(0.0);
    for (int i = 0; i < SUN_STEPS; i++) {
      float at = from + (float(i) + 0.5) * step;
      lost += lostIn(airAt(point + sun * (densest + sign(at) * at * at))) * 2.0 * abs(at) * step;
    }
    return exp(-lost) * risen;
  }

  float hg(float cosTheta, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosTheta, 1.5));
  }

  vec3 skylight(vec3 direction, vec3 glow) {
    vec3 origin = vec3(0.0, GROUND + 0.05, 0.0);
    float far = shell(origin, direction, SPACE);
    float cosTheta = dot(direction, sun);
    float rayleigh = 3.0 / (16.0 * PI) * (1.0 + cosTheta * cosTheta);
    float mie = hg(cosTheta, 0.8);
    vec3 light = vec3(0.0);
    vec3 through = vec3(1.0);
    float before = 0.0;

    for (int i = 0; i < LOOK_STEPS; i++) {
      float share = float(i + 1) / float(LOOK_STEPS);
      float reached = far * share * share;
      float step = reached - before;
      vec3 point = origin + direction * (before + reached) * 0.5;
      vec3 air = airAt(point);
      vec3 kept = exp(-lostIn(air) * step);
      vec3 scattered = RAYLEIGH * air.x * rayleigh + MIE * air.y * mie;
      vec3 again = (RAYLEIGH * air.x + MIE * air.y) * glow;
      light += through * (scattered * sunlightAt(point) + again) * step;
      through *= kept;
      before = reached;
    }

    return light;
  }

  vec3 glowOfSky() {
    vec3 around = normalize(vec3(sun.x, 0.0, sun.z) + vec3(1e-5, 0.0, 0.0));
    vec3 across = vec3(-around.z, 0.0, around.x);
    vec3 up = vec3(0.0, 0.8, 0.0);
    return 0.2 * (
      skylight(vec3(0.0, 1.0, 0.0), vec3(0.0)) +
      skylight(normalize(around + up), vec3(0.0)) +
      skylight(normalize(up - around), vec3(0.0)) +
      skylight(normalize(up + across), vec3(0.0)) +
      skylight(normalize(up - across), vec3(0.0))
    );
  }

  float exposureFor(vec3 glow) {
    float altitude = degrees(asin(clamp(sun.y, -1.0, 1.0)));
    float wanted = mix(0.0008, 0.3, pow(smoothstep(-12.0, 9.0, altitude), 1.4));
    return wanted / max(dot(glow, vec3(0.2126, 0.7152, 0.0722)), 1e-7);
  }
`

const sky = new THREE.ShaderMaterial({
  uniforms: { sun: { value: new THREE.Vector3(0, 1, 0) }, haze: { value: 1 } },
  vertexShader: `
    uniform vec3 sun;
    uniform float haze;
    varying vec3 vWorldPosition;
    varying vec3 glow;
    varying float exposure;

    ${air}

    void main() {
      vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      glow = glowOfSky();
      exposure = exposureFor(glow);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 sun;
    uniform float haze;
    varying vec3 vWorldPosition;
    varying vec3 glow;
    varying float exposure;

    ${air}

    void main() {
      vec3 direction = normalize(vWorldPosition);
      vec3 seen = normalize(vec3(direction.x, max(direction.y, 0.0), direction.z));
      gl_FragColor = vec4(skylight(seen, glow * mix(1.15, 1.6, smoothstep(-0.02, 0.25, sun.y))) * exposure, 1.0);
    }
  `,
  side: THREE.BackSide,
  depthTest: false,
  depthWrite: false,
})

const veiled = new WeakSet<THREE.Material>()

export function veilWithSky(material: THREE.MeshBasicMaterial, horizon: { sky: { value: THREE.Texture | null }, share: { value: number } }) {
  if (veiled.has(material)) return
  veiled.add(material)
  material.onBeforeCompile = shader => {
    shader.uniforms.horizonSky = horizon.sky
    shader.uniforms.horizonShare = horizon.share
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 seenFrom;\nvoid main() {\nseenFrom = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform samplerCube horizonSky;\nuniform float horizonShare;\nvarying vec3 seenFrom;\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 seen = normalize(seenFrom);
        diffuseColor.rgb = mix(diffuseColor.rgb, textureCube(horizonSky, vec3(seen.x, max(seen.y, 0.04), seen.z)).rgb * 0.8, horizonShare);`)
  }
  material.needsUpdate = true
}

export function createAtmosphere() {
  const target = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, depthBuffer: false })
  const camera = new THREE.CubeCamera(0.1, 10, target)
  const studio = new THREE.Scene().add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), sky))

  return {
    texture: target.texture,
    bake(renderer: THREE.WebGLRenderer, sun: THREE.Vector3, haze: number) {
      sky.uniforms.sun.value.copy(sun)
      sky.uniforms.haze.value = haze
      camera.update(renderer, studio)
    },
  }
}
