import * as THREE from 'three'
import { capAt, type Segment } from './walls'

export type Surface = { name: string, whole: string, room: string | null }

export type Part = { from: number, to: number, surface: Surface }

export type Sides = { left: Part[], right: Part[], edges: Surface }

type Stretch = { from: number, to: number }

type Face = Stretch & { segment: Segment, side: 1 | -1, surface: Surface }

const SLIVER = 0.02
const OFF_THE_FACE = 0.001
const HEAD_HEIGHT = 2

const reach = (segment: Segment, side: 1 | -1): Stretch => {
  const across = side * segment.thickness / 2
  return { from: capAt(segment, segment.startCap, across), to: capAt(segment, segment.endCap, across) }
}

function pointOn({ start, direction, normal, thickness }: Segment, side: 1 | -1, along: number, off = 0) {
  return start.clone().addScaledVector(direction, along).addScaledVector(normal, side * (thickness / 2 + off))
}

function coveredBy(other: Segment, segment: Segment, side: 1 | -1): Stretch | null {
  const bodyAt = (along: number) => {
    const offset = pointOn(segment, side, along, OFF_THE_FACE).sub(other.start)
    const [u, v] = [offset.dot(other.direction), offset.dot(other.normal)]
    return { u, within: [v + other.thickness / 2, other.thickness / 2 - v, u - capAt(other, other.startCap, v), capAt(other, other.endCap, v) - u] }
  }

  let { from, to } = reach(segment, side)
  const [first, second] = [bodyAt(0).within, bodyAt(1).within]

  for (const [index, base] of first.entries()) {
    const slope = second[index] - base
    if (Math.abs(slope) < 1e-9) {
      if (base < 0) return null
    } else if (slope > 0) {
      from = Math.max(from, -base / slope)
    } else {
      to = Math.min(to, -base / slope)
    }
  }
  if (to - from < SLIVER) return null

  const middle = (from + to) / 2
  const height = other.heightAt(other.distance + bodyAt(middle).u)
  return height >= Math.min(HEAD_HEIGHT, segment.heightAt(segment.distance + middle) - 0.1) ? { from, to } : null
}

function openStretches(segment: Segment, side: 1 | -1, all: Segment[]) {
  const { from, to } = reach(segment, side)
  const covers = all
    .flatMap(other => other === segment ? [] : coveredBy(other, segment, side) ?? [])
    .sort((a, b) => a.from - b.from)

  const open: Stretch[] = []
  let at = from
  for (const cover of covers) {
    if (cover.from - at > SLIVER) open.push({ from: at, to: cover.from })
    at = Math.max(at, cover.to)
  }
  if (to - at > SLIVER) open.push({ from: at, to })
  return open.length ? open : [{ from, to }]
}

function facesOf(name: string, segments: Segment[], side: 1 | -1, all: Segment[]) {
  const whole = `${name} – ${side === segments[0].inside ? 'inside' : 'outside'}`
  const runs: Face[][] = []

  for (const segment of segments) {
    const start = reach(segment, side).from
    openStretches(segment, side, all).forEach((stretch, index) => {
      const before = runs.at(-1)?.at(-1)
      const goesOn = index === 0 && before && stretch.from - start < SLIVER && reach(before.segment, side).to - before.to < SLIVER
      if (!goesOn) runs.push([])
      runs.at(-1)!.push({ ...stretch, segment, side, surface: { name: whole, whole, room: null } })
    })
  }

  runs.forEach((faces, index) => {
    const surface = { name: runs.length > 1 ? `${whole} ${index + 1}` : whole, whole, room: null }
    for (const face of faces) face.surface = surface
  })
  return runs.flat()
}

function nameRooms(faces: Face[]) {
  const ends = faces.map(({ segment, side, from, to }) => [pointOn(segment, side, from), pointOn(segment, side, to)])
  const waiting = new Set(faces.keys())

  for (const first of waiting) {
    const room = THREE.MathUtils.generateUUID()
    const reached = [first]
    waiting.delete(first)

    for (const index of reached) {
      faces[index].surface.room = room
      for (const other of waiting) {
        const meets = faces[index].surface === faces[other].surface || ends[index].some(end => ends[other].some(point => point.distanceTo(end) < SLIVER))
        if (!meets) continue
        waiting.delete(other)
        reached.push(other)
      }
    }
  }
}

export function sidesOf(segments: Segment[]) {
  const objects = new Map<string, Segment[]>()
  for (const segment of segments) {
    const name = segment.curve ?? segment.name
    objects.set(name, [...objects.get(name) ?? [], segment])
  }

  const faces = [...objects].flatMap(([name, parts]) => [...facesOf(name, parts, -1, segments), ...facesOf(name, parts, 1, segments)])
  nameRooms(faces)

  return new Map(segments.map((segment): [Segment, Sides] => {
    const on = (side: 1 | -1) => faces.filter(face => face.segment === segment && face.side === side)
    const edges = `${segment.curve ?? segment.name} – edges`
    return [segment, { left: on(-1), right: on(1), edges: { name: edges, whole: edges, room: null } }]
  }))
}
