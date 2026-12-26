import * as THREE from 'three'
import * as look from '../materials.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from '../models.ts'
import { about, block, lathe, named, place, random, soft, swept, type Pair } from '../shapes.ts'

const rug = await model('lohals')

export function lohalsRug() {
  return about(named('LOHALS rug 160×230 – flatwoven jute', [rug.clone()]), {
    heldBy: 'floor',
    kind: 'Rugs',
    facts: { Maker: 'IKEA', Material: 'Jute', Thickness: '13 mm', Article: '502.773.93' },
    links: { IKEA: 'https://www.ikea.com/gb/en/p/lohals-rug-flatwoven-natural-50277393/' },
  })
}

const POT: Pair[] = [
  [0, 0], [0.108, 0], [0.113, 0.004], [0.148, 0.254], [0.152, 0.258], [0.166, 0.26], [0.169, 0.266], [0.171, 0.314],
  [0.169, 0.321], [0.163, 0.324], [0.151, 0.324], [0.146, 0.32], [0.145, 0.312], [0.104, 0.016], [0, 0.016],
]

const SAUCER: Pair[] = [[0, 0], [0.126, 0], [0.131, 0.003], [0.161, 0.033], [0.16, 0.037], [0.155, 0.037], [0.153, 0.034], [0.124, 0.008], [0, 0.008]]

const FIG_LEAF = violinLeaf()

function violinLeaf() {
  const length = 0.37
  const blade = new THREE.PlaneGeometry(1, 1, 12, 24)
  const position = blade.attributes.position

  for (let index = 0; index < position.count; index++) {
    const across = position.getX(index) * 2
    const along = position.getY(index) + 0.5
    const stalkEnd = Math.sqrt(Math.min(1, along / 0.1))
    const waist = 0.62 + 0.38 * THREE.MathUtils.smoothstep(along, 0.25, 0.72) - 0.05 * Math.exp(-(((along - 0.4) / 0.1) ** 2))
    const tip = Math.sqrt(1 - (Math.max(0, along - 0.74) / 0.26) ** 2)
    const half = length * 0.31 * stalkEnd * waist * tip
    const cup = Math.abs(across * half) * 0.3
    const droop = along * along * length * 0.2
    const ripple = Math.sin(along * 15) * across * across * 0.008
    position.setXYZ(index, across * half, 0.018 + cup - droop + ripple, 0.045 + along * length)
  }
  blade.computeVertexNormals()

  const stalk = new THREE.CylinderGeometry(0.0035, 0.005, 0.048, 6)
  stalk.rotateX(Math.PI / 2 - 0.38)
  stalk.translate(0, 0.009, 0.022)
  stalk.attributes.uv.array.fill(0.47)

  return mergeGeometries([blade, stalk])
}

function clayLathe(profile: Pair[]) {
  const pot = lathe(profile, look.terracotta, 64)
  const position = pot.geometry.attributes.position
  const uv = pot.geometry.attributes.uv

  for (let index = 0; index < position.count; index++) {
    uv.setY(index, (position.getY(index) + Math.hypot(position.getX(index), position.getZ(index))) * 4)
  }

  return pot
}

function stem(points: THREE.Vector3Tuple[], [base, tip]: Pair) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)))
  const geometry = new THREE.TubeGeometry(curve, 40, 1, 8)
  const position = geometry.attributes.position
  const centre = new THREE.Vector3()
  const point = new THREE.Vector3()

  for (let index = 0; index < position.count; index++) {
    const along = Math.floor(index / 9) / 40
    curve.getPointAt(along, centre)
    point.fromBufferAttribute(position, index).sub(centre).multiplyScalar(THREE.MathUtils.lerp(base, tip, along)).add(centre)
    position.setXYZ(index, point.x, point.y, point.z)
  }

  return { curve, geometry }
}

function nodes(curve: THREE.Curve<THREE.Vector3>, count: number, from: number, phase: number) {
  return Array.from({ length: count }, (_, index) => {
    const share = index / (count - 1)
    return { point: curve.getPointAt(from + (0.985 - from) * share), age: 1 - share, turn: phase + index * 2.4 }
  })
}

function soilMound(radius: number) {
  const geometry = new THREE.RingGeometry(0.012, radius, 48, 10)
  const position = geometry.attributes.position

  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const y = position.getY(index)
    const reach = Math.hypot(x, y) / radius
    const crumb = Math.abs(Math.sin(x * 731 + y * 467) * 43758.5) % 1
    position.setZ(index, 0.012 * (1 - reach * reach) + crumb * 0.003)
  }

  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, look.pottingSoil)
}

export function fiddleLeafFig(name: string) {
  const next = random(23)
  const trunk = stem([[0, 0.27, 0], [0.012, 0.62, 0.005], [-0.008, 0.92, 0.012], [0.01, 1.28, 0.004], [0, 1.6, -0.01]], [0.019, 0.007])
  const east = stem([[0.002, 0.9, 0.012], [0.06, 1.0, 0.04], [0.11, 1.18, 0.06], [0.13, 1.42, 0.06]], [0.012, 0.006])
  const west = stem([[0.004, 1.04, 0.01], [-0.04, 1.13, -0.04], [-0.06, 1.3, -0.09], [-0.06, 1.52, -0.1]], [0.011, 0.006])
  const north = stem([[0.004, 1.18, 0.006], [0.03, 1.27, -0.06], [0.04, 1.42, -0.11], [0.03, 1.56, -0.12]], [0.009, 0.005])

  const spots = [
    ...nodes(trunk.curve, 15, 0.52, 0),
    ...nodes(east.curve, 11, 0.25, 1.1),
    ...nodes(west.curve, 11, 0.25, 2.9),
    ...nodes(north.curve, 9, 0.3, 0.4),
  ]

  const leaves = new THREE.InstancedMesh(FIG_LEAF, look.figLeaf, spots.length)
  const pose = new THREE.Object3D()
  const tint = new THREE.Color()

  spots.forEach(({ point, age, turn }, index) => {
    const size = 0.55 + 0.42 * age + (next() - 0.5) * 0.1
    const youth = 1 - age
    pose.position.copy(point)
    pose.rotation.set(THREE.MathUtils.lerp(-0.4, -1.15, youth * youth) + (next() - 0.5) * 0.35, turn + (next() - 0.5) * 0.4, (next() - 0.5) * 0.6, 'YXZ')
    pose.scale.set(size * (0.9 + next() * 0.2), size, size)
    pose.updateMatrix()
    leaves.setMatrixAt(index, pose.matrix)
    leaves.setColorAt(index, tint.setRGB(0.85 + youth * youth * 0.7, 0.9 + youth * youth * 0.45, 0.85 + next() * 0.1))
  })

  return about(named(name, [
    clayLathe(SAUCER),
    place(clayLathe(POT), [0, 0.009, 0]),
    place(soilMound(0.144), [0, 0.295, 0]),
    new THREE.Mesh(mergeGeometries([trunk.geometry, east.geometry, west.geometry, north.geometry]), look.figBark),
    leaves,
  ]), { heldBy: 'floor', kind: 'Plants' })
}

function print(name: string, artwork: THREE.MeshStandardMaterial, [width, height]: Pair) {
  const moulding = 0.022
  const mat = 0.06
  const picture: Pair = [width - moulding * 2 - mat * 2, height - moulding * 2 - mat * 2]

  return about(named(name, [
    soft([width, moulding, 0.03], [0, height / 2 - moulding, 0.015], look.oak, 0.003),
    soft([width, moulding, 0.03], [0, -height / 2, 0.015], look.oak, 0.003),
    soft([moulding, height - moulding * 2, 0.03], [-width / 2 + moulding / 2, -height / 2 + moulding, 0.015], look.oak, 0.003),
    soft([moulding, height - moulding * 2, 0.03], [width / 2 - moulding / 2, -height / 2 + moulding, 0.015], look.oak, 0.003),
    block([width - moulding * 2, height - moulding * 2, 0.003], [0, -height / 2 + moulding, 0.012], look.passepartout),
    place(new THREE.Mesh(new THREE.PlaneGeometry(...picture), artwork), [0, 0, 0.0141]),
    block([width - moulding * 2, height - moulding * 2, 0.002], [0, -height / 2 + moulding, 0.022], look.pictureGlass),
  ]), { heldBy: 'wall', kind: 'Pictures', facts: { Artist: 'Vilhelm Lundstrøm', Frame: 'Oak, 22 mm' } })
}

export function prints() {
  return [
    print('Vilhelm Lundstrøm print – Opstilling med hvid kande, appelsin og bog 70×60', look.hvidKandePrint, [0.7, 0.595]),
    print('Vilhelm Lundstrøm print – Opstilling med krukke og frugter 50×43', look.krukkeOgFrugterPrint, [0.5, 0.428]),
  ]
}

export function stonewareVase() {
  const vase = lathe([[0, 0], [0.045, 0], [0.06, 0.04], [0.062, 0.1], [0.04, 0.17], [0.028, 0.22], [0.034, 0.24], [0.028, 0.245]], look.stoneware)
  const twigs: THREE.Vector3Tuple[][] = [
    [[0, 0.2, 0], [0.02, 0.4, 0.01], [-0.03, 0.62, 0.03], [-0.09, 0.78, 0.02]],
    [[0, 0.2, 0], [-0.03, 0.42, -0.02], [0.04, 0.6, -0.05], [0.12, 0.72, -0.04]],
    [[0, 0.2, 0], [0.01, 0.38, 0.03], [0.06, 0.5, 0.08], [0.05, 0.64, 0.14]],
  ]
  const branches = twigs.map(points => swept(points, 0.003, look.stem, 32))

  return about(named('Stoneware vase Ø12 with branches', [vase, ...branches]), { heldBy: 'surface', kind: 'Decor' })
}

export function ceramicBowl() {
  return about(named('Ceramic bowl Ø24', [
    lathe([[0, 0], [0.05, 0], [0.1, 0.03], [0.12, 0.06], [0.115, 0.062], [0.095, 0.032], [0.045, 0.008], [0, 0.008]], look.ceramics[2]),
  ]), { heldBy: 'surface', kind: 'Decor' })
}
