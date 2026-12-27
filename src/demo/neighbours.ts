import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { When } from 'interior-designer'
import { random, type Next } from './shapes.ts'
import { lamplit, roofTiles } from './textures.ts'
import { tinted } from './woods.ts'

interface Neighbour {
  at: [number, number]
  turn: number
  width: number
  depth: number
  eaves: number
  wall: string
  roof: string
  pitch?: number
}

const TRIM = '#e9e6de'
const PANE = '#3a4246'
const LAMPLIGHT = ['#ffc67d', '#f2a65a', '#ffd9a0']
const AT_HOME = 0.55

export const NEIGHBOURS: Neighbour[] = [
  { at: [-22, -4], turn: 1.57, width: 8, depth: 13, eaves: 2.9, wall: '#e4dfd3', roof: '#55504c' },
  { at: [26, -3], turn: 1.5, width: 8, depth: 13.5, eaves: 2.8, wall: '#98705f', roof: '#96604f' },
  { at: [-47, -5], turn: 0.05, width: 8.5, depth: 13, eaves: 3, wall: '#d2bf93', roof: '#96604f' },
  { at: [51, -5], turn: 1.6, width: 8, depth: 14, eaves: 2.9, wall: '#e8e4da', roof: '#504e50' },
  { at: [-21, 37], turn: 1.55, width: 8, depth: 13, eaves: 2.9, wall: '#a5806a', roof: '#5a5450' },
  { at: [4, 38], turn: 1.6, width: 8.5, depth: 14, eaves: 3, wall: '#e6dfcf', roof: '#96604f' },
  { at: [30, 37], turn: 0.04, width: 8.5, depth: 13, eaves: 3, wall: '#cfba8c', roof: '#55504c' },
  { at: [-46, 38], turn: 1.6, width: 8, depth: 14, eaves: 2.8, wall: '#e4dfd3', roof: '#96604f' },
  { at: [55, 39], turn: 1.52, width: 8, depth: 13, eaves: 2.9, wall: '#98705f', roof: '#504e50' },
  { at: [-62, -92], turn: 0.3, width: 10, depth: 24, eaves: 3.8, wall: '#e8e2d4', roof: '#7a6f5c', pitch: 0.85 },
  { at: [-78, -80], turn: 1.87, width: 10, depth: 18, eaves: 4, wall: '#98705f', roof: '#7d7672', pitch: 0.7 },
  { at: [84, -78], turn: 0.2, width: 11, depth: 22, eaves: 4.2, wall: '#e6dfcf', roof: '#504e50', pitch: 0.7 },
]

function gable(width: number, depth: number, pitch: number, overhang: number) {
  const rise = width / 2 * Math.tan(pitch)
  const drop = overhang * Math.tan(pitch)
  const eaves = width / 2 + overhang
  const outline: [number, number][] = overhang
    ? [[-eaves, -drop - 0.16], [0, rise - 0.16], [eaves, -drop - 0.16], [eaves, -drop], [0, rise], [-eaves, -drop]]
    : [[-eaves, 0], [eaves, 0], [0, rise]]
  const shape = new THREE.Shape(outline.map(point => new THREE.Vector2(...point)))
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
}

function opening([x, y, z]: THREE.Vector3Tuple, [wide, tall]: [number, number], along: 'x' | 'z') {
  const frame: THREE.Vector3Tuple = along === 'z' ? [0.1, tall + 0.16, wide + 0.16] : [wide + 0.16, tall + 0.16, 0.1]
  const pane: THREE.Vector3Tuple = along === 'z' ? [0.16, tall, wide / 2 - 0.05] : [wide / 2 - 0.05, tall, 0.16]
  const shift = (side: number): THREE.Vector3Tuple => along === 'z' ? [x, y, z + side * wide / 4] : [x + side * wide / 4, y, z]

  return {
    frame: tinted(new THREE.BoxGeometry(...frame).translate(x, y, z), TRIM),
    panes: [-1, 1].map(side => tinted(new THREE.BoxGeometry(...pane).translate(...shift(side)), PANE)),
  }
}

function house({ at: [x, z], turn, width, depth, eaves, wall, roof, pitch = 0.78 }: Neighbour, ground: number, next: Next) {
  const pose = new THREE.Matrix4().makeRotationY(turn).setPosition(x, ground, z)
  const rise = width / 2 * Math.tan(pitch)
  const placed = (geometry: THREE.BufferGeometry) => geometry.applyMatrix4(pose)

  const windows = [
    ...[-0.34, -0.08, 0.3].flatMap(share => [1, -1].map(side => opening([side * width / 2, 1.55, share * depth], [1.5, 1.25], 'z'))),
    ...[1, -1].flatMap(side => [
      opening([-width * 0.22, 1.55, side * depth / 2], [1.4, 1.25], 'x'),
      opening([width * 0.22, 1.55, side * depth / 2], [1.4, 1.25], 'x'),
      opening([0, eaves + rise * 0.32, side * depth / 2], [1.2, 1.1], 'x'),
    ]),
  ]
  const lit = LAMPLIGHT.map((): THREE.BufferGeometry[] => [])
  const dark: THREE.BufferGeometry[] = []
  for (const { panes } of windows) (next() < AT_HOME ? lit[Math.floor(next() * lit.length)] : dark).push(...panes)

  const walls = [
    tinted(new THREE.BoxGeometry(width, eaves, depth).translate(0, eaves / 2, 0), wall),
    tinted(new THREE.BoxGeometry(width + 0.1, 0.35, depth + 0.1).translate(0, 0.17, 0), '#8d8a84'),
    tinted(gable(width, depth, pitch, 0).translate(0, eaves, 0), wall),
    tinted(new THREE.BoxGeometry(0.6, 1.5, 0.6).translate(width * 0.12, eaves + rise * 0.95, depth * 0.22), '#94604c'),
    ...windows.map(({ frame }) => frame),
    ...dark,
    tinted(new THREE.BoxGeometry(0.14, 2.1, 0.95).translate(width / 2, 1.1, depth * 0.12), '#4c5a52'),
  ]

  const cover = tinted(gable(width, depth + 0.5, pitch, 0.4).translate(0, eaves + 0.14, 0), roof)
  return { walls: placed(mergeGeometries(walls)), cover: placed(cover), lit: lit.map(panes => panes.map(placed)) }
}

export function neighbours(ground: number) {
  const next = random(54)
  const houses = NEIGHBOURS.map(spec => house(spec, ground, next))
  const town = new THREE.Mesh(mergeGeometries(houses.map(({ walls }) => walls)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }))
  const roofs = new THREE.Mesh(mergeGeometries(houses.map(({ cover }) => cover)), new THREE.MeshStandardMaterial({ map: roofTiles(), vertexColors: true, roughness: 0.9 }))
  town.name = 'Neighbours'
  roofs.name = 'Neighbours – roofs'

  const map = lamplit()
  const windows = LAMPLIGHT.map((evening, tone) => {
    const glass = new THREE.MeshBasicMaterial({ map, color: PANE })
    const panes = new THREE.Mesh(mergeGeometries(houses.flatMap(({ lit }) => lit[tone])), glass)
    panes.name = `Neighbours – lamplit windows ${tone + 1}`
    panes.userData.time = ({ dark }: When) => glass.color.set(dark ? evening : PANE)
    return panes
  })

  return [town, roofs, ...windows]
}
