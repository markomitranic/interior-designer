import * as THREE from 'three'
import { adjustable, isAdjustable, type Fields } from './adjustable'
import { looks } from './looks'
import { centimetres, vector, type Point } from './plan'
import { usable, type Hole, type Segment } from './walls'

export type Opening = {
  width: number
  height: number
  sill: number
  thickness: number
  outline: Point[]
  inside: 1 | -1
}

export type OpeningSpec = {
  name?: string
  at: Point
  width?: number
  height?: number
  sill?: number
  shape?: 'rect' | 'arch' | 'round' | Point[]
  panes?: number
  hinge?: 'left' | 'right'
  opens?: 'in' | 'out' | false
  frame?: THREE.Material
  leaf?: THREE.Material
  glass?: THREE.Material
  handle?: THREE.Material
  threshold?: THREE.Material
  fill?: false | ((opening: Opening) => THREE.Object3D)
}

type Kind = 'door' | 'window'

const sizes = {
  door: { width: 0.9, height: 2.1, sill: 0 },
  window: { width: 1.2, height: 1.2, sill: 0.9 },
}

const TRIM = 0.05
const FRAME = 0.035
const PROUD = 0.012
const LEAF = 0.04
const BAR = 0.045
const SASH = 0.055
const SASH_DEPTH = 0.055
const GAP = 0.003
const THRESHOLD = 0.012
const CLEARANCE = THRESHOLD + 0.004

function nameOf(kind: Kind, spec: OpeningSpec, width: number, height: number) {
  if (spec.name) return spec.name
  if (spec.shape === 'round') return `Window Ø${centimetres(width)}`
  return `${kind === 'door' ? 'Door' : 'Window'} ${centimetres(width)}×${centimetres(height)}`
}

function area(points: Point[]) {
  let sum = 0
  points.forEach(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length]
    sum += x * nextY - nextX * y
  })
  return sum / 2
}

function outlineOf(spec: OpeningSpec, name: string, width: number, height: number, sill: number): Point[] {
  const half = width / 2
  const shape = spec.shape ?? 'rect'

  if (shape === 'rect') return [[-half, sill], [-half, sill + height], [half, sill + height], [half, sill]]

  if (shape === 'arch') {
    const spring = sill + height - half
    if (spring < sill) throw new Error(`${name} is an arch, so it must be at least half as tall as it is wide.`)

    const arc = Array.from({ length: 23 }, (_, index): Point => {
      const angle = Math.PI - Math.PI * (index + 1) / 24
      return [Math.cos(angle) * half, spring + Math.sin(angle) * half]
    })
    return [[-half, sill], [-half, spring], ...arc, [half, spring], [half, sill]]
  }

  if (shape === 'round') {
    if (sill < 0.02) throw new Error(`${name} is round, so it needs a sill above the floor.`)

    return Array.from({ length: 48 }, (_, index): Point => {
      const angle = -Math.PI / 2 - Math.PI * 2 * index / 48
      return [Math.cos(angle) * half, sill + half + Math.sin(angle) * half]
    })
  }

  const points = shape.map(([x, y]): Point => [x, sill + y])
  if (points.length < 3) throw new Error(`${name} needs at least three points in its shape.`)
  if (Math.min(...points.map(([, y]) => y)) < 0.02) throw new Error(`${name} has its own shape, so it must stay above the floor. Use shape 'rect' or 'arch' for a door.`)
  return area(points) > 0 ? points.reverse() : points
}

function offset(points: Point[], distance: number, closed: boolean): Point[] {
  const outward = (from: Point, to: Point) => {
    const direction = new THREE.Vector2(to[0] - from[0], to[1] - from[1]).normalize()
    return new THREE.Vector2(-direction.y, direction.x)
  }

  return points.map((point, index) => {
    const before = closed || index > 0 ? points.at(index - 1)! : null
    const after = closed || index < points.length - 1 ? points[(index + 1) % points.length] : null
    const normals = [before && outward(before, point), after && outward(point, after)].filter(normal => normal !== null)

    const shift = normals.length === 1
      ? normals[0].multiplyScalar(distance)
      : normals[0].clone().add(normals[1]).multiplyScalar(distance / (1 + normals[0].dot(normals[1])))

    return [point[0] + shift.x, point[1] + shift.y]
  })
}

const flat = (points: Point[]) => points.map(([x, y]) => new THREE.Vector2(x, y))

function slab(shape: THREE.Shape, depth: number, material: THREE.Material) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
  geometry.translate(0, 0, -depth / 2)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.userData.solid = true
  return mesh
}

function frame(opening: Opening, floor: boolean, material: THREE.Material) {
  const outer = offset(opening.outline, TRIM, !floor)
  const inner = offset(opening.outline, -FRAME, !floor)

  const shape = floor ? new THREE.Shape(flat([...outer, ...inner.reverse()])) : new THREE.Shape(flat(outer))
  if (!floor) shape.holes.push(new THREE.Path(flat(inner).reverse()))

  return slab(shape, opening.thickness + PROUD * 2, material)
}

function lever(x: number, y: number, side: number, toward: number, material: THREE.Material) {
  const face = side * LEAF / 2
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 24), material)
  rose.rotation.x = Math.PI / 2
  rose.position.set(x, y, face + side * 0.005)

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 12), material)
  neck.rotation.x = Math.PI / 2
  neck.position.set(x, y, face + side * 0.035)

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.018), material)
  bar.position.set(x + toward * 0.055, y, face + side * 0.06)

  return [rose, neck, bar]
}

function threshold(opening: Opening, material: THREE.Material) {
  const { left, right } = across(offset(opening.outline, -FRAME, false))
  const board = new THREE.Mesh(new THREE.BoxGeometry(right - left, THRESHOLD, opening.thickness + PROUD * 2 - 0.004), material)
  board.position.set((left + right) / 2, THRESHOLD / 2, 0)
  return board
}

const opened = { open: { type: 'toggle', label: 'Open', default: false } } satisfies Fields

function swinging(parts: THREE.Object3D[], hinge: number, side: number, depth: number, swing: number, open: boolean) {
  const leaf = new THREE.Group().add(...parts)
  leaf.position.set(-hinge, 0, -swing * depth / 2)

  const pivot = new THREE.Group().add(leaf)
  pivot.position.set(hinge, 0, swing * depth / 2)
  pivot.rotation.y = open ? side * swing * Math.PI / 2 : 0
  return pivot
}

const across = (points: Point[]) => {
  const xs = points.map(([x]) => x)
  return { left: Math.min(...xs), right: Math.max(...xs) }
}

const hingeSide = ({ inside }: Opening, { hinge = 'left' }: OpeningSpec) => (hinge === 'left') === (inside === 1) ? -1 : 1

const swingOf = ({ inside }: Opening, opens: 'in' | 'out') => opens === 'in' ? inside : -inside

function door(opening: Opening, spec: OpeningSpec, floor: boolean, open: boolean) {
  const leafOutline = offset(opening.outline, -(FRAME + GAP), !floor)
  if (floor) {
    leafOutline[0][1] = CLEARANCE
    leafOutline[leafOutline.length - 1][1] = CLEARANCE
  }

  const leaf = slab(new THREE.Shape(flat(leafOutline)), LEAF, spec.leaf ?? looks.trim)
  const { left, right } = across(leafOutline)
  const side = hingeSide(opening, spec)
  const latch = side === -1 ? right - 0.07 : left + 0.07
  const handleHeight = Math.min(1.0, opening.sill + opening.height * 0.48)
  const handle = spec.handle ?? looks.metal
  const moving = [leaf, ...lever(latch, handleHeight, 1, side, handle), ...lever(latch, handleHeight, -1, side, handle)]

  return new THREE.Group().add(
    frame(opening, floor, spec.frame ?? looks.trim),
    ...spec.opens === false ? moving : [swinging(moving, side === -1 ? left : right, side, LEAF, swingOf(opening, spec.opens ?? 'in'), open)],
    ...floor ? [threshold(opening, spec.threshold ?? spec.frame ?? looks.trim)] : [],
  )
}

function glazing(outline: Point[], material: THREE.Material) {
  const pane = slab(new THREE.Shape(flat(outline)), 0.006, material)
  Object.assign(pane.userData, { shadow: false, solid: false })
  return pane
}

const rectangle = (left: number, right: number, bottom: number, top: number): Point[] => [[left, bottom], [left, top], [right, top], [right, bottom]]

function sash([left, right]: Point, [bottom, top]: Point, side: number, swing: number, open: boolean, spec: OpeningSpec) {
  const outer = rectangle(left + GAP, right - GAP, bottom + GAP, top - GAP)
  const inner = offset(outer, -SASH, true)
  const ring = new THREE.Shape(flat(outer))
  ring.holes.push(new THREE.Path(flat(inner).reverse()))

  const latch = side === -1 ? right - GAP - SASH / 2 : left + GAP + SASH / 2
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.02), spec.handle ?? looks.metal)
  handle.position.set(latch, (bottom + top) / 2, -swing * (SASH_DEPTH / 2 + 0.01))

  const parts = [slab(ring, SASH_DEPTH, spec.frame ?? looks.trim), glazing(offset(inner, 0.01, true), spec.glass ?? looks.glass), handle]
  return swinging(parts, side === -1 ? left + GAP : right - GAP, side, SASH_DEPTH, swing, open)
}

function shapedWindow(opening: Opening, spec: OpeningSpec) {
  return new THREE.Group().add(frame(opening, false, spec.frame ?? looks.trim), glazing(offset(opening.outline, -FRAME + 0.01, true), spec.glass ?? looks.glass))
}

function rectangularWindow(opening: Opening, spec: OpeningSpec, open: boolean) {
  const panes = spec.panes ?? 1
  const { opens = 'out' } = spec
  const inner = offset(opening.outline, -FRAME, true)
  const { left, right } = across(inner)
  const ys = inner.map(([, y]) => y)
  const [bottom, top] = [Math.min(...ys), Math.max(...ys)]
  const window = new THREE.Group().add(frame(opening, false, spec.frame ?? looks.trim))

  for (let index = 0; index < panes; index++) {
    const from = left + (right - left) * index / panes + (index > 0 ? BAR / 2 : 0)
    const to = left + (right - left) * (index + 1) / panes - (index < panes - 1 ? BAR / 2 : 0)
    const outermost = index === 0 || index === panes - 1
    const side = panes === 1 ? hingeSide(opening, spec) : index === 0 ? -1 : 1

    window.add(opens && outermost
      ? sash([from, to], [bottom, top], side, swingOf(opening, opens), open, spec)
      : glazing(rectangle(from - 0.01, to + 0.01, bottom - 0.01, top + 0.01), spec.glass ?? looks.glass))
    if (index === 0) continue

    const bar = new THREE.Mesh(new THREE.BoxGeometry(BAR, top - bottom + 0.01, 0.05), spec.frame ?? looks.trim)
    bar.position.set(from - BAR / 2, (bottom + top) / 2, 0)
    bar.userData.solid = true
    window.add(bar)
  }

  return window
}

function windowIn(opening: Opening, spec: OpeningSpec, name: string) {
  if ((spec.shape ?? 'rect') !== 'rect') {
    if ((spec.panes ?? 1) > 1 || spec.opens) throw new Error(`${name} can only open or be split into panes when its shape is 'rect'.`)
    return shapedWindow(opening, spec)
  }

  if (spec.opens === false) return rectangularWindow(opening, spec, false)
  return adjustable(opened, ({ open }) => rectangularWindow(opening, spec, open === true))
}

function doorIn(opening: Opening, spec: OpeningSpec, floor: boolean) {
  if (spec.opens === false) return door(opening, spec, floor, false)
  return adjustable(opened, ({ open }) => door(opening, spec, floor, open === true))
}

function ownFill(filled: THREE.Object3D) {
  return isAdjustable(filled) ? filled : new THREE.Group().add(filled)
}

function nearest(segments: Segment[], point: THREE.Vector2) {
  return segments
    .map(segment => {
      const along = THREE.MathUtils.clamp(point.clone().sub(segment.start).dot(segment.direction), 0, segment.length)
      const closest = segment.start.clone().addScaledVector(segment.direction, along)
      return { segment, along, distance: closest.distanceTo(point) }
    })
    .sort((a, b) => a.distance - b.distance)[0]
}

function checkFit(segment: Segment, hole: Hole) {
  const us = hole.outline.map(([u]) => hole.centre + u)
  const ys = hole.outline.map(([, y]) => y)
  const { from, to } = usable(segment)

  if (Math.min(...us) - TRIM < from || Math.max(...us) + TRIM > to) {
    throw new Error(`${hole.name} doesn’t fit on ${segment.name}: it runs past the end of the wall. Move it along the wall or make it narrower.`)
  }

  const left = Math.min(...us)
  const right = Math.max(...us)
  const lowestTop = Math.min(...Array.from({ length: 11 }, (_, index) => segment.heightAt(segment.distance + left + (right - left) * index / 10)))
  if (Math.max(...ys) + TRIM > lowestTop) {
    throw new Error(`${hole.name} is too tall for ${segment.name}: keep its top ${centimetres(TRIM)} cm below the top of the wall.`)
  }

  for (const other of segment.holes) {
    const otherUs = other.outline.map(([u]) => other.centre + u)
    const otherYs = other.outline.map(([, y]) => y)
    const apart = Math.min(...us) > Math.max(...otherUs) + TRIM * 2 || Math.max(...us) < Math.min(...otherUs) - TRIM * 2
      || Math.min(...ys) > Math.max(...otherYs) + TRIM * 2 || Math.max(...ys) < Math.min(...otherYs) - TRIM * 2

    if (!apart) throw new Error(`${hole.name} overlaps ${other.name} on ${segment.name}. Leave at least ${centimetres(TRIM * 2)} cm between them.`)
  }
}

export function pierce(segments: Segment[], spec: OpeningSpec, kind: Kind) {
  const width = spec.width ?? sizes[kind].width
  const height = spec.shape === 'round' ? width : spec.height ?? sizes[kind].height
  const sill = spec.sill ?? sizes[kind].sill
  const name = nameOf(kind, spec, width, height)

  const found = nearest(segments, vector(spec.at))
  if (!found || found.distance > found.segment.thickness / 2 + 0.05) {
    const hint = found ? ` The nearest wall is ${found.segment.name}, ${found.distance.toFixed(2)} m away.` : ''
    throw new Error(`${name} at [${spec.at.join(', ')}] isn’t on a wall.${hint}`)
  }

  const { segment, along } = found
  if (segment.curve) throw new Error(`${name} sits on ${segment.curve}. Curved walls can’t hold doors or windows yet.`)

  const outline = outlineOf(spec, name, width, height, sill)
  const floor = Math.min(...outline.map(([, y]) => y)) < 1e-3
  const hole: Hole = { name, centre: along, outline, floor, fill: null }
  checkFit(segment, hole)

  const opening: Opening = { width, height, sill, thickness: segment.thickness, outline, inside: segment.inside }

  if (spec.fill !== false) {
    const object = spec.fill ? ownFill(spec.fill(opening))
      : kind === 'door' ? doorIn(opening, spec, floor)
        : windowIn(opening, spec, name)

    object.name = name
    Object.assign(object.userData, { type: 'fixture', opening: true })
    hole.fill = object
  }

  segment.holes.push(hole)
}
