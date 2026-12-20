import * as THREE from 'three'
import * as look from './materials.js'
import { block, named, padded, place, random, swept } from './shapes.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DEPTH, WIDTH } from './room.js'

const GROUND = -0.16
const WALL = 0.16
const LAWN = { west: -4.6, east: 6.2, north: -4.2, south: 4.6 }

function scatter(geometry, tones, count, where, seed) {
  const next = random(seed)
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), count)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  let placed = 0

  while (placed < count) {
    const spot = where(next)
    if (!spot) continue

    pose.position.copy(spot.position)
    pose.rotation.copy(spot.turn ?? new THREE.Euler((next() - 0.5) * 0.5, next() * Math.PI * 2, (next() - 0.5) * 0.5))
    pose.scale.setScalar(spot.scale ?? 1)
    pose.updateMatrix()
    mesh.setMatrixAt(placed, pose.matrix)
    mesh.setColorAt(placed, color.set(tones[Math.floor(next() * tones.length)]).offsetHSL(0, 0, (next() - 0.5) * 0.08))
    placed++
  }

  return mesh
}

const tumble = next => new THREE.Euler(next() * Math.PI * 2, next() * Math.PI * 2, next() * Math.PI * 2)

function insideBall(next, centre, [width, height, depth]) {
  const direction = new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize()
  const depthInside = Math.cbrt(next())
  return direction.multiply(new THREE.Vector3(width, height, depth)).multiplyScalar(depthInside).add(centre)
}

const SWARD = 0.045
const LAYERS = 16

function tone(x, z, height) {
  const stripe = 1 + 0.09 * Math.tanh(4 * Math.sin(x * Math.PI / 0.9))
  const patch = 1 + 0.1 * Math.sin(x * 0.9 + Math.sin(z * 0.6) * 2) * Math.sin(z * 1.1 + Math.sin(x * 0.5) * 2)
  const clump = 1 + 0.06 * Math.sin(x * 4.3 + z * 2.9 + Math.sin(z * 3.7) * 1.5) * Math.sin(z * 5.1 - x * 1.7)
  const light = (0.48 + 0.46 * height) * stripe * patch * clump
  return [light * (1.04 + 0.1 * height * height), light, light * (0.92 - 0.12 * height)]
}

const underDeck = (x, z) => x > WIDTH / 2 + 0.2 && x < 5.2 && z > -2.5 && z < 0.3

function sward(width, depth, [centreX, centreZ]) {
  const sheets = Array.from({ length: LAYERS }, (_, layer) => {
    const height = (layer + 0.5) / LAYERS
    const sheet = new THREE.PlaneGeometry(width, depth, Math.round(width / 0.15), Math.round(depth / 0.15))
    sheet.rotateX(-Math.PI / 2).translate(centreX, GROUND + height * SWARD, centreZ)

    const lean = height * height * 0.006
    const uv = sheet.attributes.uv
    const position = sheet.attributes.position
    const colors = []

    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index)
      const z = position.getZ(index)
      uv.setXY(index, uv.getX(index) + lean / width, uv.getY(index) + lean / depth)
      colors.push(...tone(x, z, height), underDeck(x, z) ? 0 : 0.5 / height)
    }

    sheet.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
    return sheet
  })

  const mesh = new THREE.Mesh(mergeGeometries(sheets), look.lawn)
  mesh.renderOrder = 1
  return mesh
}

function lawn() {
  const width = LAWN.east - LAWN.west
  const depth = LAWN.south - LAWN.north
  const centre = [(LAWN.east + LAWN.west) / 2, (LAWN.south + LAWN.north) / 2]

  return named(`Lawn ${Math.round(width * 100)}×${Math.round(depth * 100)}`, [
    block([width, 0.4, depth], [centre[0], GROUND - 0.4, centre[1]], look.sod),
    sward(width + 0.03, depth + 0.03, centre),
  ])
}

function plinth() {
  const length = WIDTH + WALL * 2 + 0.06
  const band = WALL + 0.03
  const height = -GROUND + 0.02

  return named('Plinth', [
    block([length, height, band], [0, GROUND - 0.02, -DEPTH / 2 - band / 2], look.plinth),
    block([length, height, band], [0, GROUND - 0.02, DEPTH / 2 + band / 2], look.plinth),
    block([band, height, DEPTH], [-WIDTH / 2 - band / 2, GROUND - 0.02, 0], look.plinth),
    block([band, height, DEPTH], [WIDTH / 2 + band / 2, GROUND - 0.02, 0], look.plinth),
  ])
}

function deck() {
  const from = WIDTH / 2 + WALL + 0.03
  const to = 5.4
  const north = -2.7
  const south = 0.5
  const boards = []

  for (let x = from; x < to - 0.01; x += 0.148) {
    boards.push(block([0.14, 0.028, south - north], [x + 0.07, -0.048, (north + south) / 2], look.larch))
  }

  const skirt = -GROUND - 0.05

  return named(`Deck – larch ${Math.round((to - from) * 100)}×${Math.round((south - north) * 100)}`, [
    ...boards,
    block([to - from, skirt, 0.03], [(from + to) / 2, GROUND, south - 0.015], look.larch),
    block([to - from, skirt, 0.03], [(from + to) / 2, GROUND, north + 0.015], look.larch),
    block([0.03, skirt, south - north], [to - 0.015, GROUND, (north + south) / 2], look.larch),
    block([0.36, 0.07, 1.2], [to + 0.18, GROUND, -0.6], look.larch),
  ])
}

function hedge(name, [fromX, fromZ], [toX, toZ], seed) {
  const length = Math.hypot(toX - fromX, toZ - fromZ)
  const size = [length, 1.0, 0.62]
  const leaf = new THREE.PlaneGeometry(0.06, 0.04)

  const onSurface = next => {
    const side = next()
    const along = (next() - 0.5) * size[0]
    const up = side < 0.4 ? size[1] : next() * size[1]
    const across = side < 0.4 ? (next() - 0.5) * size[2] : Math.sign(next() - 0.5) * size[2] / 2
    return { position: new THREE.Vector3(along, up + (next() - 0.5) * 0.06, across + (next() - 0.5) * 0.06), turn: tumble(next) }
  }

  const group = named(name, [
    place(padded(size, look.hedge, { radius: 0.18, puff: 0.04 }), [0, size[1] / 2, 0]),
    scatter(leaf, look.hedgeTones, Math.round(length * 900), onSurface, seed),
  ], [(fromX + toX) / 2, (fromZ + toZ) / 2], -Math.atan2(toZ - fromZ, toX - fromX))

  group.position.y = GROUND
  return group
}

function birch(name, [x, z], height, spread, seed) {
  const next = random(seed)
  const top = new THREE.Vector3(0, GROUND + height, 0)

  const limbs = Array.from({ length: 7 }, (_, index) => {
    const angle = index * 2.3 + next() * 0.5
    const start = GROUND + height * (0.45 + index * 0.06)
    const reach = spread * (0.35 + next() * 0.25)
    const tip = new THREE.Vector3(Math.cos(angle) * reach, start + 0.5 + next() * 0.5, Math.sin(angle) * reach)
    return { tip, points: [[0, start, 0], [tip.x * 0.4, start + 0.25, tip.z * 0.4], [tip.x, tip.y, tip.z]] }
  })

  const clusters = [top, ...limbs.map(limb => limb.tip)]
  const leaf = new THREE.CircleGeometry(0.032, 5).scale(0.65, 1, 1)
  const inCrown = next => ({ position: insideBall(next, clusters[Math.floor(next() * clusters.length)], [spread * 0.4, 0.6, spread * 0.4]), turn: tumble(next) })

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, height * 0.025, height, 20), look.bark)
  trunk.position.y = GROUND + height / 2

  return named(name, [
    trunk,
    ...limbs.map(limb => swept(limb.points, 0.022, look.bark, 24)),
    scatter(leaf, look.birchTones, Math.round(spread * spread * 8000), inCrown, seed + 1),
  ], [x, z])
}

function lavenderBed() {
  const next = random(41)
  const from = -2.7
  const to = 0.9
  const depth = 0.55
  const z = DEPTH / 2 + WALL + 0.03 + depth / 2
  const soilTop = GROUND + 0.1

  const plants = []
  for (let x = from + 0.22; x < to - 0.15; x += 0.36) plants.push(new THREE.Vector3(x + (next() - 0.5) * 0.06, soilTop, z + (next() - 0.5) * 0.08))

  const stem = new THREE.CylinderGeometry(0.003, 0.004, 0.36, 4)
  stem.translate(0, 0.18, 0)
  const head = new THREE.CapsuleGeometry(0.011, 0.07, 2, 6)
  const tips = []

  const stems = scatter(stem, look.lavenderLeafTones, plants.length * 46, next => {
    const base = plants[Math.floor(next() * plants.length)]
    const turn = new THREE.Euler(0, next() * Math.PI * 2, next() * 0.75, 'YXZ')
    const scale = 0.7 + next() * 0.4
    const position = base.clone().add(new THREE.Vector3((next() - 0.5) * 0.06, 0, (next() - 0.5) * 0.06))
    tips.push({ position: new THREE.Vector3(0, 0.36 * scale + 0.03, 0).applyEuler(turn).add(position), turn, scale })
    return { position, turn, scale }
  }, 43)

  let flower = 0
  const flowers = scatter(head, look.lavenderTones, tips.length, () => tips[flower++], 47)

  return named('Lavender bed 360×55', [
    block([to - from, 0.1, depth], [(from + to) / 2, GROUND, z], look.soil),
    block([to - from + 0.06, 0.13, 0.03], [(from + to) / 2, GROUND - 0.02, z + depth / 2 + 0.015], look.blackened),
    stems,
    flowers,
  ])
}

function steppingStones() {
  const next = random(53)
  const stone = new THREE.CylinderGeometry(0.24, 0.25, 0.04, 9)
  const path = [[5.75, 0.95], [5.55, 1.55], [5.1, 2.05], [4.5, 2.4], [3.85, 2.75], [3.2, 3.05]]

  return named('Stepping stones', path.map(([x, z]) => {
    const mesh = new THREE.Mesh(stone, look.flagstone)
    mesh.position.set(x, GROUND + 0.03, z)
    mesh.rotation.y = next() * Math.PI
    mesh.scale.set(0.9 + next() * 0.3, 1, 0.75 + next() * 0.2)
    return mesh
  }))
}

export function yard() {
  return [
    lawn(),
    plinth(),
    deck(),
    hedge('Hedge N', [LAWN.west + 0.8, LAWN.north + 0.45], [LAWN.east - 0.4, LAWN.north + 0.45], 61),
    hedge('Hedge W', [LAWN.west + 0.45, LAWN.north + 0.8], [LAWN.west + 0.45, LAWN.south - 0.4], 71),
    birch('Birch', [5.0, -3.0], 4.2, 1.1, 81),
    birch('Birch, young', [-4.0, -3.6], 3.2, 0.85, 91),
    lavenderBed(),
    steppingStones(),
  ]
}
