import * as THREE from 'three'

export type Point = [number, number]
export type Bend = { through: Point }
export type Path = (Point | Bend)[]

export type Corner = { at: THREE.Vector2, curved: boolean }

const STEP = 0.15

export const vector = ([x, z]: Point) => new THREE.Vector2(x, z)

export const rightOf = (direction: THREE.Vector2) => new THREE.Vector2(-direction.y, direction.x)

export const centimetres = (metres: number) => Math.round(metres * 100)

const isBend = (step: Point | Bend | undefined): step is Bend => step !== undefined && 'through' in step

function circleThrough(a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
  if (Math.abs(d) < 1e-9) throw new Error(`The bend through [${b.x}, ${b.y}] lies on a straight line between its corners. Move it off the line, or leave it out.`)

  const x = (a.lengthSq() * (b.y - c.y) + b.lengthSq() * (c.y - a.y) + c.lengthSq() * (a.y - b.y)) / d
  const y = (a.lengthSq() * (c.x - b.x) + b.lengthSq() * (a.x - c.x) + c.lengthSq() * (b.x - a.x)) / d
  return new THREE.Vector2(x, y)
}

function arc(from: THREE.Vector2, through: THREE.Vector2, to: THREE.Vector2) {
  const centre = circleThrough(from, through, to)
  const radius = from.distanceTo(centre)
  const angleOf = (point: THREE.Vector2) => Math.atan2(point.y - centre.y, point.x - centre.x)
  const turn = Math.PI * 2
  const start = angleOf(from)
  const sweepTo = (point: THREE.Vector2) => (((angleOf(point) - start) % turn) + turn) % turn

  let sweep = sweepTo(to)
  if (sweepTo(through) > sweep) sweep -= turn

  const steps = Math.max(4, Math.ceil(Math.abs(sweep) * radius / STEP))
  return Array.from({ length: steps - 1 }, (_, index) => {
    const angle = start + sweep * (index + 1) / steps
    return new THREE.Vector2(centre.x + Math.cos(angle) * radius, centre.y + Math.sin(angle) * radius)
  })
}

export function trace(path: Path, closed: boolean) {
  if (isBend(path[0])) throw new Error('Start a path at a corner, not at a bend.')

  const corners: Corner[] = []

  path.forEach((step, index) => {
    if (!isBend(step)) {
      corners.push({ at: vector(step), curved: false })
      return
    }

    const before = path[index - 1]
    const after = path[index + 1] ?? (closed ? path[0] : undefined)
    if (isBend(before) || !after || isBend(after)) {
      throw new Error('A bend needs a corner on each side, like [[0, 0], { through: [1, 0.4] }, [2, 0]].')
    }

    corners.at(-1)!.curved = true
    for (const point of arc(vector(before), vector(step.through), vector(after))) corners.push({ at: point, curved: true })
  })

  return corners
}

export function signedArea(points: THREE.Vector2[]) {
  let sum = 0
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length]
    sum += point.x * next.y - next.x * point.y
  })
  return sum / 2
}
