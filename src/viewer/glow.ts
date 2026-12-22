import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const MOST = 128
const RADIUS = 0.13
const ON_SURFACE = 0.85
const THROUGH = 0.35
export const CLASH = '#e0301e'

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const fragmentShader = `
uniform sampler2D tDepth;
uniform mat4 toWorld;
uniform vec3 points[${MOST}];
uniform int count;
uniform vec3 color;
varying vec2 vUv;

vec3 worldAt(float depth) {
  vec4 at = toWorld * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  return at.xyz / at.w;
}

void main() {
  vec3 near = worldAt(0.0);
  vec3 seen = worldAt(texture2D(tDepth, vUv).r);
  vec3 ray = normalize(seen - near);
  float coldSurface = 1.0;
  float coldRay = 1.0;

  for (int i = 0; i < count; i++) {
    vec3 away = points[i] - near;
    float aside = length(away - ray * dot(away, ray));
    if (aside > ${RADIUS}) continue;
    coldRay *= smoothstep(0.0, ${RADIUS}, aside);
    coldSurface *= smoothstep(0.0, ${RADIUS}, distance(points[i], seen));
  }

  float heat = max((1.0 - coldSurface) * ${ON_SURFACE}, (1.0 - coldRay) * ${THROUGH});
  if (heat < 0.004) discard;
  gl_FragColor = vec4(color, heat);
  #include <colorspace_fragment>
}
`

function thinned(points: THREE.Vector3[]) {
  if (points.length <= MOST) return points
  return Array.from({ length: MOST }, (_, index) => points[Math.floor(index * points.length / MOST)])
}

export function createGlow(renderer: THREE.WebGLRenderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tDepth: { value: null },
      toWorld: { value: new THREE.Matrix4() },
      points: { value: Array.from({ length: MOST }, () => new THREE.Vector3()) },
      count: { value: 0 },
      color: { value: new THREE.Color(CLASH) },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new FullScreenQuad(material)

  function render(camera: THREE.Camera, points: THREE.Vector3[], depth: THREE.Texture) {
    const { uniforms } = material
    const kept = thinned(points)
    kept.forEach((point, index) => uniforms.points.value[index].copy(point))
    uniforms.count.value = kept.length
    uniforms.tDepth.value = depth
    uniforms.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)

    const { autoClear } = renderer
    renderer.autoClear = false
    renderer.setRenderTarget(null)
    quad.render(renderer)
    renderer.autoClear = autoClear
  }

  function dispose() {
    material.dispose()
    quad.dispose()
  }

  return { render, dispose }
}
