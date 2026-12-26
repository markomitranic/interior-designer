import * as THREE from 'three'
import * as look from '../materials.ts'
import { about, named, outline, place, tube } from '../shapes.ts'

const TUBE = 0.0125
const GAUGE = 0.197
const LEAN = Math.atan(0.23)
const CURVE = 0.95

interface Panel {
  width: number
  depth: number
  radius: number
  lift?: number
}

export function cesca() {
  const side = (sign: number): THREE.Vector3Tuple[] => [
    [sign * GAUGE, 0.68, -0.252],
    [sign * GAUGE, 0.423, -0.193],
    [sign * GAUGE, 0.423, 0.278],
    [sign * GAUGE, TUBE, 0.278],
    [sign * GAUGE, TUBE, -0.275],
  ]

  const cap = new THREE.CylinderGeometry(TUBE, TUBE, 0.002, 16)

  const seat = new THREE.Group()
  seat.add(
    rolled(frame({ width: 0.46, depth: 0.427, radius: 0.058, band: 0.05, thickness: 0.027 }, look.beech), 0.2135),
    sheet({ width: 0.418, depth: 0.385, radius: 0.037, lift: 0.0275 }),
    frame({ width: 0.422, depth: 0.389, radius: 0.039, band: 0.006, thickness: 0.004, lift: 0.0255 }, look.caneSpline),
  )

  const back = new THREE.Group()
  back.add(
    curved(frame({ width: 0.48, depth: 0.285, radius: 0.05, band: 0.045, thickness: 0.021 }, look.beech)),
    curved(sheet({ width: 0.436, depth: 0.241, radius: 0.028, lift: 0.0215 })),
    curved(frame({ width: 0.44, depth: 0.245, radius: 0.03, band: 0.006, thickness: 0.004, lift: 0.0195 }, look.caneSpline)),
  )

  return about(named('Cesca chair 46×57', [
    tube([...side(-1), ...side(1).reverse()], TUBE, look.chrome, 0.07),
    place(new THREE.Mesh(cap, look.chrome), [-GAUGE, 0.68, -0.252], [-LEAN, 0, 0]),
    place(new THREE.Mesh(cap, look.chrome), [GAUGE, 0.68, -0.252], [-LEAN, 0, 0]),
    place(seat, [0, 0.4355, 0.0715]),
    place(back, [0, 0.6766, -0.2637], [Math.PI / 2 - LEAN, 0, 0]),
  ]), {
    heldBy: 'floor',
    kind: 'Seating',
    note: 'Cantilevered chromed steel tube with a cane seat and back in beech frames.',
    facts: { Maker: 'Knoll', Designer: 'Marcel Breuer, 1928' },
    links: { Knoll: 'https://knoll.com/design-plan/product/cesca' },
  })
}

function frame({ width, depth, radius, band, thickness, lift = 0 }: Panel & { band: number; thickness: number }, material: THREE.Material) {
  const path = outline(width - band, depth - band, radius - band / 2).getSpacedPoints(240).slice(0, -1)
  const section = outline(band, thickness, Math.min(0.006, thickness / 2)).getPoints(3).slice(0, -1)
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  path.forEach((point, step) => {
    const before = path.at(step - 1)!
    const after = path[(step + 1) % path.length]
    const outward = new THREE.Vector2(after.y - before.y, before.x - after.x).normalize()

    section.forEach((spot, corner) => {
      positions.push(point.x + outward.x * spot.x, lift + thickness / 2 + spot.y, -(point.y + outward.y * spot.x))
      uvs.push(step * 0.006, corner * 0.006)

      const next = (step + 1) % path.length
      const turn = (corner + 1) % section.length
      const at = (index: number, offset: number) => index * section.length + offset
      indices.push(at(step, corner), at(next, corner), at(step, turn), at(next, corner), at(next, turn), at(step, turn))
    })
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, material)
}

function sheet({ width, depth, radius, lift = 0 }: Panel) {
  const geometry = new THREE.PlaneGeometry(width, depth, 64, 36)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, lift, 0)

  const position = geometry.attributes.position
  const uv = geometry.attributes.uv
  const inner = new THREE.Vector2(width / 2 - radius, depth / 2 - radius)
  const point = new THREE.Vector2()
  const core = new THREE.Vector2()

  for (let index = 0; index < position.count; index++) {
    point.set(position.getX(index), position.getZ(index))
    core.copy(point).clamp(inner.clone().negate(), inner)
    if (point.distanceTo(core) > radius) point.sub(core).setLength(radius).add(core)
    position.setX(index, point.x)
    position.setZ(index, point.y)
    uv.setXY(index, point.x, point.y)
  }

  return new THREE.Mesh(geometry, look.canework)
}

function rolled(mesh: THREE.Mesh, front: number) {
  const position = mesh.geometry.attributes.position

  for (let index = 0; index < position.count; index++) {
    const reach = THREE.MathUtils.smoothstep(position.getZ(index), front - 0.09, front - 0.05)
    if (position.getY(index) < 0.012) position.setY(index, position.getY(index) - 0.012 * reach)
  }

  mesh.geometry.computeVertexNormals()
  return mesh
}

function curved(mesh: THREE.Mesh) {
  const position = mesh.geometry.attributes.position

  for (let index = 0; index < position.count; index++) {
    const angle = position.getX(index) / CURVE
    const reach = CURVE - position.getY(index)
    position.setX(index, reach * Math.sin(angle))
    position.setY(index, CURVE - reach * Math.cos(angle))
  }

  mesh.geometry.computeVertexNormals()
  return mesh
}
