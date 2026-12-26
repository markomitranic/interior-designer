import * as THREE from 'three'
import * as look from './materials.ts'
import { block, lathe, named, rod, tube } from './shapes.ts'

const BUILD_UP = 0.3
const FASCIA = 0.32
const UPSTAND = 0.03
const OVERHANG = { north: 0.55, south: 0.95, east: 0.75, west: 0.55 }
const CHIMNEY = { x: 2.585, z: 1.835, size: 0.49, rise: 0.85 }

interface Size {
  width: number
  depth: number
  height: number
  thickness: number
}

function edges({ width, depth, thickness }: Size) {
  return {
    west: -(width / 2 + thickness + OVERHANG.west),
    east: width / 2 + thickness + OVERHANG.east,
    north: -(depth / 2 + thickness + OVERHANG.north),
    south: depth / 2 + thickness + OVERHANG.south,
  }
}

function ceiling({ width, depth, height }: Size) {
  const boards = named(`Ceiling – painted, ${width * 100}×${depth * 100}`, [block([width, 0.02, depth], [0, height, 0], look.paint)])
  boards.userData.paintable = true
  return boards
}

export function roof(size: Size, drainAt: number) {
  const { height } = size
  const { west, east, north, south } = edges(size)
  const across = east - west
  const along = south - north
  const middle = [(east + west) / 2, (south + north) / 2]
  const top = height + BUILD_UP

  const fascia = [
    block([across, FASCIA, 0.03], [middle[0], top + UPSTAND - FASCIA, north + 0.015], look.stainedTimber),
    block([across, FASCIA, 0.03], [middle[0], top + UPSTAND - FASCIA, south - 0.015], look.stainedTimber),
    block([0.03, FASCIA, along - 0.06], [west + 0.015, top + UPSTAND - FASCIA, middle[1]], look.stainedTimber),
    block([0.03, FASCIA, along - 0.06], [east - 0.015, top + UPSTAND - FASCIA, middle[1]], look.stainedTimber),
  ]

  const capping = [
    block([across + 0.03, 0.012, 0.07], [middle[0], top + UPSTAND, north + 0.02], look.zinc),
    block([across + 0.03, 0.012, 0.07], [middle[0], top + UPSTAND, south - 0.02], look.zinc),
    block([0.07, 0.012, along - 0.04], [west + 0.02, top + UPSTAND, middle[1]], look.zinc),
    block([0.07, 0.012, along - 0.04], [east - 0.02, top + UPSTAND, middle[1]], look.zinc),
  ]

  const group = named('Roof – flat, felt with timber fascia', [
    block([across - 0.06, BUILD_UP - 0.02, along - 0.06], [middle[0], height + 0.02, middle[1]], look.fascia),
    block([across - 0.06, 0.01, along - 0.06], [middle[0], top, middle[1]], look.roofFelt),
    block([across - 0.06, 0.016, along - 0.06], [middle[0], height + 0.004, middle[1]], look.soffit),
    ...fascia,
    ...capping,
    gutter(size, drainAt),
    ...chimney(top),
    ceiling(size),
  ])

  group.userData.type = 'roof'
  return group
}

function chimney(roofTop: number) {
  const { x, z, size, rise } = CHIMNEY
  const crown = roofTop + rise

  const cowl = lathe([[0, 0.12], [0.15, 0.05], [0.16, 0.042], [0.15, 0.036], [0, 0.1]], look.steel, 40)
  cowl.position.set(x, crown + 0.2, z)

  return [
    block([size, rise, size], [x, roofTop, z], look.brick),
    block([size + 0.08, 0.09, size + 0.08], [x, roofTop, z], look.zinc),
    block([size + 0.08, 0.07, size + 0.08], [x, crown, z], look.plinth),
    rod(0.2, 0.1, [x, crown + 0.07, z], look.steel),
    cowl,
    ...[0, 1, 2].map(index => {
      const angle = index * Math.PI * 2 / 3
      return rod(0.06, 0.006, [x + Math.cos(angle) * 0.085, crown + 0.2, z + Math.sin(angle) * 0.085], look.steel)
    }),
  ]
}

function drain(size: Size) {
  const { south } = edges(size)
  const wall = size.depth / 2 + size.thickness + 0.06
  const gutter = size.height + BUILD_UP - 0.1
  return { wall, outlet: south + 0.06, gutter, neck: size.height - 0.12 }
}

function gutter(size: Size, x: number) {
  const { west, east } = edges(size)
  const { wall, outlet, gutter, neck } = drain(size)

  const trough = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, east - west - 0.04, 24, 1, true, 0, Math.PI).rotateZ(-Math.PI / 2), look.zinc)
  trough.position.set((east + west) / 2, gutter, outlet)

  return new THREE.Group().add(
    trough,
    tube([[x, gutter, outlet], [x, size.height - 0.04, outlet], [x, neck, wall], [x, neck - 0.1, wall]], 0.04, look.zinc, 0.04),
  )
}

export function downpipe(x: number, size: Size, ground: number) {
  const { wall, neck } = drain(size)

  const group = named('Downpipe – zinc', [
    rod(neck - 0.1 - ground, 0.04, [x, ground, wall], look.zinc),
    ...[0.5, 1.2, 1.8].map(y => block([0.1, 0.025, 0.06], [x, y, wall - 0.05], look.zinc)),
  ])

  group.userData.type = 'wall'
  return group
}
