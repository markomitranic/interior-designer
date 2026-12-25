import * as THREE from 'three'
import { looks } from './looks'
import { pierce, type OpeningSpec } from './openings'
import { sidesOf } from './parts'
import { trace, type Path } from './plan'
import { buildWalls, joinEnds, segmentsOf, unique, type WallSpec } from './walls'

export type FloorSpec = {
  name?: string
  path: Path
  finish?: THREE.Material
}

export type HouseSpec = {
  name?: string
  level?: number
  levelName?: string
  elevation?: number
  height?: number
  thickness?: number
  walls?: WallSpec[]
  doors?: OpeningSpec[]
  windows?: OpeningSpec[]
  floors?: FloorSpec[]
}

function floor(spec: FloorSpec) {
  const outline = trace(spec.path, true).map(({ at }) => new THREE.Vector2(at.x, -at.y))
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline))
  geometry.rotateX(-Math.PI / 2)

  const mesh = new THREE.Mesh(geometry, spec.finish ?? looks.floor)
  mesh.name = spec.name ?? 'Floor'
  mesh.userData.paintable = 'floor'
  return mesh
}

export function house(spec: HouseSpec) {
  const defaults = { height: spec.height ?? 2.6, thickness: spec.thickness ?? 0.15 }
  const segments = (spec.walls ?? []).flatMap(wall => segmentsOf(wall, defaults))
  const straight = segments.filter(segment => !segment.curve)
  unique(straight.map(({ name }) => name)).forEach((name, index) => { straight[index].name = name })
  joinEnds(segments)

  for (const door of spec.doors ?? []) pierce(segments, door, 'door')
  for (const window of spec.windows ?? []) pierce(segments, window, 'window')

  const group = new THREE.Group()
  group.name = spec.name ?? 'House'
  group.position.y = spec.elevation ?? 0
  if (spec.level !== undefined) group.userData.level = spec.level
  if (spec.levelName) group.userData.levelName = spec.levelName

  group.add(...(spec.floors ?? []).map(floor), ...buildWalls(segments, sidesOf(segments)))
  return group
}
