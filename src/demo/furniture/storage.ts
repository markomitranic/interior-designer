import * as THREE from 'three'
import * as look from '../materials.ts'
import { about, block, lathe, named, place, random, rod, soft, tube, type Pair } from '../shapes.ts'
import { library } from './books.ts'

const KNOB: Pair[] = [[0, 0], [0.009, 0], [0.009, 0.004], [0.005, 0.008], [0.005, 0.016], [0.011, 0.021], [0.012, 0.026], [0.009, 0.03], [0, 0.031]]

export function bookcase() {
  const width = 2.46
  const height = 2.4
  const depth = 0.34
  const board = 0.024
  const bay = (width - board) / 3
  const plinth = 0.08
  const cupboard = 0.72
  const levels = [cupboard + board, 1.17, 1.57, 1.97]
  const front = depth / 2
  const gap = 0.003
  const panel = (size: THREE.Vector3Tuple, at: THREE.Vector3Tuple) => soft(size, at, look.oak, 0.0025)

  const uprights = [0, 1, 2, 3].map(index => panel([board, height - plinth, depth], [-width / 2 + board / 2 + index * bay, plinth, 0]))
  const shelves = [plinth, cupboard, ...levels.slice(1).map(y => y - board), height - board].map(y => panel([width - board * 2 + 0.002, board, depth - 0.014], [0, y, 0.007]))

  const doors = [0, 1, 2].flatMap(index => {
    const left = -width / 2 + board + index * bay
    const leaf = (bay - board) / 2 - gap * 1.5
    return [0, 1].map(side => panel([leaf, cupboard - plinth - board - gap * 2, 0.019], [left + gap + leaf / 2 + side * (leaf + gap), plinth + board + gap, front + 0.0095]))
  })

  const knobs = [0, 1, 2].flatMap(index => {
    const middle = -width / 2 + board + index * bay + (bay - board) / 2
    return [-1, 1].map(side => place(lathe(KNOB, look.brass, 32), [middle + side * 0.035, 0.55, front + 0.019], [Math.PI / 2, 0, 0]))
  })

  const spaces = levels.flatMap(bottom => [0, 1, 2].map(index => ({
    from: -width / 2 + board + index * bay,
    to: -width / 2 + (index + 1) * bay,
    bottom,
    clearance: (levels.find(level => level > bottom) ?? height) - board - bottom,
  })))

  return about(named('Bookcase wall 246×240', [
    block([width - 0.06, plinth, depth - 0.06], [0, 0, -0.03], look.blackened),
    panel([width, height - plinth, 0.012], [0, plinth, -depth / 2 + 0.006]),
    ...uprights,
    ...shelves,
    ...doors,
    ...knobs,
    ...library(spaces, { front, seed: 11 }),
  ]), { heldBy: 'floor', kind: 'Shelves and cabinets' })
}

function disc(radius: number, height: number, [x, bottom, z]: THREE.Vector3Tuple, material: THREE.Material, segments = 64) {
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

export function turntable() {
  const foot: Pair[] = [[0, 0], [0.019, 0], [0.02, 0.002], [0.02, 0.01], [0.016, 0.012], [0.011, 0.02], [0, 0.02]]
  const platter = [-0.035, 0]
  const pivot = [0.144, -0.096]

  const arm = tonearm()
  arm.position.set(pivot[0], 0.088, pivot[1])
  arm.rotation.y = -0.44

  return about(named('Turntable with record', [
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
  ]), { heldBy: 'surface', kind: 'Electronics' })
}

function sadeSleeve() {
  const leaning = new THREE.Group()
  leaning.add(place(new THREE.Mesh(new THREE.BoxGeometry(0.314, 0.314, 0.0035), [look.sleeveCard, look.sleeveCard, look.sleeveCard, look.sleeveCard, look.sadeSleeve, look.sleeveCard]), [0, 0.157, 0.00175]))
  leaning.rotation.x = -0.2
  return leaning
}

interface Compartment {
  from: number
  to: number
  fill: number
}

function recordCollection(compartments: Compartment[], { lift, back }: { lift: number; back: number }) {
  const next = random(31)
  const sleeve = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 0.314, 0.314).translate(0, 0.157, 0), new THREE.MeshStandardMaterial({ roughness: 0.75 }), 260)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  let count = 0

  for (const { from, to, fill } of compartments) {
    const stop = from + (to - from) * fill
    const spines: number[] = []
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

export function recordCabinet() {
  const width = 1.47
  const height = 0.6
  const depth = 0.39
  const cube = width / 4
  const lift = 0.1
  const top = lift + height
  const inside = (index: number) => ({ from: -width / 2 + index * cube + 0.011, to: -width / 2 + (index + 1) * cube - 0.011 })

  return about(named('Record cabinet 147×39', [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sideX, sideZ]) => rod(lift, 0.018, [sideX * (width / 2 - 0.05), 0, sideZ * (depth / 2 - 0.05)], look.ashSolid)),
    block([width, 0.022, depth], [0, lift, 0], look.oak),
    block([width, 0.022, depth], [0, top - 0.022, 0], look.oak),
    block([width, height, 0.01], [0, lift, -depth / 2 + 0.005], look.oak),
    ...[0, 1, 2, 3, 4].map(index => block([0.022, height, depth], [-width / 2 + index * cube, lift, 0], look.oak)),
    recordCollection([
      { ...inside(0), fill: 0.97 },
      { ...inside(1), fill: 0.62 },
      { ...inside(3), fill: 0.8 },
    ], { lift, back: -depth / 2 }),
    place(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.3), look.blackened), [-width / 2 + 2.5 * cube, lift + 0.067, 0]),
    place(sadeSleeve(), [0.05, top, -0.156]),
  ]), { heldBy: 'floor', kind: 'Shelves and cabinets' })
}
