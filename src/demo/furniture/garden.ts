import * as THREE from 'three'
import { adjustable } from 'interior-designer'
import { brightness, dimmed } from '../light.ts'
import * as look from '../materials.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from '../models.ts'
import { about, metric, named, place, rod, soft, swept } from '../shapes.ts'

const [table, chair] = await Promise.all([model('tarno-table'), model('tarno-chair')])

export function tarnoTable() {
  return about(named('TÄRNÖ table 55×54 – acacia, black steel', [table.clone()]), {
    heldBy: 'floor',
    kind: 'Garden',
    note: 'Folds flat for the winter.',
    facts: { Maker: 'IKEA', Material: 'Solid acacia, powder-coated steel', Article: '700.954.29' },
    links: { IKEA: 'https://www.ikea.com/gb/en/p/taernoe-table-outdoor-black-light-brown-stained-70095429/' },
  })
}

export function tarnoChair() {
  return about(named('TÄRNÖ chair – acacia, black steel', [place(chair.clone(), [0, 0, 0], [0, Math.PI, 0])]), {
    heldBy: 'floor',
    kind: 'Garden',
    note: 'Folds flat for the winter.',
    facts: { Maker: 'IKEA', Material: 'Solid acacia, powder-coated steel', Article: '900.954.28' },
    links: { IKEA: 'https://www.ikea.com/gb/en/p/taernoe-chair-outdoor-foldable-black-light-brown-stained-90095428/' },
  })
}

export const gronsprot = (name: string, [x, y, z]: THREE.Vector3Tuple, turn: number) =>
  place(adjustable({ brightness }, ({ brightness }) => wallLight(name, y, brightness)), [x, 0, z], [0, turn, 0])

function wallLight(name: string, y: number, brightness: number) {
  const glow = dimmed(look.glow, brightness)
  const radius = 0.0375
  const tall = 0.28
  const out = 0.12 - radius

  const lens = (side: number) => {
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(radius - 0.006, radius - 0.006, 0.004, 40), glow)
    glass.position.set(0, y + side * (tall / 2 - 0.006), out)
    glass.userData.shadow = false
    return glass
  }

  const seam = (side: number) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.0004, 0.0009, 6, 48), look.powderBlack)
    ring.rotation.x = Math.PI / 2
    ring.position.set(0, y + side * (tall / 2 - 0.03), out)
    return ring
  }

  const beam = (side: number) => {
    const light = new THREE.SpotLight('#ffd6a0', 4 * brightness / 100, 4.5, 0.32, 0.7, 2)
    light.position.set(0, y + side * tall / 2, out)
    light.target.position.set(0, y + side * 3, out - 0.02)
    return [light, light.target]
  }

  return named(name, [
    soft([0.06, 0.11, 0.012], [0, y - 0.055, 0.006], look.powderBlack, 0.003),
    soft([0.028, 0.028, out], [0, y - 0.014, out / 2], look.powderBlack, 0.004),
    rod(tall, radius, [0, y - tall / 2, out], look.powderBlack),
    rod(0.012, radius - 0.004, [0, y + tall / 2 - 0.006, out], look.powderBlack),
    rod(0.012, radius - 0.004, [0, y - tall / 2 - 0.006, out], look.powderBlack),
    lens(1),
    lens(-1),
    seam(1),
    seam(-1),
    ...beam(1),
    ...beam(-1),
  ])
}

type Hanging = [from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, sag: number, count: number]

export const festoon = (name: string, ...hanging: Hanging) => adjustable({ brightness }, ({ brightness }) => lightString(name, brightness, ...hanging))

function lightString(name: string, brightness: number, ...[from, to, sag, count]: Hanging) {
  const glow = dimmed(look.glow, brightness)
  const start = new THREE.Vector3(...from)
  const end = new THREE.Vector3(...to)
  const along = (t: number) => start.clone().lerp(end, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))
  const cable = Array.from({ length: 25 }, (_, index) => along(index / 24).toArray())

  const bulbs = Array.from({ length: count }, (_, index) => {
    const at = along((index + 0.5) / count)
    const bulb = place(new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), glow), [at.x, at.y - 0.07, at.z])
    bulb.scale.y = 1.25
    bulb.userData.shadow = false
    return [
      rod(0.03, 0.012, [at.x, at.y - 0.04, at.z], look.cord),
      bulb,
    ]
  }).flat()

  const middle = along(0.5)

  return named(name, [
    swept(cable, 0.003, look.cord, 48),
    ...bulbs,
    place(new THREE.PointLight('#ffcf94', 2.5 * brightness / 100, 6, 2), [middle.x, middle.y - 0.15, middle.z]),
  ])
}

const STAVE = { width: 0.055, thick: 0.021, tall: 0.8, tip: 0.03, lift: 0.06 }
const RAIL = { height: 0.07, thick: 0.021, inset: 0.165 }
const SKAGEN = { module: 1.5, pitch: 0.1, post: 0.07, gatePost: 0.09, gatePitch: 0.093 }

function picket(x: number) {
  const { width, thick, tall, tip, lift } = STAVE
  const shape = new THREE.Shape([[-width / 2, 0], [width / 2, 0], [width / 2, tall - tip], [0, tall], [-width / 2, tall - tip]].map(([u, v]) => new THREE.Vector2(u, v)))
  return metric(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }), [x, lift, 0]).translate(x, lift, 0)
}

function board([width, height, depth]: THREE.Vector3Tuple, [x, y, z]: THREE.Vector3Tuple, turn = 0) {
  return metric(new THREE.BoxGeometry(width, height, depth), [x, y, z]).rotateZ(turn).translate(x, y, z).toNonIndexed()
}

function post(x: number, size: number, z: number) {
  const tall = STAVE.lift + STAVE.tall + 0.03
  const cap = new THREE.ConeGeometry(size * Math.SQRT1_2, 0.035, 4).rotateY(Math.PI / 4).translate(x, tall + 0.0175, z)
  return [board([size, tall, size], [x, tall / 2, z]), metric(cap).toNonIndexed()]
}

function rails(from: number, to: number, z: number) {
  const { height, thick, inset } = RAIL
  const top = STAVE.lift + STAVE.tall - inset
  const bottom = STAVE.lift + inset
  return [top, bottom].map(y => board([to - from, height, thick], [(from + to) / 2, y, z - thick / 2]))
}

function pickets(from: number, to: number, pitch: number) {
  const span = to - from
  const count = Math.floor((span - STAVE.width) / pitch) + 1
  const start = from + (span - (count - 1) * pitch) / 2
  return Array.from({ length: count }, (_, index) => picket(start + index * pitch))
}

function painted(parts: (THREE.BufferGeometry | THREE.BufferGeometry[])[]) {
  return new THREE.Mesh(mergeGeometries(parts.flat()), look.ral9010)
}

export function skagenFence(name: string, fromX: number, toX: number, z: number, ground: number) {
  const { module, pitch, post: size } = SKAGEN
  const length = toX - fromX
  const posts: number[] = []
  for (let at = size / 2; at < length - size / 2 - 0.3; at += module + size) posts.push(at)
  posts.push(length - size / 2)

  const behind = -RAIL.thick - size / 2
  const modules = posts.slice(1).map((at, index) => pickets(posts[index] + size / 2, at - size / 2, pitch))

  const group = named(name, [painted([...modules, ...posts.map(at => post(at, size, behind)), ...rails(0, length, 0)])], [fromX, z])
  group.position.y = ground
  return group
}

export function skagenGate(name: string, fromX: number, toX: number, z: number, ground: number) {
  const { gatePost: size, gatePitch } = SKAGEN
  const hinge = size + 0.012
  const latch = toX - fromX - size - 0.012
  const top = STAVE.lift + STAVE.tall - RAIL.inset
  const bottom = STAVE.lift + RAIL.inset
  const rise = top - bottom
  const across = latch - hinge - 0.1
  const brace = Math.atan2(rise, across)
  const behind = -RAIL.thick - size / 2

  const strap = (y: number) => soft([0.26, 0.032, 0.005], [hinge + 0.12, y - 0.016, -RAIL.thick - 0.003], look.powderBlack, 0.002)

  const group = named(name, [
    painted([
      ...pickets(hinge, latch, gatePitch),
      ...rails(hinge, latch, 0),
      board([Math.hypot(across, rise) - 0.06, RAIL.height, RAIL.thick], [(hinge + latch) / 2, (top + bottom) / 2, -RAIL.thick / 2], brace),
      ...post(size / 2, size, behind),
      ...post(toX - fromX - size / 2, size, behind),
    ]),
    strap(top),
    strap(bottom),
    soft([0.05, 0.11, 0.018], [latch - 0.035, top - 0.08, -RAIL.thick - 0.009], look.powderBlack, 0.004),
    rod(0.06, 0.006, [latch + 0.004, top - 0.03, -RAIL.thick - 0.02], look.powderBlack),
  ], [fromX, z])
  group.position.y = ground
  return group
}
