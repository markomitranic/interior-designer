import * as THREE from 'three'
import * as look from './materials.js'
import { block, named, random, rod, soft, tube } from './shapes.js'

export const WIDTH = 6
export const DEPTH = 4.5
export const HEIGHT = 2.6
const THICK = 0.16

function wall(name, length, openings = []) {
  const group = new THREE.Group()
  group.name = name
  group.userData.wall = true

  const piece = (from, to, bottom, top) => {
    if (to - from < 0.001 || top - bottom < 0.001) return
    group.add(block([to - from, top - bottom, THICK], [(from + to) / 2 - length / 2, bottom, 0], look.plaster))
  }

  let cursor = 0
  for (const { at, width, sill, top } of openings) {
    piece(cursor, at, 0, HEIGHT)
    piece(at, at + width, 0, sill)
    piece(at, at + width, top, HEIGHT)
    cursor = at + width
  }

  piece(cursor, length, 0, HEIGHT)
  return group
}

function window(name, width, sill, height) {
  const frame = 0.06
  const parts = [
    block([width, frame, 0.1], [0, sill, 0], look.paint),
    block([width, frame, 0.1], [0, sill + height - frame, 0], look.paint),
    block([frame, height, 0.1], [-width / 2 + frame / 2, sill, 0], look.paint),
    block([frame, height, 0.1], [width / 2 - frame / 2, sill, 0], look.paint),
    block([0.05, height, 0.08], [0, sill, 0], look.paint),
    block([width + 0.1, 0.03, 0.26], [0, sill - 0.03, -0.08], look.paint),
  ]

  const pane = block([width - frame * 2, height - frame * 2, 0.01], [0, sill + frame, 0], look.glass)
  pane.userData.shadow = false

  const group = named(name, [...parts, pane])
  group.userData.wall = true
  return group
}

function floor() {
  const next = random(7)
  const group = new THREE.Group()
  group.name = `Floor – oak planks ${WIDTH * 100}×${DEPTH * 100}`

  group.add(block([WIDTH, 0.01, DEPTH], [0, -0.025, 0], look.subfloor))

  const plank = 0.18
  for (let row = 0; row * plank < DEPTH; row++) {
    let x = -WIDTH / 2 - next() * 1.2

    while (x < WIDTH / 2) {
      const start = Math.max(x, -WIDTH / 2)
      const end = Math.min(x + 1.6 + next() * 0.8, WIDTH / 2)
      const material = look.planks[Math.floor(next() * look.planks.length)]
      group.add(block([end - start - 0.004, 0.02, plank - 0.004], [(start + end) / 2, -0.02, -DEPTH / 2 + row * plank + plank / 2], material))
      x = end
    }
  }

  return group
}

function radiator() {
  const fins = Array.from({ length: 22 }, (_, index) => block([0.04, 0.5, 0.08], [-0.55 + index * 0.0524, 0.15, 0], look.paint))
  return named('Radiator 120×60', fins, [-0.9, DEPTH / 2 - 0.12])
}

function curtains() {
  const panel = (x) => {
    const folds = Array.from({ length: 6 }, (_, index) => {
      const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 12), look.linen)
      fold.position.set(x - 0.22 + index * 0.088, 0.04 + 2.35 / 2, 0)
      fold.scale.z = 0.7
      return fold
    })
    return folds
  }

  const group = named('Curtains – linen', [
    ...panel(-2.18),
    ...panel(0.38),
    block([3.2, 0.025, 0.025], [-0.9, 2.42, 0], look.blackened),
  ], [0, DEPTH / 2 - 0.12])

  group.userData.wall = true
  return group
}

function door() {
  const width = 0.9
  const height = 2.1
  const jamb = 0.04
  const clear = width - jamb * 2
  const head = height - jamb
  const sill = 0.02
  const face = THICK / 2

  const frame = [
    block([jamb, height, THICK], [-width / 2 + jamb / 2, 0, 0], look.paint),
    block([jamb, height, THICK], [width / 2 - jamb / 2, 0, 0], look.paint),
    block([clear, jamb, THICK], [0, head, 0], look.paint),
    block([clear, sill, THICK + 0.03], [0, 0, 0.015], look.oak),
  ]

  const stops = [
    block([0.025, head - sill, 0.015], [-clear / 2 + 0.0125, sill, 0.0055], look.paint),
    block([0.025, head - sill, 0.015], [clear / 2 - 0.0125, sill, 0.0055], look.paint),
    block([clear, 0.025, 0.015], [0, head - 0.025, 0.0055], look.paint),
  ]

  const leaf = soft([clear - 0.006, head - sill - 0.007, 0.055], [0, sill + 0.004, 0.0405], look.paint, 0.003)

  const architrave = (z) => [
    block([0.065, head + 0.006, 0.012], [-clear / 2 - 0.0385, 0, z], look.paint),
    block([0.065, head + 0.006, 0.012], [clear / 2 + 0.0385, 0, z], look.paint),
    block([clear + 0.142, 0.065, 0.012], [0, head + 0.006, z], look.paint),
  ]

  const rose = (y, z, side) => {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 24), look.blackened)
    disc.rotation.x = Math.PI / 2
    disc.position.set(0.34, y, z + side * 0.005)
    return disc
  }

  const lever = (z, side) => [
    rose(1.02, z, side),
    rose(0.94, z, side),
    tube([[0.34, 1.02, z], [0.34, 1.02, z + side * 0.055], [0.21, 1.02, z + side * 0.055]], 0.0095, look.blackened, 0.02),
  ]

  const hinges = [0.22, 1.05, 1.86].map((y) => rod(0.1, 0.008, [-clear / 2 + 0.003, y, 0.072], look.blackened))

  const group = named('Door 90×210', [
    ...frame,
    ...stops,
    leaf,
    ...architrave(-face - 0.006),
    ...architrave(face + 0.006),
    ...lever(0.013, -1),
    ...lever(0.068, 1),
    ...hinges,
  ], [WIDTH / 2 + THICK / 2, -1.4], Math.PI / 2)

  group.userData.wall = true
  return group
}

export function room() {
  const north = wall('Wall N', WIDTH + THICK * 2)
  north.position.set(0, 0, -DEPTH / 2 - THICK / 2)

  const south = wall('Wall S', WIDTH + THICK * 2, [{ at: 1.06, width: 2.4, sill: 0.62, top: 2.2 }])
  south.position.set(0, 0, DEPTH / 2 + THICK / 2)

  const west = wall('Wall W', DEPTH)
  west.position.set(-WIDTH / 2 - THICK / 2, 0, 0)
  west.rotation.y = Math.PI / 2

  const east = wall('Wall E', DEPTH, [{ at: 0.4, width: 0.9, sill: 0, top: 2.1 }])
  east.position.set(WIDTH / 2 + THICK / 2, 0, 0)
  east.rotation.y = -Math.PI / 2

  const view = window('Window 240×158', 2.4, 0.62, 1.58)
  view.position.set(-0.9, 0, DEPTH / 2 + THICK / 2)

  return [floor(), north, south, west, east, view, door(), radiator(), curtains()]
}
