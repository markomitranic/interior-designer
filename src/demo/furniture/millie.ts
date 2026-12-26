import * as THREE from 'three'
import { adjustable } from 'interior-designer'
import { brightness, dimmed } from '../light.ts'
import * as look from '../materials.ts'
import { about, lathe, named, place, rod, swept, type Pair } from '../shapes.ts'

const bulb = 0.29

const glass = new THREE.MeshPhysicalMaterial({ color: '#c8461a', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.5, emissive: '#ff8a3c', emissiveIntensity: 0.75 })
glass.onBeforeCompile = shader => {
  const varyings = '#include <common>\nvarying vec3 vFromBulb;\nvarying vec3 vOutward;'

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', varyings)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vFromBulb = position - vec3(0.0, ${bulb}, 0.0);
      vOutward = normal;`)

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', varyings)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float facing = 0.15 + 0.85 * max(dot(normalize(vOutward), normalize(vFromBulb)), 0.0);
      float through = mix(0.35, 1.0, pow(abs(dot(normal, normalize(vViewPosition))), 2.0));
      totalEmissiveRadiance *= min(facing * 0.03 / dot(vFromBulb, vFromBulb), 2.0) * through;`)
}

const steel = new THREE.MeshStandardMaterial({ color: '#f2f2f2', metalness: 1, roughness: 0.2, envMapIntensity: 6 })

const opal = new THREE.MeshStandardMaterial({ color: '#fff1dc', emissive: '#ffc58a', emissiveIntensity: 1.2, roughness: 1, side: THREE.BackSide })

type Corner = [x: number, y: number, round?: number]

function rounded(corners: Corner[]) {
  const at = (index: number) => new THREE.Vector2(corners[index][0], corners[index][1])

  return corners.flatMap(([x, y, round = 0], index): Pair[] => {
    if (!round) return [[x, y]]

    const corner = at(index)
    const before = at(index - 1).sub(corner).clampLength(0, round).add(corner)
    const after = at(index + 1).sub(corner).clampLength(0, round).add(corner)
    return new THREE.QuadraticBezierCurve(before, corner, after).getPoints(8).map(point => [point.x, point.y])
  })
}

export const millie = () => adjustable({ brightness }, ({ brightness }) => lamp(brightness))

function lamp(brightness: number) {
  const shade = lathe(rounded([
    [0.0455, 0.18],
    [0.049, 0.18, 0.0015],
    [0.049, 0.208, 0.003],
    [0.0845, 0.208, 0.013],
    [0.0845, 0.242, 0.009],
    [0.07, 0.244, 0.002],
    [0.15, 0.244, 0.028],
    [0.15, 0.324, 0.025],
    [0.11, 0.324, 0.004],
    [0.11, 0.365, 0.016],
    [0.0405, 0.365, 0.003],
    [0.0405, 0.387, 0.008],
    [0, 0.387],
  ]), dimmed(glass, brightness), 96)

  const lining = lathe(rounded([
    [0.0455, 0.18],
    [0.0455, 0.211, 0.003],
    [0.081, 0.211, 0.01],
    [0.081, 0.239, 0.006],
    [0.067, 0.239, 0.002],
    [0.067, 0.247, 0.002],
    [0.147, 0.247, 0.022],
    [0.147, 0.321, 0.022],
    [0.107, 0.321, 0.003],
    [0.107, 0.362, 0.013],
    [0.037, 0.362, 0.003],
    [0.037, 0.384, 0.005],
    [0, 0.384],
  ]), dimmed(opal, brightness), 64)
  lining.userData.shadow = false

  const base = lathe([[0, 0], [0.073, 0], [0.075, 0.0015], [0.075, 0.0035], [0.073, 0.005], [0, 0.005]], steel, 64)
  const stem = rod(0.25, 0.0075, [0, 0.005, 0], steel)
  const cap = lathe([[0, 0.387], [0.031, 0.387], [0.031, 0.392], [0.0295, 0.393], [0.007, 0.393], [0.007, 0.396], [0.006, 0.3965], [0.007, 0.397], [0.007, 0.4], [0, 0.4]], steel, 48)

  const cable = swept([
    [-0.004, 0.014, 0],
    [-0.02, 0.009, 0.002],
    [-0.05, 0.0076, 0.008],
    [-0.074, 0.0076, 0.013],
    [-0.088, 0.0036, 0.02],
    [-0.13, 0.0036, 0.04],
    [-0.185, 0.0036, 0.045],
    [-0.199, 0.0028, 0.044],
    [-0.205, -0.015, 0.04],
    [-0.207, -0.3, 0.03],
    [-0.21, -0.7, 0.02],
  ], 0.0025, look.cord, 96)

  const light = place(new THREE.PointLight('#ffc48a', 0.45 * brightness / 100, 3, 2), [0, bulb, 0])

  return about(named('Millie glass table lamp Ø30×40', [shade, lining, base, stem, cap, cable, light]), { heldBy: 'surface', kind: 'Lighting' })
}
