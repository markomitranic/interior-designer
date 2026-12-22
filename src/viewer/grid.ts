import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export type FloorPlane = { height: number, plot: THREE.Box3, fade: number, greysBelow: boolean, onSurfaces: boolean }

const vertexShader = `
uniform mat4 lens;
uniform mat4 place;
varying vec2 vUv;
varying vec3 vFrom;
varying vec3 vToward;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);

  vec2 across = vec2(position.x * lens[0][0] + lens[3][0], position.y * lens[1][1] + lens[3][1]);
  bool parallel = lens[2][3] == 0.0;
  vFrom = (place * vec4(parallel ? across : vec2(0.0), 0.0, 1.0)).xyz;
  vToward = mat3(place) * vec3(parallel ? vec2(0.0) : across, -1.0);
}
`

const fragmentShader = `
uniform sampler2D tPicture;
uniform sampler2D tDepth;
uniform mat4 lens;
uniform float height;
uniform vec4 plot;
uniform float fade;
uniform float greysBelow;
uniform float onSurfaces;
uniform float pixelRatio;
varying vec2 vUv;
varying vec3 vFrom;
varying vec3 vToward;

const float THIN_COVER = 0.03;
const float THICK_COVER = 0.06;

float lines(vec2 spot, vec2 perPixel, float width) {
  vec2 pixels = abs(fract(spot - 0.5) - 0.5) / perPixel;
  vec2 line = 1.0 - smoothstep(width - 0.5, width + 0.5, pixels);
  line *= 1.0 - smoothstep(0.005, 0.08, perPixel * pixelRatio);
  return max(line.x, line.y);
}

float pastPlot(vec2 spot) {
  return length(max(abs(spot - plot.xy) - plot.zw, 0.0));
}

void main() {
  vec3 colour = texture2D(tPicture, vUv).rgb;
  float depth = texture2D(tDepth, vUv).r;

  float deep = depth * 2.0 - 1.0;
  float away = -(lens[2][2] * deep + lens[3][2]) / (lens[2][3] * deep + lens[3][3]);
  vec3 surface = vFrom + vToward * away;
  float above = surface.y - height;

  float grey = dot(colour, vec3(0.2126, 0.7152, 0.0722));

  if (depth < 1.0) {
    vec3 greyed = mix(vec3(grey), vec3(0.6), 0.35);
    float elsewhere = max(smoothstep(0.02, 0.05, -above), smoothstep(0.0, fade, pastPlot(surface.xz)));
    colour = mix(colour, greyed, 0.8 * greysBelow * elsewhere);
  }

  float reach = (height - vFrom.y) / min(vToward.y, -0.0001);
  vec2 spot = vFrom.xz + vToward.xz * reach;
  vec2 perPixel = max(fwidth(spot), 0.00001);
  float shown = step(0.0, reach) * step(vToward.y, -0.0001);
  shown *= depth < 1.0 ? onSurfaces * (1.0 - smoothstep(THIN_COVER, THICK_COVER, above)) : 1.0;
  shown *= 1.0 - smoothstep(0.0, fade, pastPlot(spot));

  colour = mix(colour, vec3(0.1), 0.16 * shown * lines(spot, perPixel, 1.3 * pixelRatio));
  colour = mix(colour, vec3(1.0), mix(0.18, 0.42, smoothstep(0.0, 0.25, grey)) * shown * lines(spot, perPixel, 0.5 * pixelRatio));
  gl_FragColor = vec4(colour, 1.0);
}
`

export function createGrid(renderer: THREE.WebGLRenderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tPicture: { value: null as THREE.Texture | null },
      tDepth: { value: null as THREE.Texture | null },
      lens: { value: new THREE.Matrix4() },
      place: { value: new THREE.Matrix4() },
      height: { value: 0 },
      plot: { value: new THREE.Vector4() },
      fade: { value: 1 },
      greysBelow: { value: 0 },
      onSurfaces: { value: 1 },
      pixelRatio: { value: 1 },
    },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new FullScreenQuad(material)

  function render(camera: THREE.Camera, { height, plot, fade, greysBelow, onSurfaces }: FloorPlane, picture: THREE.WebGLRenderTarget, depth: THREE.Texture, print: THREE.WebGLRenderTarget | null) {
    const { uniforms } = material
    const centre = plot.getCenter(new THREE.Vector3())
    const size = plot.getSize(new THREE.Vector3())
    uniforms.tPicture.value = picture.texture
    uniforms.tDepth.value = depth
    uniforms.lens.value.copy(camera.projectionMatrixInverse)
    uniforms.place.value.copy(camera.matrixWorld)
    uniforms.height.value = height
    uniforms.plot.value.set(centre.x, centre.z, size.x / 2, size.z / 2)
    uniforms.fade.value = fade
    uniforms.greysBelow.value = greysBelow ? 1 : 0
    uniforms.onSurfaces.value = onSurfaces ? 1 : 0
    uniforms.pixelRatio.value = print ? 1 : renderer.getPixelRatio()

    renderer.setRenderTarget(print)
    quad.render(renderer)
  }

  function dispose() {
    material.dispose()
    quad.dispose()
  }

  return { render, dispose }
}
