import * as THREE from 'three'
import { adjustable } from 'interior-designer'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import * as look from './materials.ts'
import { block, lathe, named, place, random, rod, soft, tube, type Next } from './shapes.ts'

const LENGTH = 1.8
const HEIGHT = 0.2
const LIFT = 0.11
const BACK = 0.04
const FRONT = 0.12
const SHEET = 0.018
const MIDDLE = (BACK + FRONT) / 2

function pressedPanel(grooves: number[]) {
  const round = 0.006
  const steps = 140
  const dent = (y: number) => grooves.reduce((depth, at) => depth - 0.0022 * Math.exp(-(((y - at) / 0.0035) ** 2)), 0)

  const shape = new THREE.Shape()
  shape.moveTo(-SHEET, 0)
  shape.lineTo(-round, 0)
  shape.quadraticCurveTo(0, 0, 0, round)
  for (let step = 1; step < steps; step++) {
    const y = round + (HEIGHT - round * 2) * step / steps
    shape.lineTo(dent(y), y)
  }
  shape.lineTo(0, HEIGHT - round)
  shape.quadraticCurveTo(0, HEIGHT, -round, HEIGHT)
  shape.lineTo(-SHEET, HEIGHT)
  shape.closePath()

  const geometry = new THREE.ExtrudeGeometry(shape, { depth: LENGTH, bevelEnabled: false, curveSegments: 6 })
  geometry.translate(0, 0, -LENGTH / 2)
  geometry.rotateY(-Math.PI / 2)
  return toCreasedNormals(geometry, 0.6)
}

function convectorFins(pitch: number) {
  const count = Math.round(LENGTH / pitch)
  const depth = FRONT - BACK - SHEET * 2 - 0.006
  const geometry = new THREE.PlaneGeometry(LENGTH - 0.02, HEIGHT - 0.03, count * 2, 1)
  const position = geometry.attributes.position

  for (let index = 0; index < position.count; index++) {
    position.setZ(index, index % (count * 2 + 1) % 2 ? depth / 2 : -depth / 2)
  }

  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, look.radiatorFins)
}

function grille(pitch: number) {
  const depth = FRONT - BACK
  const count = Math.floor((LENGTH - 0.03) / pitch)
  const slats = Array.from({ length: count }, (_, index) =>
    new THREE.BoxGeometry(0.0035, 0.002, depth - 0.014).translate(-LENGTH / 2 + 0.015 + index * pitch, 0, 0))
  const rails = [-1, 1].map(side => new THREE.BoxGeometry(LENGTH, 0.0025, 0.007).translate(0, 0, side * (depth / 2 - 0.0035)))

  const mesh = new THREE.Mesh(mergeGeometries([...slats, ...rails]), look.enamel)
  mesh.position.set(0, LIFT + HEIGHT + 0.001, MIDDLE)
  return mesh
}

function floorStand(x: number) {
  const top = LIFT - 0.006
  const stand = lathe([
    [0, 0], [0.03, 0], [0.033, 0.002], [0.033, 0.006], [0.028, 0.009], [0.016, 0.012], [0.011, 0.018],
    [0.011, top - 0.016], [0.0135, top - 0.012], [0.0135, top], [0, top],
  ], look.enamel, 40)
  stand.position.set(x, 0, MIDDLE)

  return [
    stand,
    block([0.034, 0.006, FRONT - BACK + 0.008], [x, top, MIDDLE], look.enamel),
    block([0.034, 0.03, 0.003], [x, top, FRONT + 0.0025], look.enamel),
    block([0.034, 0.03, 0.003], [x, top, BACK - 0.0025], look.enamel),
  ]
}

function ribbedHead(radius: number, length: number, ribs: number) {
  const geometry = new THREE.CylinderGeometry(radius, radius * 0.94, length, ribs * 6, 6)
  const position = geometry.attributes.position
  const point = new THREE.Vector3()

  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index)
    const across = Math.hypot(point.x, point.z)
    if (across < radius * 0.5) continue
    const angle = Math.atan2(point.z, point.x)
    const swell = 1 + 0.07 * Math.max(0, Math.cos(angle * ribs)) ** 0.6
    position.setXYZ(index, point.x * swell, point.y, point.z * swell)
  }

  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, look.plastic)
}

function hexNut(radius: number, length: number, at: THREE.Vector3Tuple, turn: THREE.Vector3Tuple = [0, 0, 0]) {
  return place(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 6), look.chrome), at, turn)
}

function rosette(x: number, z: number) {
  return place(lathe([[0, 0], [0.027, 0], [0.027, 0.003], [0.02, 0.008], [0.009, 0.009], [0, 0.009]], look.enamel, 36), [x, 0, z])
}

function thermostaticValve() {
  const end = -LENGTH / 2
  const pipe = end - 0.065
  const at = LIFT + HEIGHT - 0.03
  const head = ribbedHead(0.026, 0.07, 18)
  head.rotation.z = Math.PI / 2
  head.position.set(pipe - 0.058, at, MIDDLE)

  const cap = lathe([[0, 0], [0.024, 0], [0.025, 0.004], [0.02, 0.011], [0.01, 0.015], [0, 0.016]], look.plastic, 40)
  cap.rotation.z = Math.PI / 2
  cap.position.set(pipe - 0.093, at, MIDDLE)

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 24), look.chrome)
  body.rotation.z = Math.PI / 2
  body.position.set(pipe - 0.004, at, MIDDLE)

  const outlet = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, end - pipe, 20), look.chrome)
  outlet.rotation.z = Math.PI / 2
  outlet.position.set((end + pipe) / 2, at, MIDDLE)

  return [
    rosette(pipe, MIDDLE),
    rod(at - 0.012, 0.0075, [pipe, 0, MIDDLE], look.enamel),
    hexNut(0.012, 0.012, [pipe, at - 0.018, MIDDLE]),
    body,
    outlet,
    hexNut(0.0135, 0.012, [end - 0.012, at, MIDDLE], [0, 0, Math.PI / 2]),
    hexNut(0.0145, 0.008, [pipe - 0.038, at, MIDDLE], [0, 0, Math.PI / 2]),
    head,
    cap,
  ]
}

function lockshieldValve() {
  const end = -LENGTH / 2
  const pipe = end - 0.03
  const at = LIFT + 0.03
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.022, 24), look.plastic)
  cap.rotation.x = Math.PI / 2
  cap.position.set(pipe, at - 0.004, FRONT - 0.005)

  return [
    rosette(pipe, MIDDLE + 0.012),
    tube([[pipe, 0, MIDDLE + 0.012], [pipe, at, MIDDLE + 0.012], [end + 0.01, at, MIDDLE + 0.012]], 0.0075, look.enamel, 0.018),
    hexNut(0.0125, 0.026, [pipe, at - 0.004, MIDDLE + 0.012]),
    hexNut(0.012, 0.01, [end - 0.008, at, MIDDLE + 0.012], [0, 0, Math.PI / 2]),
    cap,
  ]
}

export function radiator(x: number, z: number, turn: number) {
  const panel = (front: number, grooves: number[]) => place(new THREE.Mesh(pressedPanel(grooves), look.enamel), [0, LIFT, front])
  const endCover = (side: number) => soft([0.005, HEIGHT, FRONT - BACK], [side * (LENGTH / 2 + 0.0025), LIFT, MIDDLE], look.enamel, 0.002)
  const fins = convectorFins(0.011)
  fins.position.set(0, LIFT + HEIGHT / 2 - 0.004, MIDDLE)

  const group = named('Radiator 180×20 – low panel convector on floor stands', [
    panel(FRONT, [HEIGHT * 0.32, HEIGHT * 0.68]),
    panel(BACK + SHEET, []),
    fins,
    grille(0.012),
    endCover(-1),
    endCover(1),
    ...[-0.7, 0, 0.7].flatMap(floorStand),
    ...thermostaticValve(),
    ...lockshieldValve(),
  ], [x, z], turn)
  group.userData.type = 'fixture'
  return group
}

const TOP = 2.4
const ROD = { height: 2.43, out: 0.11 }

function looseFolds(folds: number, next: Next) {
  const widths = Array.from({ length: folds }, () => 0.45 + next() * 1.1)
  const total = widths.reduce((sum, width) => sum + width, 0)
  const edges = [0]
  for (const width of widths) edges.push(edges[edges.length - 1] + width / total)

  return (u: number) => {
    const after = edges.findIndex(edge => edge > u)
    const which = after < 0 ? folds - 1 : after - 1
    return which + (u - edges[which]) / (edges[which + 1] - edges[which])
  }
}

function sheet(from: number, to: number, seed: number, { folds, sweep, sway }: { folds: number; sweep: number; sway: number }) {
  const next = random(seed)
  const columns = 200
  const rows = 150
  const drop = TOP + 0.014
  const width = Math.abs(to - from)
  const toward = Math.sign(to - from)
  const depth = Array.from({ length: folds + 2 }, () => 0.012 + next() ** 0.7 * 0.06)
  const drift = Array.from({ length: folds + 2 }, () => next() * Math.PI * 2)
  const loose = looseFolds(folds, next)
  const { smoothstep, lerp } = THREE.MathUtils

  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows)
  const position = geometry.attributes.position
  const uv = geometry.attributes.uv

  for (let index = 0; index < position.count; index++) {
    const u = index % (columns + 1) / columns
    const v = Math.floor(index / (columns + 1)) / rows
    const settle = smoothstep(v, 0, 0.35)
    const fold = lerp(u * folds, loose(u), settle)
    const which = Math.min(folds, Math.floor(fold))
    const blend = smoothstep(fold - which, 0, 1)
    const wander = settle * (0.7 * Math.sin(v * 2.4 + drift[which]) + 0.35 * Math.sin(v * 5.7 + fold * 1.9)) * v
    const amplitude = lerp(depth[which], depth[which + 1], blend) * (0.75 + 0.35 * Math.sin(v * 3.1 + drift[which + 1]))
    const angle = (fold + 0.25) * Math.PI * 2 + wander
    const wave = Math.sin(angle) + 0.22 * Math.sin(angle * 2 + drift[which])
    const heading = smoothstep(v, 0, 0.03)

    const swing = sway * v ** 1.3 * Math.sin(u * Math.PI * 1.4 + seed)
    const kick = smoothstep(v, 0.8, 1) * (0.02 + 0.025 * Math.sin(fold * 1.1 + seed))
    const crumple = smoothstep(v, 0.9, 1) * 0.006 * Math.sin(u * 70 + seed + v * 9)
    const reach = sweep * u ** 1.5 * v ** 1.6 + 0.04 * u ** 3 * Math.sin(v * Math.PI)

    let y = TOP - v * drop
    let out = ROD.out + amplitude * (0.5 + 0.5 * heading) * wave + swing + kick + crumple
    if (y < 0.004) {
      out += (0.004 - y) * 1.6
      y = 0.004
    }

    const x = from + toward * (u * width + reach)
    const overRadiator = smoothstep(LENGTH / 2 + 0.24 - Math.abs(x), 0, 0.1) * smoothstep(LIFT + HEIGHT + 0.35 - y, 0, 0.3)
    position.setXYZ(index, x, y, Math.max(out + overRadiator * 0.11, 0.015))
    uv.setXY(index, u * width * 2.4, (1 - v) * drop)
  }

  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, look.voile)
}

function rings(from: number, to: number, folds: number) {
  const width = to - from
  const ring = new THREE.TorusGeometry(0.017, 0.0028, 8, 28)
  const pins = Array.from({ length: folds }, (_, index) => {
    const x = from + width * (index + 0.75) / folds
    return [
      ring.clone().translate(x, ROD.height, ROD.out),
      new THREE.BoxGeometry(0.002, 0.026, 0.004).translate(x, ROD.height - 0.03, ROD.out - 0.002),
    ]
  })
  return new THREE.Mesh(mergeGeometries(pins.flat()), look.brass)
}

function curtainRod(from: number, to: number) {
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, to - from, 24), look.brass)
  bar.rotation.z = Math.PI / 2
  bar.position.set((from + to) / 2, ROD.height, ROD.out)

  const finial = (side: number) => {
    const mesh = lathe([[0, 0], [0.012, 0], [0.012, 0.006], [0.008, 0.01], [0.016, 0.022], [0.019, 0.034], [0.014, 0.046], [0.004, 0.052], [0, 0.053]], look.brass, 32)
    mesh.rotation.z = side * -Math.PI / 2
    mesh.position.set(side < 0 ? from : to, ROD.height, ROD.out)
    return mesh
  }

  const bracket = (x: number) => {
    const plate = lathe([[0, 0], [0.024, 0], [0.024, 0.004], [0.018, 0.009], [0, 0.009]], look.brass, 32)
    plate.rotation.x = Math.PI / 2
    plate.position.set(x, ROD.height + 0.03, 0)
    const arm = tube([[x, ROD.height + 0.03, 0.008], [x, ROD.height + 0.03, ROD.out - 0.005], [x, ROD.height + 0.012, ROD.out]], 0.005, look.brass, 0.012)
    return [plate, arm]
  }

  return [bar, finial(-1), finial(1), ...bracket(from + 0.08), ...bracket(to - 0.08), ...bracket((from + to) / 2)]
}

export const curtains = (x: number, z: number, turn: number) => place(adjustable({
  drawn: { type: 'range', label: 'Drawn', default: 0, min: 0, max: 100, step: 5, unit: '%' },
}, ({ drawn }) => voile(drawn / 100)), [x, 0, z], [0, turn, 0])

function voile(drawn: number) {
  const half = 1.75
  const right = 1.12 * (1 - drawn)
  const left = -1.07 * (1 - drawn)
  return named('Curtains – cream voile on a brass rod', [
    ...curtainRod(-half, half),
    sheet(half - 0.06, right, 7, { folds: 11, sweep: 0.14 * (1 - drawn), sway: 0.03 }),
    rings(right, half - 0.06, 11),
    sheet(-half + 0.06, left, 19, { folds: 12, sweep: 0.3 * (1 - drawn), sway: 0.045 }),
    rings(-half + 0.06, left, 12),
  ])
}
