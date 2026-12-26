import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as look from './materials.ts'
import { block, named, random } from './shapes.ts'

const LENGTH = 240
const FLAG = 0.5
const KERB = { width: 0.13, length: 1, reveal: 0.12 }
const PAVEMENT = 1.5
const VERGE = 1.5
const ROAD = 5.5

const boundary = 11
const nearKerb = boundary + PAVEMENT + VERGE
const farKerb = nearKerb + KERB.width + ROAD

export const STREET = {
  boundary,
  far: farKerb + KERB.width + VERGE + PAVEMENT,
  trees: [nearKerb - VERGE / 2, farKerb + KERB.width + VERGE / 2],
}

function laid(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, pose: (index: number) => THREE.Vector3Tuple, seed: number) {
  const next = random(seed)
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  const matrix = new THREE.Matrix4()
  const tint = new THREE.Color()

  for (let index = 0; index < count; index++) {
    mesh.setMatrixAt(index, matrix.makeTranslation(...pose(index)))
    mesh.setColorAt(index, tint.setScalar(0.9 + next() * 0.14))
  }

  return mesh
}

function pavement(name: string, from: number, ground: number, seed: number) {
  const across = PAVEMENT / FLAG
  const along = LENGTH / FLAG
  const flag = new RoundedBoxGeometry(FLAG - 0.006, 0.07, FLAG - 0.006, 2, 0.008)
  return named(name, [
    laid(flag, look.pavingFlag, across * along, index => [-LENGTH / 2 + (Math.floor(index / across) + 0.5) * FLAG, ground - 0.005, from + (index % across + 0.5) * FLAG], seed),
    block([LENGTH, 0.12, PAVEMENT], [0, ground - 0.15, from + PAVEMENT / 2], look.sod),
  ])
}

function kerb(name: string, at: number, ground: number, seed: number) {
  const stone = new THREE.BoxGeometry(KERB.length - 0.008, 0.25, KERB.width)
  return named(name, [
    laid(stone, look.granite, LENGTH / KERB.length, index => [-LENGTH / 2 + (index + 0.5) * KERB.length, ground + 0.03 - 0.125, at + KERB.width / 2], seed),
  ])
}

function verge(name: string, from: number, ground: number) {
  return named(name, [block([LENGTH, 0.17, VERGE], [0, ground - 0.15, from + VERGE / 2], look.verge)])
}

function carriageway(ground: number) {
  const top = ground + 0.03 - KERB.reveal
  const gullies = [-36, -6, 24, 54].flatMap(x => [
    block([0.5, 0.012, 0.32], [x, top, nearKerb + KERB.width + 0.2], look.powderBlack),
    block([0.5, 0.012, 0.32], [x + 15, top, farKerb - 0.2], look.powderBlack),
  ])

  return named(`Road – asphalt ${ROAD * 100} wide`, [
    block([LENGTH, 0.06, ROAD], [0, top - 0.06, nearKerb + KERB.width + ROAD / 2], look.road),
    ...gullies,
  ])
}

export function street(ground: number) {
  return named('Street', [
    pavement('Pavement – concrete flags 50×50, our side', boundary, ground, 5),
    verge('Verge, our side', boundary + PAVEMENT, ground),
    kerb('Kerb – granite, our side', nearKerb, ground, 7),
    carriageway(ground),
    kerb('Kerb – granite, across', farKerb, ground, 9),
    verge('Verge, across', farKerb + KERB.width, ground),
    pavement('Pavement – concrete flags 50×50, across', farKerb + KERB.width + VERGE, ground, 11),
  ])
}
