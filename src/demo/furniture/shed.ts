import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as look from '../materials.ts'
import { block, metric, named, soft } from '../shapes.ts'

const BOARD = { width: 0.12, thick: 0.019 }
const BATTEN = { width: 0.045, thick: 0.022 }
interface Gap {
  from: number
  to: number
  bottom: number
  top: number
}

type Lay = (size: THREE.Vector3Tuple, along: number, bottom: number, out: number) => THREE.BufferGeometry

const FOOTING = 0.08
const OVERHANG = 0.08

function plank([width, height, depth]: THREE.Vector3Tuple, [x, bottom, z]: THREE.Vector3Tuple) {
  return metric(new THREE.BoxGeometry(width, height, depth), [x, bottom, z]).translate(x, bottom + height / 2, z)
}

function clad(span: number, top: (along: number) => number, openings: Gap[], lay: Lay) {
  const pieces: THREE.BufferGeometry[] = []
  const count = Math.ceil(span / BOARD.width)

  const upright = (along: number, width: number, thick: number, out: number) => {
    const height = top(along)
    const cuts = openings.filter(({ from, to }) => along + width / 2 > from && along - width / 2 < to)
    const spans = cuts.length ? [[FOOTING, cuts[0].bottom], [cuts[0].top, height]] : [[FOOTING, height]]
    for (const [bottom, upper] of spans) if (upper - bottom > 0.01) pieces.push(lay([width, upper - bottom, thick], along, bottom, out))
  }

  for (let index = 0; index < count; index++) upright((index + 0.5) * span / count, span / count - 0.003, BOARD.thick, BOARD.thick / 2)
  for (let index = 1; index < count; index++) upright(index * span / count, BATTEN.width, BATTEN.thick, BOARD.thick + BATTEN.thick / 2)
  return pieces
}

export function leanToShed(name: string, [x, z]: [number, number], { width, depth, high, low }: { width: number; depth: number; high: number; low: number }, turn: number) {
  const slope = (high - low) / depth
  const frontTop = low - 0.04
  const sideTop = (along: number) => high - 0.04 - slope * along

  const door = { from: width / 2 - 0.95, to: width / 2 - 0.15, bottom: FOOTING + 0.02, top: FOOTING + 1.86 }
  const pane = { from: -width / 2 + 0.3, to: -width / 2 + 0.85, bottom: 1.2, top: 1.62 }

  const front = clad(width, () => frontTop, [door, pane], ([w, h, t], along, bottom, out) => plank([w, h, t], [along - width / 2, bottom, depth / 2 + out]))
  const back = clad(width, () => high - 0.04, [], ([w, h, t], along, bottom, out) => plank([w, h, t], [along - width / 2, bottom, -depth / 2 - out]))
  const west = clad(depth, sideTop, [], ([w, h, t], along, bottom, out) => plank([t, h, w], [-width / 2 - out, bottom, along - depth / 2]))
  const east = clad(depth, sideTop, [], ([w, h, t], along, bottom, out) => plank([t, h, w], [width / 2 + out, bottom, along - depth / 2]))

  const face = depth / 2 + BOARD.thick
  const leafBoards = Array.from({ length: 6 }, (_, index) => {
    const share = (door.to - door.from - 0.01) / 6
    return plank([share - 0.004, door.top - door.bottom - 0.01, BOARD.thick], [door.from + 0.005 + (index + 0.5) * share, door.bottom + 0.005, face - BOARD.thick / 2 + 0.002])
  })

  const trim = [
    plank([0.07, door.top - FOOTING + 0.07, 0.022], [door.from - 0.035, FOOTING, face + 0.011]),
    plank([0.07, door.top - FOOTING + 0.07, 0.022], [door.to + 0.035, FOOTING, face + 0.011]),
    plank([door.to - door.from + 0.14, 0.07, 0.022], [(door.from + door.to) / 2, door.top, face + 0.011]),
    plank([pane.to - pane.from + 0.14, 0.07, 0.022], [(pane.from + pane.to) / 2, pane.top, face + 0.011]),
    plank([pane.to - pane.from + 0.18, 0.045, 0.06], [(pane.from + pane.to) / 2, pane.bottom - 0.045, face + 0.02]),
  ]

  const ledges = [door.bottom + 0.22, door.top - 0.22]
  const brace = { across: door.to - door.from - 0.2, rise: ledges[1] - ledges[0] - 0.1 }
  const frame = [
    ...ledges.map(y => plank([door.to - door.from - 0.04, 0.1, 0.02], [(door.from + door.to) / 2, y - 0.05, face + 0.016])),
    metric(new THREE.BoxGeometry(Math.hypot(brace.across, brace.rise), 0.09, 0.02)).rotateZ(-Math.atan2(brace.rise, brace.across)).translate((door.from + door.to) / 2, (ledges[0] + ledges[1]) / 2, face + 0.016),
  ]

  const corners = [-1, 1].flatMap(side => [
    plank([0.07, frontTop - FOOTING, 0.024], [side * (width / 2 + BOARD.thick - 0.035 + 0.012), FOOTING, face + 0.012]),
    plank([0.024, frontTop - FOOTING, 0.07], [side * (width / 2 + BOARD.thick + 0.012), FOOTING, depth / 2 - 0.035 + BOARD.thick]),
  ])

  const run = Math.hypot(depth + OVERHANG + 0.02, high - low)
  const pitch = Math.atan2(high - low, depth + OVERHANG + 0.02)
  const roofAt = (offset: number, size: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(metric(new THREE.BoxGeometry(width + OVERHANG * 2 + BOARD.thick * 2, size, run)), material)
    mesh.rotation.x = pitch
    mesh.position.set(0, (high + low) / 2 + offset, (OVERHANG - 0.02) / 2)
    return mesh
  }

  const barge = (side: number) => {
    const mesh = new THREE.Mesh(metric(new THREE.BoxGeometry(0.022, 0.12, run + 0.02), [side, 0, 0]), look.tarredBoards)
    mesh.rotation.x = pitch
    mesh.position.set(side * (width / 2 + OVERHANG + BOARD.thick + 0.011), (high + low) / 2 - 0.01, (OVERHANG - 0.02) / 2)
    return mesh
  }

  const hinge = (y: number) => [
    soft([0.36, 0.035, 0.005], [door.to - 0.2, y, face + 0.004], look.galvanised, 0.002),
    soft([0.03, 0.12, 0.006], [door.to + 0.025, y - 0.042, face + 0.004], look.galvanised, 0.002),
  ]

  const glazing = [
    ...[pane.from, pane.to].map(at => block([0.045, pane.top - pane.bottom, 0.06], [at, pane.bottom, face - 0.02], look.ral9010)),
    block([pane.to - pane.from, 0.045, 0.06], [(pane.from + pane.to) / 2, pane.bottom - 0.0225, face - 0.02], look.ral9010),
    block([pane.to - pane.from, 0.045, 0.06], [(pane.from + pane.to) / 2, pane.top - 0.0225, face - 0.02], look.ral9010),
    block([0.03, pane.top - pane.bottom, 0.04], [(pane.from + pane.to) / 2, pane.bottom, face - 0.02], look.ral9010),
    block([pane.to - pane.from, pane.top - pane.bottom, 0.004], [(pane.from + pane.to) / 2, pane.bottom, face - 0.03], look.glass),
    block([pane.to - pane.from, pane.top - pane.bottom, 0.01], [(pane.from + pane.to) / 2, pane.bottom, face - 0.1], look.charred),
  ]

  const footings = [-1, 1].flatMap(sideX => [-1, 1].map(sideZ => block([0.2, FOOTING, 0.2], [sideX * (width / 2 - 0.1), 0, sideZ * (depth / 2 - 0.1)], look.pavingFlag)))

  return named(name, [
    new THREE.Mesh(mergeGeometries([...front, ...back, ...west, ...east, ...leafBoards]), look.tarredBoards),
    new THREE.Mesh(mergeGeometries([...trim, ...corners, ...frame]), look.ral9010),
    block([width - 0.01, low - 0.06 - FOOTING, depth - 0.01], [0, FOOTING, 0], look.charred),
    roofAt(0, 0.04, look.tarredBoards),
    roofAt(0.023, 0.006, look.roofFelt),
    barge(-1),
    barge(1),
    new THREE.Mesh(plank([width + OVERHANG * 2 + BOARD.thick * 2 + 0.044, 0.12, 0.022], [0, low - 0.1, depth / 2 + OVERHANG + 0.03]), look.tarredBoards),
    ...hinge(door.top - 0.25),
    ...hinge(door.bottom + 0.25),
    soft([0.03, 0.16, 0.02], [door.from + 0.07, 1.0, face + 0.012], look.powderBlack, 0.006),
    ...glazing,
    ...footings,
  ], [x, z], turn)
}
