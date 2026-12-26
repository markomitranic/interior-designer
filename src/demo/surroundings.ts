import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { haze, HORIZON, sky } from './atmosphere.ts'
import { NEIGHBOURS, neighbours } from './neighbours.ts'
import { random, type Next } from './shapes.ts'
import { STREET } from './street.ts'
import { grass, softSpot } from './textures.ts'
import { trees } from './trees.ts'
import { planting, ridges } from './woods.ts'

const GARDENS = { west: -62, east: 66, north: -26, south: 58 }
const FIELD = { across: 96, along: 72, turn: 0.17 }
const CROPS = ['#717f49', '#8b8555', '#66763f', '#9a8f5f', '#77824c', '#6d7b45', '#8f8756']
const LAWN = '#5f7a38'
const GRASS_TILE = 6
const GRASS_TONE = new THREE.Color('#5f823b')

type Plants = ReturnType<typeof planting>
type Point = [number, number]

const inGardens = (x: number, z: number, edge = 0) => x > GARDENS.west - edge && x < GARDENS.east + edge && z > GARDENS.north - edge && z < GARDENS.south + edge

const toField = (x: number, z: number): Point => [x * Math.cos(FIELD.turn) + z * Math.sin(FIELD.turn), z * Math.cos(FIELD.turn) - x * Math.sin(FIELD.turn)]
const fromField = (u: number, v: number): Point => [u * Math.cos(FIELD.turn) - v * Math.sin(FIELD.turn), v * Math.cos(FIELD.turn) + u * Math.sin(FIELD.turn)]

function cropAt(x: number, z: number) {
  if (inGardens(x, z)) return LAWN
  const [u, v] = toField(x, z)
  return CROPS[Math.abs(Math.floor(u / FIELD.across + 0.5) * 3 + Math.floor(v / FIELD.along + 0.5) * 5) % CROPS.length]
}

function fields(ground: number) {
  const land = new THREE.RingGeometry(0.1, HORIZON, 180, 110).rotateX(-Math.PI / 2)
  const { position, uv } = land.attributes
  const colors = new Float32Array(position.count * 3)
  const tint = new THREE.Color()

  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const z = position.getZ(index)
    const patches = 1 + 0.1 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * Math.sin(z * 0.13 + Math.sin(x * 0.05) * 2)
    tint.set(cropAt(x, z)).multiplyScalar(patches)
    colors.set([tint.r / GRASS_TONE.r, tint.g / GRASS_TONE.g, tint.b / GRASS_TONE.b], index * 3)
    uv.setXY(index, x / GRASS_TILE, z / GRASS_TILE)
  }

  land.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ map: grass(131, [1, 1]), vertexColors: true, roughness: 1 }))
  mesh.name = 'Fields'
  mesh.position.y = ground - 0.13
  return mesh
}

function clearOf(x: number, z: number, room = 0) {
  if (Math.abs(x) < 17 && Math.abs(z) < 16) return false
  if (Math.abs(x) < 122 && z > STREET.boundary - 2 - room && z < STREET.far + 2 + room) return false
  return NEIGHBOURS.every(({ at: [houseX, houseZ], depth }) => Math.hypot(x - houseX, z - houseZ) > depth * 0.62 + room)
}

function hedgerows(next: Next, plants: Plants) {
  const spot = ([x, z]: Point) => {
    const [atX, atZ] = [x + (next() - 0.5) * 1.6, z + (next() - 0.5) * 1.6]
    if (Math.hypot(atX, atZ) > 175 || inGardens(atX, atZ, 4) || !clearOf(atX, atZ, 1)) return
    if (next() < 0.09) plants.broadleaf([atX, atZ], 8 + next() * 7)
    else if (next() < 0.88) plants.thicket([atX, atZ], 2.8 + next() * 1.6, 1.6 + next() * 1.8)
  }

  for (let line = -2; line < 2; line++) for (let v = -180; v < 180; v += 2.6) spot(fromField((line + 0.5) * FIELD.across, v))
  for (let line = -3; line < 3; line++) for (let u = -180; u < 180; u += 2.6) spot(fromField(u, (line + 0.5) * FIELD.along))
}

const GROVES: { at: Point; trees: number; reach: number }[] = [
  { at: [28, -62], trees: 14, reach: 15 },
  { at: [-26, -74], trees: 12, reach: 13 },
  { at: [-104, -34], trees: 16, reach: 19 },
  { at: [112, -28], trees: 16, reach: 18 },
  { at: [6, -128], trees: 20, reach: 24 },
  { at: [134, 17], trees: 16, reach: 13 },
  { at: [-134, 17], trees: 16, reach: 13 },
  { at: [-34, 88], trees: 14, reach: 17 },
  { at: [36, 96], trees: 16, reach: 20 },
  { at: [96, 76], trees: 16, reach: 20 },
  { at: [-100, 72], trees: 16, reach: 20 },
]

function groves(next: Next, plants: Plants) {
  for (const { at: [x, z], trees, reach } of GROVES) {
    const conifers = next() < 0.4 ? 0.6 : 0.12

    for (let tree = 0; tree < trees; tree++) {
      const turn = tree * 2.4 + next() * 0.6
      const out = Math.sqrt((tree + 0.5) / trees) * reach
      const spot: Point = [x + Math.cos(turn) * out * 1.3, z + Math.sin(turn) * out]
      if (!clearOf(...spot)) continue
      if (next() < conifers) plants.spruce(spot, 11 + next() * 9)
      else plants.broadleaf(spot, 10 + next() * 7)
    }

    for (let bush = 0; bush < trees * 1.6; bush++) {
      const turn = next() * Math.PI * 2
      const spot: Point = [x + Math.cos(turn) * reach * 1.35, z + Math.sin(turn) * reach * 1.08]
      if (clearOf(...spot)) plants.thicket(spot, 3 + next() * 2.5, 1.8 + next() * 2)
    }
  }
}

const HEDGES: { from: Point; to: Point }[] = [
  { from: [-62, 10.6], to: [-49, 10.6] }, { from: [-45, 10.6], to: [-26, 10.6] }, { from: [-22, 10.6], to: [-10.6, 10.6] },
  { from: [13.6, 10.6], to: [21, 10.6] }, { from: [25, 10.6], to: [47, 10.6] }, { from: [51, 10.6], to: [66, 10.6] },
  { from: [-34, 10], to: [-34, -24] }, { from: [38.5, 10], to: [38.5, -24] },
  { from: [-62, -24.5], to: [-10.6, -24.5] }, { from: [13.6, -24.5], to: [66, -24.5] },
  { from: [-10.4, -9.4], to: [-10.4, -24] }, { from: [13.4, -9.4], to: [13.4, -24] },
  { from: [-33.5, 24], to: [-33.5, 56] }, { from: [-8.5, 24], to: [-8.5, 56] }, { from: [18, 24], to: [18, 56] }, { from: [42, 24], to: [42, 56] },
  { from: [-62, 56.5], to: [66, 56.5] },
]

function gardens(next: Next, plants: Plants) {
  for (const { from, to } of HEDGES) plants.clipped(from, to, 1.5 + next() * 0.4)

  for (const { at: [x, z], turn, width, depth } of NEIGHBOURS) {
    plants.shade(x, z, depth + 5, width + 5, turn + Math.PI / 2)

    for (let bush = 0; bush < 13; bush++) {
      const around = next() * Math.PI * 2
      const spot: Point = [x + Math.cos(around) * depth * (0.72 + next() * 0.3), z + Math.sin(around) * depth * (0.72 + next() * 0.3)]
      if (clearOf(...spot)) plants.thicket(spot, 1.4 + next() * 1.6, 0.9 + next() * 1.3)
    }

    for (let tree = 0; tree < 3; tree++) {
      const around = tree * 2.1 + next() * 1.6
      const spot: Point = [x + Math.cos(around) * depth * 0.95, z + Math.sin(around) * depth * 0.95]
      if (clearOf(...spot, 0.5)) plants.broadleaf(spot, 5 + next() * 5)
    }
  }
}

function aside(meshes: THREE.Object3D[], number: number) {
  const group = new THREE.Group().add(...meshes)
  group.name = `Street tree ${number} – linden`
  group.userData.aside = true
  return group
}

function avenue(next: Next, plants: Plants) {
  const [ours, across] = STREET.trees
  const beside: THREE.Group[] = []

  const linden = (spot: Point) => {
    plants.linden(spot, 8.5 + next() * 2.2)
    if (Math.abs(spot[0]) <= 45) beside.push(aside(trees(plants.planted.splice(-1)), beside.length + 1))
  }

  for (let x = -108; x <= 108; x += 9) {
    if (x < -10 || x > 13) linden([x, ours])
    linden([x + 4.5, across])
  }

  return beside
}

function contactShade(shades: Plants['shades'], ground: number) {
  const spots = shades.map(({ x, z, width, depth, turn }) => new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).rotateY(turn).translate(x, ground + 0.05, z))
  const mesh = new THREE.Mesh(mergeGeometries(spots), new THREE.MeshBasicMaterial({
    color: '#000000', alphaMap: softSpot(), opacity: 0.78, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  }))
  mesh.name = 'Shade under trees and houses'
  mesh.renderOrder = -3.5
  return mesh
}

export function surroundings(ground: number) {
  const next = random(97)
  const plants = planting(next, ground)
  const streetTrees = avenue(next, plants)
  gardens(next, plants)
  groves(next, plants)
  hedgerows(next, plants)

  const planted = new THREE.Group().add(...plants.meshes())
  planted.name = 'Woods, hedgerows and gardens'

  const group = new THREE.Group()
  group.name = 'Surroundings'
  group.userData.type = 'backdrop'
  group.add(
    sky(),
    fields(ground),
    contactShade(plants.shades, ground),
    ...ridges(ground),
    ...neighbours(ground),
    planted,
    ...streetTrees,
    ...haze(ground),
  )
  return group
}
