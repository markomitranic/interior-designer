import * as THREE from 'three'
import * as look from '../materials.js'
import { block, lathe, named, padded, place, random, rod, tube } from '../shapes.js'

const VASES = [
  [[0, 0], [0.05, 0], [0.07, 0.05], [0.07, 0.12], [0.04, 0.2], [0.03, 0.24], [0.035, 0.25]],
  [[0, 0], [0.04, 0], [0.09, 0.06], [0.08, 0.1], [0.03, 0.12]],
  [[0, 0], [0.035, 0], [0.045, 0.1], [0.04, 0.22], [0.02, 0.3], [0.025, 0.31]],
  [[0, 0], [0.06, 0], [0.085, 0.03], [0.09, 0.06], [0.085, 0.062], [0.075, 0.035], [0, 0.03]],
]

function shelfOfThings(spaces, seed) {
  const next = random(seed)
  const book = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.75 }), 600)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  const extras = []
  let count = 0

  const add = ([width, height, depth], [x, y, z], tilt = 0, tone) => {
    pose.position.set(x, y + height / 2, z)
    pose.rotation.set(0, 0, tilt)
    pose.scale.set(width, height, depth)
    pose.updateMatrix()
    book.setMatrixAt(count, pose.matrix)
    book.setColorAt(count, color.set(tone ?? look.books[Math.floor(next() * look.books.length)]).offsetHSL(0, 0, (next() - 0.5) * 0.06))
    count++
  }

  for (const { from, to, bottom, clearance, back } of spaces) {
    let cursor = from + 0.01
    const ornament = next() < 0.55
    const stop = ornament ? from + (to - from) * (0.45 + next() * 0.25) : to - 0.02

    while (cursor < stop) {
      const thick = 0.018 + next() * 0.03
      const tall = Math.min(clearance - 0.03, 0.19 + next() * 0.11)
      const deep = 0.15 + next() * 0.07
      add([thick, tall, deep], [cursor + thick / 2, bottom, back + deep / 2 + 0.02])
      cursor += thick + 0.002
    }

    if (next() < 0.5) {
      const thick = 0.025
      const tall = 0.22
      add([thick, tall, 0.17], [cursor + 0.06, bottom - 0.004, back + 0.105], -0.3)
      cursor += 0.1
    }

    if (!ornament) continue

    if (next() < 0.5) {
      let stack = bottom
      for (let lying = 0; lying < 2 + Math.floor(next() * 3); lying++) {
        const thick = 0.025 + next() * 0.02
        add([0.2 + next() * 0.04, thick, 0.15 + next() * 0.04], [cursor + 0.14, stack, back + 0.12])
        stack += thick
      }
      cursor += 0.26
    }

    const shape = VASES[Math.floor(next() * VASES.length)]
    const vase = lathe(shape, look.ceramics[Math.floor(next() * look.ceramics.length)])
    extras.push(place(vase, [Math.min(cursor + 0.1, to - 0.1), bottom, back + 0.14]))
  }

  book.count = count
  book.instanceMatrix.needsUpdate = true
  return [book, ...extras]
}

export function bookcase(x, z) {
  const width = 2.46
  const height = 2.4
  const depth = 0.34
  const bay = width / 3
  const levels = [0.78, 1.18, 1.58, 1.98]
  const back = -depth / 2 + 0.012

  const uprights = [0, 1, 2, 3].map(index => block([0.024, height, depth], [-width / 2 + index * bay, 0, 0], look.oak))
  const shelves = [...levels, height - 0.024].map(y => block([width, 0.024, depth], [0, y - 0.024, 0], look.oak))
  const doors = [0, 1, 2, 3, 4, 5].map(index => {
    const left = -width / 2 + index * (bay / 2)
    return padded([bay / 2 - 0.008, 0.64, 0.02], look.oak, { radius: 0.003 }).translateX(left + bay / 4).translateY(0.42).translateZ(depth / 2 - 0.01)
  })
  const knobs = [0, 1, 2].map(index => [-width / 2 + index * bay + bay / 2 - 0.03, -width / 2 + index * bay + bay / 2 + 0.03])
    .flat()
    .map(knobX => rod(0.05, 0.007, [knobX, 0.62, depth / 2 + 0.006], look.brass).rotateX(Math.PI / 2))

  const spaces = levels.flatMap(bottom => [0, 1, 2].map(index => ({
    from: -width / 2 + index * bay + 0.012,
    to: -width / 2 + (index + 1) * bay - 0.012,
    bottom,
    clearance: 0.376,
    back,
  })))

  return named('Bookcase wall 246×240', [
    block([width, 0.08, depth - 0.04], [0, 0, -0.02], look.oak),
    block([width, height, 0.012], [0, 0, back - 0.006], look.oak),
    ...uprights,
    ...shelves,
    block([width, 0.024, depth], [0, 0.08, 0], look.oak),
    ...doors,
    ...knobs,
    ...shelfOfThings(spaces, 11),
  ], [x, z])
}

function turntable() {
  const arm = tube([[0.14, 0.095, 0.11], [0.14, 0.095, -0.04], [0.09, 0.093, -0.11]], 0.004, look.aluminium, 0.05)

  const deck = new THREE.Group()
  deck.add(
    padded([0.44, 0.07, 0.35], look.walnut, { radius: 0.008 }),
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.014, 64), look.aluminium), [-0.04, 0.042, 0]),
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.003, 64), look.vinyl), [-0.04, 0.05, 0]),
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.0035, 32), look.label), [-0.04, 0.05, 0]),
    rod(0.025, 0.012, [0.14, 0.035, 0.11], look.aluminium),
    arm,
  )
  deck.position.y = 0.035
  return deck
}

export function recordCabinet(x, z, turn) {
  const next = random(31)
  const width = 1.47
  const height = 0.6
  const depth = 0.39
  const cube = width / 4
  const lift = 0.1

  const sleeve = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 0.31, 0.31), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 160)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  let count = 0

  for (const compartment of [0, 1, 3]) {
    let cursor = -width / 2 + compartment * cube + 0.03
    const end = cursor + cube - 0.06 - next() * 0.08
    while (cursor < end) {
      pose.position.set(cursor, lift + 0.02 + 0.155, 0.01)
      pose.rotation.set(0, 0, (next() - 0.5) * 0.05)
      pose.updateMatrix()
      sleeve.setMatrixAt(count, pose.matrix)
      sleeve.setColorAt(count, color.set(look.sleeves[Math.floor(next() * look.sleeves.length)]))
      count++
      cursor += 0.0055 + next() * 0.002
    }
  }

  sleeve.count = count
  const top = lift + height

  return named('Record cabinet 147×39', [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sideX, sideZ]) => rod(lift, 0.018, [sideX * (width / 2 - 0.05), 0, sideZ * (depth / 2 - 0.05)], look.ashSolid)),
    block([width, 0.022, depth], [0, lift, 0], look.oak),
    block([width, 0.022, depth], [0, top - 0.022, 0], look.oak),
    block([width, height, 0.01], [0, lift, -depth / 2 + 0.005], look.oak),
    ...[0, 1, 2, 3, 4].map(index => block([0.022, height, depth], [-width / 2 + index * cube, lift, 0], look.oak)),
    sleeve,
    place(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.3), look.blackened), [-width / 2 + 2.5 * cube, lift + 0.067, 0]),
    place(turntable(), [-0.25, top, 0]),
    place(new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.004), new THREE.MeshStandardMaterial({ color: look.sleeves[2], roughness: 0.7 })), [0.25, top + 0.15, -0.16], [-0.12, 0, 0]),
  ], [x, z], turn)
}
