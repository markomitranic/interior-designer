import * as THREE from 'three'
import { adjustable } from 'interior-designer'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { HEIGHT } from '../room.ts'
import * as look from '../materials.ts'
import { about, lathe, named, place, random, rod, type Pair } from '../shapes.ts'

const RADIUS = 0.2475
const BACK = -0.1925
const TOP = 1.066
const WALL = 0.008
const DOOR = 0.88
const WINDOW = 0.66
const NICHE = 0.9
type Placement = [x: number, y: number, z: number, turn: number, roll: number, tilt?: number]

const LEAF: Pair = [-0.004, 0.012]

function rim(from: number, to: number, inset: number) {
  const steps = Math.ceil(Math.abs(to - from) * 12)
  const radius = RADIUS - inset

  return Array.from({ length: steps + 1 }, (_, step) => {
    const angle = from + ((to - from) * step) / steps
    const front = Math.cos(angle) * radius
    const back = BACK + inset
    return new THREE.Vector2(Math.sin(angle) * radius, -(front + back + Math.hypot(front - back, 0.03)) / 2)
  })
}

function extruded(outline: THREE.Vector2[], [bottom, top]: Pair, material: THREE.Material, bevel = 0) {
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
    depth: top - bottom - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, bottom + bevel, 0)
  return new THREE.Mesh(toCreasedNormals(geometry, 0.6), material)
}

const solid = (inset: number, span: Pair, bevel = 0) => extruded(rim(-Math.PI, Math.PI, inset), span, look.stoveIron, bevel)
const arc = (from: number, to: number, [outer, inner]: Pair, span: Pair) => extruded([...rim(from, to, outer), ...rim(to, from, inner)], span, look.stoveIron)

function splitLog(length: number, radius: number) {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.absarc(0, 0, radius, 0.3, 2, false)
  shape.lineTo(0, 0)

  const geometry = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 10 })
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const colors: number[] = []
  const bark = new THREE.Color('#6e5e4f')
  const split = new THREE.Color('#c99f72')

  for (let index = 0; index < position.count; index++) {
    const outward = new THREE.Vector2(position.getX(index), position.getY(index)).normalize()
    const facing = outward.dot(new THREE.Vector2(normal.getX(index), normal.getY(index)))
    colors.push(...(facing > 0.6 ? bark : split).toArray())
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.translate(radius * -0.24, radius * -0.53, -length / 2)
  return toCreasedNormals(geometry, 0.5)
}

function logs([length, radius]: Pair, material: THREE.Material | THREE.Material[], placements: Placement[]) {
  const mesh = new THREE.InstancedMesh(splitLog(length, radius), material, placements.length)
  const pose = new THREE.Object3D()

  placements.forEach(([x, y, z, turn, roll, tilt = 0], index) => {
    pose.position.set(x, y, z)
    pose.rotation.set(tilt, turn, roll)
    pose.updateMatrix()
    mesh.setMatrixAt(index, pose.matrix)
  })

  return mesh
}

function logStore() {
  const next = random(7)
  const rows = [[5, 0.068], [4, 0.128], [4, 0.188], [3, 0.248]]
  const placements = rows.flatMap(([count, y], row) =>
    Array.from({ length: count }, (_, column): Placement => [
      (column - (count - 1) / 2) * 0.074 + (next() - 0.5) * 0.01,
      y,
      0.01 + (next() - 0.5) * 0.03,
      (next() - 0.5) * 0.06,
      next() * Math.PI * 2 + row,
    ]),
  )

  const store = logs([0.34, 0.075], look.firewood, placements)
  placements.forEach((_, index) => store.setColorAt(index, new THREE.Color().setHSL(0.08, 0.15, 0.82 + next() * 0.18)))
  return store
}

function fire(burning: boolean) {
  const bed = place(new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), burning ? look.ember : look.charred), [0, 0.457, 0.03], [-Math.PI / 2, 0, 0])

  const fuel = logs([0.28, 0.06], look.charred, [
    [0.02, 0.48, -0.06, Math.PI / 2 + 0.35, 2.2],
    [-0.01, 0.472, 0.07, Math.PI / 2 - 0.5, 4.1],
    [-0.02, 0.515, 0, Math.PI / 2 + 0.75, 0.9, 0.12],
  ])

  const card = ([x, y, z]: THREE.Vector3Tuple, turn: number, [width, height]: Pair) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(width, height, 1))

  const flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.36), look.flame, 3)
  flames.setMatrixAt(0, card([0, 0.64, 0.01], 0, [1, 1]))
  flames.setMatrixAt(1, card([-0.04, 0.61, 0.05], 0.8, [0.7, 0.8]))
  flames.setMatrixAt(2, card([0.05, 0.62, 0.03], -0.8, [-0.75, 0.85]))

  for (const part of [bed, fuel, flames]) part.userData.shadow = false
  flames.renderOrder = 1

  return [
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.47, 6, 1, false, Math.PI / 6), look.firebox), [0, 0.69, 0.03]),
    bed,
    fuel,
    ...burning ? [flames, place(new THREE.PointLight('#ff7a30', 0.08, 0.4, 2), [0, 0.8, 0.1])] : [],
  ]
}

function door() {
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS - 0.004, RADIUS - 0.004, 0.455, 40, 1, true, -WINDOW - 0.05, (WINDOW + 0.05) * 2), look.ceramicGlass)
  glass.position.y = 0.6975
  glass.userData.shadow = false

  return [
    arc(-DOOR + 0.004, DOOR - 0.004, LEAF, [0.905, 0.992]),
    arc(-DOOR + 0.004, DOOR - 0.004, LEAF, [0.37, 0.49]),
    arc(-DOOR + 0.004, -WINDOW, LEAF, [0.49, 0.905]),
    arc(WINDOW, DOOR - 0.004, LEAF, [0.49, 0.905]),
    glass,
  ]
}

function glow() {
  const light = new THREE.SpotLight('#ffa060', 0.5, 3.5, 1.2, 0.6, 2)
  light.position.set(0, 0.6, 0.3)
  light.target.position.set(0, 0, 0.7)
  return [light, light.target]
}

export const stove = () => adjustable({
  burning: { type: 'toggle', label: 'Fire burning', default: true },
}, ({ burning }) => contura(burning))

function contura(burning: boolean) {
  const pipe = [
    rod(HEIGHT + 0.01 - TOP, 0.075, [0, TOP, -0.05], look.stoveIron),
    lathe([[0.076, HEIGHT - 0.014], [0.13, HEIGHT - 0.012], [0.132, HEIGHT - 0.008], [0.132, HEIGHT - 0.003], [0.076, HEIGHT - 0.003]], look.stoveIron, 64).translateZ(-0.05),
  ]

  return about(named('Contura 510 Style stove 50×44', [
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.006, 72), look.glass), [0, 0.003, 0.1]),
    solid(0.012, [0, 0.012]),
    solid(0, [0.012, 0.03]),
    arc(NICHE, Math.PI * 2 - NICHE, [0, WALL], [0.03, 0.345]),
    solid(-0.004, [0.345, 0.36]),
    arc(-DOOR, DOOR, [0.016, 0.03], [0.36, 0.37]),
    arc(DOOR, Math.PI * 2 - DOOR, [0, WALL], [0.36, 0.995]),
    solid(0, [0.995, 1.035]),
    solid(0.004, [1.035, TOP], 0.006),
    lathe([[0.075, TOP], [0.118, TOP], [0.122, TOP + 0.003], [0.118, TOP + 0.005], [0.075, TOP + 0.005]], look.stoveIron, 64).translateZ(-0.05),
    logStore(),
    ...door(),
    ...fire(burning),
    ...burning ? glow() : [],
    ...pipe,
  ]), {
    heldBy: 'floor',
    kind: 'Heating',
    facts: { Maker: 'Contura', Output: '5 kW' },
    links: { Contura: 'https://www.contura.eu/en-gb/stove-collection/wood-burning-stove/contura-510-style' },
  })
}
