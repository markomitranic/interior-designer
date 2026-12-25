import * as THREE from 'three'
import { looks } from './looks'
import type { Part, Sides } from './parts'
import { rightOf, signedArea, trace, type Path, type Point } from './plan'

export type WallSpec = {
  name?: string
  path: Path
  closed?: boolean
  thickness?: number
  height?: number
  top?: Point[]
  finish?: THREE.Material
  inside?: THREE.Material
  outside?: THREE.Material
}

export type Hole = {
  name: string
  centre: number
  outline: Point[]
  floor: boolean
  fill: THREE.Object3D | null
}

type Line = { point: THREE.Vector2, direction: THREE.Vector2 }

export type Segment = {
  name: string
  curve: string | null
  start: THREE.Vector2
  end: THREE.Vector2
  direction: THREE.Vector2
  normal: THREE.Vector2
  length: number
  thickness: number
  distance: number
  heightAt: (distance: number) => number
  breaks: number[]
  inside: 1 | -1
  materials: THREE.Material[]
  startCap: Line
  endCap: Line
  free: { start: boolean, end: boolean }
  holes: Hole[]
}

const TOUCH = 0.01

function roofline(top: Point[] | undefined, height: number) {
  if (!top?.length) return { heightAt: () => height, breaks: [] }

  const points = [...top].sort((a, b) => a[0] - b[0])
  const heightAt = (distance: number) => {
    const after = points.findIndex(([at]) => at >= distance)
    if (after === 0) return points[0][1]
    if (after === -1) return points.at(-1)![1]

    const [fromAt, fromHeight] = points[after - 1]
    const [toAt, toHeight] = points[after]
    return fromHeight + (toHeight - fromHeight) * (distance - fromAt) / (toAt - fromAt)
  }

  return { heightAt, breaks: points.map(([at]) => at) }
}

function compass(outward: THREE.Vector2) {
  if (Math.abs(outward.x) > Math.abs(outward.y)) return outward.x > 0 ? 'E' : 'W'
  return outward.y > 0 ? 'S' : 'N'
}

function square(point: THREE.Vector2, normal: THREE.Vector2): Line {
  return { point: point.clone(), direction: normal.clone() }
}

function mitre(point: THREE.Vector2, away: THREE.Vector2, otherAway: THREE.Vector2): Line {
  const between = away.clone().add(otherAway)
  const direction = between.lengthSq() > 1e-8 ? between.normalize() : rightOf(away)
  return { point: point.clone(), direction }
}

export function unique(names: string[]) {
  return names.map((name, index) => {
    const same = names.filter(other => other === name).length
    if (same === 1) return name
    return `${name} ${names.slice(0, index + 1).filter(other => other === name).length}`
  })
}

export function segmentsOf(spec: WallSpec, defaults: { height: number, thickness: number }): Segment[] {
  const name = spec.name ?? 'Wall'
  const closed = spec.closed ?? false
  const corners = trace(spec.path, closed)
  if (corners.length < 2) throw new Error(`${name} needs at least two corners in its path.`)

  const thickness = spec.thickness ?? defaults.thickness
  const { heightAt, breaks } = roofline(spec.top, spec.height ?? defaults.height)
  const inside = !closed || signedArea(corners.map(corner => corner.at)) > 0 ? 1 : -1
  const insideLook = spec.inside ?? spec.finish ?? looks.wall
  const outsideLook = spec.outside ?? spec.finish ?? looks.wall
  const materials = inside === 1 ? [outsideLook, insideLook, insideLook] : [insideLook, outsideLook, insideLook]
  const count = closed ? corners.length : corners.length - 1

  let distance = 0
  const segments = Array.from({ length: count }, (_, index): Segment => {
    const start = corners[index].at
    const end = corners[(index + 1) % corners.length].at
    const length = start.distanceTo(end)
    if (length < 0.01) throw new Error(`${name} has two corners in the same place, at [${start.x}, ${start.y}].`)

    const direction = end.clone().sub(start).normalize()
    const normal = rightOf(direction)
    const segment: Segment = {
      name,
      curve: corners[index].curved ? name : null,
      start,
      end,
      direction,
      normal,
      length,
      thickness,
      distance,
      heightAt,
      breaks,
      inside,
      materials,
      startCap: square(start, normal),
      endCap: square(end, normal),
      free: { start: !closed && index === 0, end: !closed && index === count - 1 },
      holes: [],
    }

    distance += length
    return segment
  })

  segments.forEach((segment, index) => {
    const after = closed || index < count - 1 ? segments[(index + 1) % count] : null
    if (!after) return

    const cap = mitre(segment.end, segment.direction.clone().negate(), after.direction)
    segment.endCap = cap
    after.startCap = cap
  })

  const straight = segments.filter(segment => !segment.curve)
  const labels = straight.map((segment, index) =>
    closed ? `${name} – wall ${compass(segment.normal.clone().multiplyScalar(-inside))}`
      : straight.length > 1 ? `${name} – ${index + 1}`
        : name)

  unique(labels).forEach((label, index) => {
    straight[index].name = label
  })

  let curves = 0
  segments.forEach((segment, index) => {
    if (!segment.curve) return
    if (index === 0 || !segments[index - 1].curve) curves++
    segment.curve = `${name} – curve ${curves}`
  })

  if (curves === 1) for (const segment of segments) if (segment.curve) segment.curve = `${name} – curve`

  return segments
}

function endOf(segment: Segment, end: 'start' | 'end') {
  return end === 'start'
    ? { point: segment.start, away: segment.direction.clone(), free: segment.free.start }
    : { point: segment.end, away: segment.direction.clone().negate(), free: segment.free.end }
}

function meeting(segment: Segment, end: 'start' | 'end', all: Segment[]): Line | null {
  const { point, away } = endOf(segment, end)

  for (const other of all) {
    if (other === segment) continue

    for (const otherEnd of ['start', 'end'] as const) {
      const corner = endOf(other, otherEnd)
      if (corner.free && corner.point.distanceTo(point) < TOUCH) return mitre(point, away, corner.away)
    }
  }

  for (const other of all) {
    if (other === segment) continue

    const offset = point.clone().sub(other.start)
    const along = offset.dot(other.direction)
    const across = offset.dot(other.normal)
    if (along < -TOUCH || along > other.length + TOUCH || Math.abs(across) > other.thickness / 2 + TOUCH) continue

    const body = point.clone().addScaledVector(away, other.thickness).sub(other.start).dot(other.normal)
    const side = Math.sign(body) || 1
    return { point: other.start.clone().addScaledVector(other.normal, side * other.thickness / 2), direction: other.direction.clone() }
  }

  return null
}

export function joinEnds(segments: Segment[]) {
  for (const segment of segments) {
    if (segment.free.start) segment.startCap = meeting(segment, 'start', segments) ?? segment.startCap
    if (segment.free.end) segment.endCap = meeting(segment, 'end', segments) ?? segment.endCap
  }
}

export function capAt(segment: Segment, cap: Line, across: number) {
  const offset = cap.point.clone().sub(segment.start)
  const point = new THREE.Vector2(offset.dot(segment.direction), offset.dot(segment.normal))
  const direction = new THREE.Vector2(cap.direction.dot(segment.direction), cap.direction.dot(segment.normal))
  if (Math.abs(direction.y) < 1e-6) throw new Error(`${segment.name} folds back onto the wall it meets. Give the corner an angle, or split the wall.`)

  return point.x + direction.x * (across - point.y) / direction.y
}

export function usable(segment: Segment) {
  const half = segment.thickness / 2
  return {
    from: Math.max(0, capAt(segment, segment.startCap, half), capAt(segment, segment.startCap, -half)),
    to: Math.min(segment.length, capAt(segment, segment.endCap, half), capAt(segment, segment.endCap, -half)),
  }
}

function elevation(segment: Segment) {
  const { length, distance, heightAt, breaks } = segment
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)

  const doors = segment.holes.filter(hole => hole.floor).sort((a, b) => a.centre - b.centre)
  for (const door of doors) for (const [u, y] of door.outline) shape.lineTo(door.centre + u, y)
  shape.lineTo(length, 0)

  const peaks = breaks.map(at => at - distance).filter(u => u > 1e-4 && u < length - 1e-4)
  for (const u of [length, ...peaks.reverse(), 0]) shape.lineTo(u, heightAt(distance + u))

  for (const hole of segment.holes) {
    if (hole.floor) continue
    shape.holes.push(new THREE.Path(hole.outline.map(([u, y]) => new THREE.Vector2(hole.centre + u, y))))
  }

  return shape
}

type Flat = [x: number, y: number]

function beyond(polygon: Flat[], at: number, side: 1 | -1) {
  return polygon.flatMap((point, index): Flat[] => {
    const next = polygon[(index + 1) % polygon.length]
    const [from, to] = [(point[0] - at) * side, (next[0] - at) * side]
    const kept: Flat[] = from >= 0 ? [point] : []
    return from * to < 0 ? [...kept, [at, point[1] + (next[1] - point[1]) * from / (from - to)]] : kept
  })
}

function lid(triangles: Flat[][], parts: Part[]) {
  return parts.map((part, index) => {
    const from = index > 0 ? (parts[index - 1].to + part.from) / 2 : -Infinity
    const to = index < parts.length - 1 ? (part.to + parts[index + 1].from) / 2 : Infinity

    return triangles.flatMap(triangle => {
      const polygon = beyond(beyond(triangle, from, 1), to, -1)
      return polygon.slice(2).flatMap((corner, index) => [polygon[0], polygon[index + 1], corner])
    })
  })
}

function geometryOf(segment: Segment, { left, right }: Sides) {
  const { thickness, length, distance } = segment
  const extruded = new THREE.ExtrudeGeometry(elevation(segment), { depth: thickness, bevelEnabled: false })
  const { position, uv } = extruded.attributes

  for (let index = 0; index < position.count; index++) {
    const along = position.getX(index)
    const across = position.getZ(index) - thickness / 2
    const x = Math.abs(along) < 1e-5 ? capAt(segment, segment.startCap, across)
      : Math.abs(along - length) < 1e-5 ? capAt(segment, segment.endCap, across)
        : along

    position.setXYZ(index, x, position.getY(index), across)
  }

  const [faces, sides] = extruded.groups
  const half = faces.count / 2
  const trianglesFrom = (start: number) => Array.from({ length: half / 3 }, (_, triangle) =>
    [0, 1, 2].map((corner): Flat => [position.getX(start + triangle * 3 + corner), position.getY(start + triangle * 3 + corner)]))

  const positions: number[] = []
  const uvs: number[] = []
  const geometry = new THREE.BufferGeometry()

  function group(count: number) {
    geometry.addGroup(positions.length / 3 - count, count, geometry.groups.length)
  }

  function cover(corners: Flat[], side: 1 | -1) {
    for (const [x, y] of corners) {
      positions.push(x, y, side * thickness / 2)
      uvs.push(side * (distance + x), y)
    }
    group(corners.length)
  }

  lid(trianglesFrom(faces.start), left).forEach(corners => cover(corners, -1))
  lid(trianglesFrom(faces.start + half), right).forEach(corners => cover(corners, 1))
  for (let index = sides.start; index < sides.start + sides.count; index++) {
    positions.push(position.getX(index), position.getY(index), position.getZ(index))
    uvs.push(uv.getX(index), uv.getY(index))
  }
  group(sides.count)

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  return geometry
}

function meshOf(segment: Segment, sides: Sides) {
  const { left, right, edges } = sides
  const [onTheLeft, onTheRight, onTheEdges] = segment.materials
  const mesh = new THREE.Mesh(geometryOf(segment, sides), [...left.map(() => onTheLeft), ...right.map(() => onTheRight), onTheEdges])
  mesh.position.set(segment.start.x, 0, segment.start.y)
  mesh.rotation.y = Math.atan2(-segment.direction.y, segment.direction.x)
  mesh.userData.type = 'wall'
  mesh.userData.solid = true
  mesh.userData.paintable = [...left, ...right].map(({ surface }) => surface).concat(edges)
  if (!segment.curve) mesh.name = segment.name
  return mesh
}

function fillsOf(segment: Segment, wall: THREE.Mesh) {
  return segment.holes.flatMap(({ centre, fill }) => {
    if (!fill) return []
    fill.position.set(centre, 0, 0).applyEuler(wall.rotation).add(wall.position)
    fill.rotation.y = wall.rotation.y
    return fill
  })
}

export function buildWalls(segments: Segment[], sides: Map<Segment, Sides>) {
  const built: THREE.Object3D[] = []
  const curves = new Map<string, THREE.Group>()

  for (const segment of segments) {
    const mesh = meshOf(segment, sides.get(segment)!)
    if (!segment.curve) {
      built.push(mesh, ...fillsOf(segment, mesh))
      continue
    }

    if (!curves.has(segment.curve)) {
      const group = new THREE.Group()
      group.name = segment.curve
      group.userData.type = 'wall'
      curves.set(segment.curve, group)
      built.push(group)
    }

    curves.get(segment.curve)!.add(mesh)
  }

  return built
}

