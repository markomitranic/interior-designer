import * as THREE from 'three'
import * as look from './materials.ts'
import { about, block, named, padded, place, random, scatter, tumble, type Next, type Spot } from './shapes.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DEPTH, WIDTH } from './room.ts'
import { surroundings } from './surroundings.ts'
import { STREET, street } from './street.ts'
import { annabelle, appleTree, birch, boxBall, fountainGrass, rhododendron } from './plants.ts'
import { festoon, gronsprot, skagenFence, skagenGate, tarnoChair, tarnoTable } from './furniture/garden.ts'
import { leanToShed } from './furniture/shed.ts'
import { cityBike } from './furniture/bicycle.ts'

const GROUND = -0.16
const WALL = 0.16
const LAWN = { west: -10, east: 13, north: -9, south: STREET.boundary }
const DECK = { from: WIDTH / 2 + WALL + 0.03, to: 5.4, north: -2.7, south: 0.5, top: -0.02 }
const GATE = [1.2, 2.4]
const FENCE = LAWN.south - 0.12

const BEDS = {
  north: { west: -8.9, east: 12, north: -8.2, south: -6.85 },
  west: { west: -9.2, east: -7.9, north: -6.85, south: 3.6 },
  east: { west: 11.1, east: 12.2, north: -6.85, south: 8.2 },
  frontWest: { west: -9.2, east: 0.75, north: 9.75, south: FENCE - 0.05 },
  frontEast: { west: 2.85, east: 12.2, north: 9.75, south: FENCE - 0.05 },
}

function hedge(name: string, [fromX, fromZ]: [number, number], [toX, toZ]: [number, number], seed: number) {
  const length = Math.hypot(toX - fromX, toZ - fromZ)
  const size: THREE.Vector3Tuple = [length, 1.0, 0.62]
  const leaf = new THREE.PlaneGeometry(0.06, 0.04)

  const onSurface = (next: Next) => {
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

const SWARD = 0.045
const LAYERS = 16

function tone(x: number, z: number, height: number) {
  const stripe = 1 + 0.09 * Math.tanh(4 * Math.sin(x * Math.PI / 0.9))
  const patch = 1 + 0.1 * Math.sin(x * 0.9 + Math.sin(z * 0.6) * 2) * Math.sin(z * 1.1 + Math.sin(x * 0.5) * 2)
  const clump = 1 + 0.06 * Math.sin(x * 4.3 + z * 2.9 + Math.sin(z * 3.7) * 1.5) * Math.sin(z * 5.1 - x * 1.7)
  const light = (0.48 + 0.46 * height) * stripe * patch * clump
  return [light * (1.04 + 0.1 * height * height), light, light * (0.92 - 0.12 * height)]
}

const underDeck = (x: number, z: number) => x > DECK.from && x < DECK.to - 0.2 && z > DECK.north + 0.2 && z < DECK.south - 0.2
const inBed = (x: number, z: number) => Object.values(BEDS).some(bed => x > bed.west + 0.08 && x < bed.east - 0.08 && z > bed.north + 0.08 && z < bed.south - 0.08)

function sward(width: number, depth: number, [centreX, centreZ]: [number, number]) {
  const sheets = Array.from({ length: LAYERS }, (_, layer) => {
    const height = (layer + 0.5) / LAYERS
    const sheet = new THREE.PlaneGeometry(width, depth, Math.round(width / 0.25), Math.round(depth / 0.25))
    sheet.rotateX(-Math.PI / 2).translate(centreX, GROUND + height * SWARD, centreZ)

    const lean = height * height * 0.006
    const uv = sheet.attributes.uv
    const position = sheet.attributes.position
    const colors: number[] = []

    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index)
      const z = position.getZ(index)
      uv.setXY(index, uv.getX(index) + lean / width, uv.getY(index) + lean / depth)
      colors.push(...tone(x, z, height), underDeck(x, z) || inBed(x, z) ? 0 : 0.5 / height)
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
  const centre: [number, number] = [(LAWN.east + LAWN.west) / 2, (LAWN.south + LAWN.north) / 2]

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
  const { from, to, north, south, top } = DECK
  const middle = [(from + to) / 2, (north + south) / 2]
  const skirt = top - GROUND - 0.028

  return named(`Deck – larch ${Math.round((to - from) * 100)}×${Math.round((south - north) * 100)}`, [
    block([to - from, 0.028, south - north], [middle[0], top - 0.028, middle[1]], look.deckBoard),
    block([to - from, skirt, 0.028], [middle[0], GROUND, south - 0.014], look.deckBoard),
    block([to - from, skirt, 0.028], [middle[0], GROUND, north + 0.014], look.deckBoard),
    block([0.028, skirt, south - north], [to - 0.014, GROUND, middle[1]], look.deckBoard),
    block([0.36, 0.07, 1.2], [to + 0.18, GROUND, -0.6], look.deckBoard),
  ])
}

function sitting() {
  return [
    tarnoTable(),
    tarnoChair(),
    festoon('Festoon lights', [DECK.from - 0.02, 2.3, -2.55], [4.98, 2.6, -2.96], 0.35, 9),
    gronsprot('GRÖNSPRÖT wall up/downlight 28 cm – by the door', [DECK.from - 0.03, 1.9, -0.72], Math.PI / 2),
    about(named('Doormat – coir 60×40', [place(padded([0.4, 0.018, 0.6], look.coir, { radius: 0.005 }), [0, 0.009, 0])]), { heldBy: 'floor', kind: 'Rugs' }),
  ]
}

function lavenderBed() {
  const next = random(41)
  const from = -2.7
  const to = 0.9
  const depth = 0.55
  const z = DEPTH / 2 + WALL + 0.03 + depth / 2
  const soilTop = GROUND + 0.1

  const plants: THREE.Vector3[] = []
  for (let x = from + 0.22; x < to - 0.15; x += 0.36) plants.push(new THREE.Vector3(x + (next() - 0.5) * 0.06, soilTop, z + (next() - 0.5) * 0.08))

  const stem = new THREE.CylinderGeometry(0.003, 0.004, 0.36, 4)
  stem.translate(0, 0.18, 0)
  const head = new THREE.CapsuleGeometry(0.011, 0.07, 2, 6)
  const tips: Spot[] = []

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
  const path = new THREE.CatmullRomCurve3([[5.75, 0.95], [5.4, 1.8], [4.4, 2.6], [3.1, 4.2], [2.2, 6.6], [1.8, 9], [1.8, LAWN.south]].map(([x, z]) => new THREE.Vector3(x, GROUND + 0.03, z)))
  const count = Math.round(path.getLength() / 0.62)

  return named('Stepping stones', Array.from({ length: count }, (_, index) => {
    const mesh = new THREE.Mesh(stone, look.flagstone)
    mesh.position.copy(path.getPointAt(index / count))
    mesh.rotation.y = next() * Math.PI
    mesh.scale.set(0.9 + next() * 0.3, 1, 0.75 + next() * 0.2)
    return mesh
  }))
}

function beds() {
  return Object.entries(BEDS).map(([side, { west, east, north, south }]) =>
    named(`Planting bed – ${side}`, [block([east - west, 0.05, south - north], [(west + east) / 2, GROUND - 0.03, (north + south) / 2], look.mulch)]))
}

function plantings() {
  return [
    rhododendron('Rhododendron – north west corner', 201),
    annabelle('Hydrangea Annabelle – north', 203),
    annabelle('Hydrangea Annabelle – north, second', 205),
    fountainGrass('Fountain grass – north', 207),
    fountainGrass('Fountain grass – north, second', 209),
    boxBall('Box ball 60 – north', 0.6, 211),
    boxBall('Box ball 45 – north', 0.45, 213),
    rhododendron('Rhododendron – north', 215),
    annabelle('Hydrangea Annabelle – north east', 217),
    annabelle('Hydrangea Annabelle – north east, second', 219),
    fountainGrass('Fountain grass – north east', 221),
    fountainGrass('Fountain grass – north east, second', 223),
    rhododendron('Rhododendron – north east corner', 225),
    boxBall('Box ball 55 – north east', 0.55, 227),
    appleTree('Apple tree – Ingrid Marie', 229),

    rhododendron('Rhododendron – west', 231),
    annabelle('Hydrangea Annabelle – west', 233),
    annabelle('Hydrangea Annabelle – west, second', 235),
    fountainGrass('Fountain grass – west', 237),
    boxBall('Box ball 50 – west', 0.5, 239),

    rhododendron('Rhododendron – east', 241),
    annabelle('Hydrangea Annabelle – east', 243),
    fountainGrass('Fountain grass – east', 245),
    annabelle('Hydrangea Annabelle – east, south', 247),

    rhododendron('Rhododendron – front garden west', 251),
    annabelle('Hydrangea Annabelle – front garden', 253),
    fountainGrass('Fountain grass – front garden', 255),
    annabelle('Hydrangea Annabelle – front garden, second', 257),
    fountainGrass('Fountain grass – front garden, second', 259),
    boxBall('Box ball 50 – west of the gate', 0.5, 261),
    boxBall('Box ball 50 – east of the gate', 0.5, 263),
    annabelle('Hydrangea Annabelle – front garden east', 265),
    fountainGrass('Fountain grass – front garden east', 267),
    rhododendron('Rhododendron – front garden east', 269),
    annabelle('Hydrangea Annabelle – front garden, south east', 271),
  ]
}

function shed() {
  const group = leanToShed('Lean-to shed 240×120 – black board-on-batten', [-1.55, -DEPTH / 2 - WALL - 0.81], { width: 2.4, depth: 1.2, high: 2.66, low: 2.22 }, Math.PI)
  group.position.y = GROUND
  return group
}

function beyondThePlot() {
  const group = named('Beyond the plot', [
    street(GROUND),
    hedge('Beech hedge across the street – west', [-34, STREET.far + 0.45], [3.6, STREET.far + 0.45], 97),
    hedge('Beech hedge across the street – east', [7.4, STREET.far + 0.45], [34, STREET.far + 0.45], 99),
    surroundings(GROUND),
  ])
  group.userData.type = 'backdrop'
  return group
}

export function yard() {
  const inset = 0.45

  return [
    lawn(),
    plinth(),
    deck(),
    ...sitting(),
    hedge('Hedge N', [LAWN.west + 0.8, LAWN.north + inset], [LAWN.east - 0.8, LAWN.north + inset], 61),
    hedge('Hedge W', [LAWN.west + inset, LAWN.north + 0.8], [LAWN.west + inset, LAWN.south - 0.8], 71),
    hedge('Hedge E', [LAWN.east - inset, LAWN.north + 0.8], [LAWN.east - inset, LAWN.south - 0.8], 73),
    skagenFence('PLUS Skagen Lux picket fence 150×80 – west of the gate', LAWN.west + 0.1, GATE[0], FENCE, GROUND),
    skagenGate('PLUS Skagen Lux single gate 100×80', GATE[0], GATE[1], FENCE, GROUND),
    skagenFence('PLUS Skagen Lux picket fence 150×80 – east of the gate', GATE[1], LAWN.east - 0.1, FENCE, GROUND),
    birch('Birch', 4.2, 1),
    birch('Birch, young', 3.2, 2),
    birch('Birch, old', 7.5, 0),
    birch('Birch by the west hedge', 5.6, 1),
    ...beds(),
    ...plantings(),
    shed(),
    cityBike('City bike 28″ – step-through, with basket'),
    lavenderBed(),
    steppingStones(),
    beyondThePlot(),
  ]
}
