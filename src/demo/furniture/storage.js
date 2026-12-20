import * as THREE from 'three'
import * as look from '../materials.js'
import { block, lathe, named, padded, place, random, rod, soft, tube } from '../shapes.js'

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

function disc(radius, height, [x, bottom, z], material, segments = 64) {
  return place(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material), [x, bottom + height / 2, z])
}

function tonearm() {
  const housing = place(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.026, 24), look.blackened), [0, 0, 0], [Math.PI / 2, 0, 0])
  const stub = place(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.04, 12), look.blackened), [0, 0, -0.03], [Math.PI / 2, 0, 0])
  const counterweight = place(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 32), look.blackened), [0, 0, -0.052], [Math.PI / 2, 0, 0])
  const shaft = place(new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.18, 12), look.blackened), [0, 0, 0.103], [Math.PI / 2, 0, 0])

  const headshell = new THREE.Group()
  headshell.add(
    block([0.014, 0.0025, 0.034], [0, -0.0025, 0.014], look.blackened),
    soft([0.015, 0.013, 0.022], [0, -0.0155, 0.014], look.deckBlack, 0.0015),
    block([0.006, 0.004, 0.007], [0, -0.0195, 0.027], look.deckBlack),
    block([0.0015, 0.0015, 0.002], [0, -0.021, 0.03], look.aluminium),
    tube([[0.006, -0.001, 0.026], [0.015, -0.001, 0.026], [0.02, 0.004, 0.026]], 0.0012, look.blackened, 0.004),
  )
  headshell.position.z = 0.193
  headshell.rotation.y = -0.4

  const arm = new THREE.Group()
  arm.add(housing, stub, counterweight, shaft, headshell)
  return arm
}

function lid() {
  const width = 0.424
  const height = 0.07
  const depth = 0.334
  const wall = 0.003

  const cover = new THREE.Group()
  cover.add(
    block([width, wall, depth], [0, height - wall, depth / 2 + 0.005], look.glass),
    block([wall, height, depth], [-width / 2 + wall / 2, 0, depth / 2 + 0.005], look.glass),
    block([wall, height, depth], [width / 2 - wall / 2, 0, depth / 2 + 0.005], look.glass),
    block([width, height, wall], [0, 0, 0.005 + wall / 2], look.glass),
    block([width, height, wall], [0, 0, depth + 0.005 - wall / 2], look.glass),
    ...[-1, 1].map(side => tube([[side * 0.175, 0.012, 0.012], [side * 0.175, 0.012, -0.004], [side * 0.175, -0.008, -0.004]], 0.0018, look.chrome, 0.004)),
  )
  cover.position.set(0, 0.048, -0.172)
  cover.rotation.x = -1.2
  return cover
}

function turntable() {
  const foot = [[0, 0], [0.019, 0], [0.02, 0.002], [0.02, 0.01], [0.016, 0.012], [0.011, 0.02], [0, 0.02]]
  const platter = [-0.035, 0]
  const pivot = [0.144, -0.096]

  const arm = tonearm()
  arm.position.set(pivot[0], 0.088, pivot[1])
  arm.rotation.y = -0.44

  return new THREE.Group().add(
    ...[[-0.165, 0.125], [0.165, 0.125], [-0.02, -0.12]].map(([x, z]) => place(lathe(foot, look.deckBlack, 32), [x, 0, z])),
    soft([0.42, 0.02, 0.33], [0, 0.02, 0], look.deckBlack, 0.0015),
    block([0.004, 0.008, 0.014], [-0.212, 0.026, 0.11], look.deckBlack),
    ...[-1, 1].map(side => block([0.03, 0.014, 0.008], [side * 0.175, 0.026, -0.169], look.deckBlack)),
    disc(0.022, 0.014, [-0.173, 0.04, -0.119], look.deckBlack, 32),
    disc(0.018, 0.006, [platter[0], 0.04, platter[1]], look.blackened, 32),
    disc(0.15, 0.016, [platter[0], 0.046, platter[1]], look.deckBlack, 96),
    disc(0.149, 0.003, [platter[0], 0.062, platter[1]], look.felt, 96),
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.1505, 0.1505, 0.0018, 96), [look.vinyl, look.record, look.vinyl]), [platter[0], 0.0659, platter[1]]),
    rod(0.014, 0.0036, [platter[0], 0.062, platter[1]], look.aluminium),
    disc(0.026, 0.004, [pivot[0], 0.04, pivot[1]], look.blackened, 32),
    rod(0.04, 0.009, [pivot[0], 0.044, pivot[1]], look.blackened),
    arm,
    rod(0.034, 0.003, [0.165, 0.04, 0.12], look.blackened),
    tube([[0.159, 0.084, 0.12], [0.159, 0.074, 0.12], [0.171, 0.074, 0.12], [0.171, 0.084, 0.12]], 0.0012, look.blackened, 0.003),
    lid(),
  )
}

function sadeSleeve() {
  const leaning = new THREE.Group()
  leaning.add(place(new THREE.Mesh(new THREE.BoxGeometry(0.314, 0.314, 0.0035), [look.sleeveCard, look.sleeveCard, look.sleeveCard, look.sleeveCard, look.sadeSleeve, look.sleeveCard]), [0, 0.157, 0.00175]))
  leaning.rotation.x = -0.2
  return leaning
}

function recordCollection(compartments, { width, lift, back }) {
  const next = random(31)
  const sleeve = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 0.314, 0.314).translate(0, 0.157, 0), new THREE.MeshStandardMaterial({ roughness: 0.75 }), 260)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  let count = 0

  for (const { from, to, fill } of compartments) {
    const stop = from + (to - from) * fill
    const spines = []
    let stack = 0

    while (stack < stop - from) {
      const thick = next() < 0.14 ? 0.006 + next() * 0.003 : 0.0028 + next() * 0.0018
      spines.push(thick)
      stack += thick + 0.0004
    }

    const room = to - from - stack
    const lean = Math.min(0.32, Math.asin(Math.min(1, room / 0.316)))
    let cursor = from

    for (const thick of spines) {
      const tall = 0.311 + next() * 0.006
      const deep = 0.311 + next() * 0.006
      const proud = next() < 0.1 ? 0.015 + next() * 0.04 : next() * 0.006
      const tilt = lean + (next() - 0.5) * 0.02

      pose.position.set(cursor + (thick / 2) * Math.cos(tilt), lift + 0.022 - (thick / 2) * Math.sin(tilt), back + 0.01 + deep / 2 + proud)
      pose.rotation.set(0, (next() - 0.5) * 0.03, -tilt)
      pose.scale.set(thick / 0.004, tall / 0.314, deep / 0.314)
      pose.updateMatrix()
      sleeve.setMatrixAt(count, pose.matrix)
      sleeve.setColorAt(count, color.set(look.sleeves[Math.floor(next() * look.sleeves.length)]).offsetHSL((next() - 0.5) * 0.04, (next() - 0.5) * 0.1, (next() - 0.5) * 0.12))
      count++
      cursor += (thick + 0.0004) / Math.cos(tilt)
    }
  }

  sleeve.count = count
  return sleeve
}

export function recordCabinet(x, z, turn) {
  const width = 1.47
  const height = 0.6
  const depth = 0.39
  const cube = width / 4
  const lift = 0.1
  const top = lift + height
  const inside = index => ({ from: -width / 2 + index * cube + 0.011, to: -width / 2 + (index + 1) * cube - 0.011 })

  return named('Record cabinet 147×39', [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sideX, sideZ]) => rod(lift, 0.018, [sideX * (width / 2 - 0.05), 0, sideZ * (depth / 2 - 0.05)], look.ashSolid)),
    block([width, 0.022, depth], [0, lift, 0], look.oak),
    block([width, 0.022, depth], [0, top - 0.022, 0], look.oak),
    block([width, height, 0.01], [0, lift, -depth / 2 + 0.005], look.oak),
    ...[0, 1, 2, 3, 4].map(index => block([0.022, height, depth], [-width / 2 + index * cube, lift, 0], look.oak)),
    recordCollection([
      { ...inside(0), fill: 0.97 },
      { ...inside(1), fill: 0.62 },
      { ...inside(3), fill: 0.8 },
    ], { width, lift, back: -depth / 2 }),
    place(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.3), look.blackened), [-width / 2 + 2.5 * cube, lift + 0.067, 0]),
    place(turntable(), [-0.46, top, 0.025]),
    place(sadeSleeve(), [0.05, top, -0.156]),
  ], [x, z], turn)
}
