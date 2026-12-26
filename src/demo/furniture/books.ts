import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as look from '../materials.ts'
import { SPINES } from '../textures.ts'
import { lathe, place, random, type Pair } from '../shapes.ts'

type UvOf = (nx: number, ny: number, nz: number, u: number, v: number) => Pair

interface Book {
  thick: number
  tall: number
  deep: number
  design: number
}

interface Space {
  from: number
  to: number
  bottom: number
  clearance: number
}

const BOARD = 0.0025
const SQUARE = 0.003

const VASES: Pair[][] = [
  [[0, 0], [0.05, 0], [0.07, 0.05], [0.07, 0.12], [0.04, 0.2], [0.03, 0.24], [0.035, 0.25], [0.03, 0.25], [0.025, 0.24]],
  [[0, 0], [0.04, 0], [0.09, 0.06], [0.08, 0.1], [0.03, 0.12], [0.026, 0.118]],
  [[0, 0], [0.035, 0], [0.045, 0.1], [0.04, 0.22], [0.02, 0.3], [0.025, 0.31], [0.02, 0.31]],
  [[0, 0], [0.06, 0], [0.085, 0.03], [0.09, 0.06], [0.085, 0.062], [0.075, 0.035], [0, 0.03]],
]

function box([width, height, depth]: THREE.Vector3Tuple, [x, y, z]: THREE.Vector3Tuple, uvOf: UvOf) {
  const geometry = new THREE.BoxGeometry(width, height, depth).translate(x, y, z)
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const uv = geometry.attributes.uv

  for (let index = 0; index < position.count; index++) {
    const [u, v] = uvOf(normal.getX(index), normal.getY(index), normal.getZ(index), uv.getX(index), uv.getY(index))
    uv.setXY(index, u, v)
  }

  return geometry
}

function book({ thick, tall, deep, design }: Book) {
  const left = design / SPINES
  const right = (design + 1) / SPINES
  const plain = (): Pair => [left + 0.15 / SPINES, 0.2]
  const spine: UvOf = (_nx, _ny, nz, u, v) => nz > 0.5 ? [left + u * (right - left), v] : plain()
  const edges: UvOf = (_nx, ny, _nz, u, v) => Math.abs(ny) > 0.5 ? [1 - v, u] : [u, v]

  const cover = mergeGeometries([
    box([thick - BOARD * 2, tall, BOARD], [thick / 2, tall / 2, -BOARD / 2], spine),
    box([BOARD, tall, deep], [BOARD / 2, tall / 2, -deep / 2], plain),
    box([BOARD, tall, deep], [thick - BOARD / 2, tall / 2, -deep / 2], plain),
  ])

  const block = box([thick - BOARD * 2, tall - SQUARE * 2, deep - BOARD - SQUARE], [thick / 2, tall / 2, -BOARD - (deep - BOARD - SQUARE) / 2], edges)
  return { cover, block }
}

export function library(spaces: Space[], { front, seed }: { front: number; seed: number }) {
  const next = random(seed)
  const covers: THREE.BufferGeometry[] = []
  const blocks: THREE.BufferGeometry[] = []
  const ornaments: THREE.Mesh[] = []
  const turn = new THREE.Matrix4()

  const add = (size: Book, [x, y, z]: THREE.Vector3Tuple, tilt = 0) => {
    const { cover, block } = book(size)
    const pose = new THREE.Matrix4().makeTranslation(x, y, z).multiply(turn.makeRotationZ(tilt))
    covers.push(cover.applyMatrix4(pose))
    blocks.push(block.applyMatrix4(pose))
  }

  const series = (clearance: number) => {
    const tall = Math.min(clearance - 0.025, 0.19 + next() * 0.1)
    return {
      design: Math.floor(next() * SPINES),
      tall,
      deep: Math.min(0.26, tall * (0.66 + next() * 0.1)),
      count: next() < 0.25 ? 3 + Math.floor(next() * 4) : 1,
    }
  }

  for (const { from, to, bottom, clearance } of spaces) {
    const stop = next() < 0.6 ? from + (to - from) * (0.5 + next() * 0.3) : to - 0.04
    let cursor = from + 0.004 + next() * 0.01
    let last = { tall: 0.24, deep: 0.17 }

    while (cursor + 0.05 < stop) {
      const run = series(clearance)
      for (let index = 0; index < run.count && cursor + 0.05 < stop; index++) {
        const thick = 0.016 + next() * 0.032
        const design = run.count > 1 ? (run.design + index) % SPINES : run.design
        const pushed = front - 0.012 - next() * 0.012
        last = run
        add({ thick, tall: run.tall, deep: run.deep, design }, [cursor, bottom, pushed])
        cursor += thick + 0.0008
      }
    }

    const lean = 0.16 + next() * 0.18
    const leaning = { thick: 0.02 + next() * 0.015, tall: Math.min(last.tall, (clearance - 0.03) / Math.cos(lean)), deep: last.deep, design: Math.floor(next() * SPINES) }
    const pivot = cursor + leaning.tall * Math.sin(lean)
    const reach = pivot + leaning.thick * Math.cos(lean)

    if (next() < 0.5 && reach < to - 0.01) {
      add(leaning, [pivot, bottom, front - 0.015], lean)
      cursor = reach
    }

    const spare = to - cursor - 0.02
    if (spare < 0.14) continue

    let stack = bottom
    if (next() < 0.5 && spare > 0.26) {
      const width = Math.min(spare - 0.02, 0.22 + next() * 0.03)
      for (let lying = 0; lying < 2 + Math.floor(next() * 3); lying++) {
        const thick = 0.022 + next() * 0.02
        const tall = width - next() * 0.02
        add({ thick, tall, deep: tall * 0.72, design: Math.floor(next() * SPINES) }, [to - 0.012 - tall, stack + thick, front - 0.02], -Math.PI / 2)
        stack += thick
      }
    }

    const shape = VASES[Math.floor(next() * VASES.length)]
    const height = shape.reduce((top, [, y]) => Math.max(top, y), 0)
    const widest = shape.reduce((most, [radius]) => Math.max(most, radius), 0)
    const fits = stack + height < bottom + clearance - 0.01
    const centre = stack > bottom ? to - 0.13 : cursor + (to - cursor) / 2
    if (fits && widest * 2 < spare) ornaments.push(place(lathe(shape, look.ceramics[Math.floor(next() * look.ceramics.length)], 64), [centre, stack, front - 0.16]))
  }

  return [
    new THREE.Mesh(mergeGeometries(covers), look.bookCloth),
    new THREE.Mesh(mergeGeometries(blocks), look.bookPages),
    ...ornaments,
  ]
}
