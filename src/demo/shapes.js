import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

export function block([width, height, depth], [x, bottom, z], material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material)
  mesh.position.set(x, bottom + height / 2, z)
  return mesh
}

export function soft([width, height, depth], [x, bottom, z], material, radius = 0.04) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 4, radius), material)
  mesh.position.set(x, bottom + height / 2, z)
  return mesh
}

export function rod(length, radius, [x, bottom, z], material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), material)
  mesh.position.set(x, bottom + length / 2, z)
  return mesh
}

export function padded([width, height, depth], material, { radius = 0.04, puff = 0, bend = 0 } = {}) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 24, 12, 24)
  const half = new THREE.Vector3(width, height, depth).multiplyScalar(0.5)
  const inner = half.clone().subScalar(radius).max(new THREE.Vector3())
  const point = new THREE.Vector3()
  const core = new THREE.Vector3()
  const position = geometry.attributes.position

  const spread = (t, size) => Math.sign(t) * (Math.abs(t) <= 0.5 ? Math.abs(t) * 2 * size : size + (Math.abs(t) * 2 - 1) * radius)

  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index).multiplyScalar(2)
    point.set(spread(point.x, inner.x), spread(point.y, inner.y), spread(point.z, inner.z))
    core.copy(point).clamp(inner.clone().negate(), inner)
    point.sub(core).setLength(radius).add(core)

    const across = point.x / half.x
    const along = point.z / half.z
    const swell = Math.max(0, 1 - across * across) * Math.max(0, 1 - along * along)
    point.y += puff * swell * Math.max(0, point.y / half.y) + bend * across * across
    position.setXYZ(index, point.x, point.y, point.z)
  }

  return new THREE.Mesh(toCreasedNormals(geometry, Math.PI / 3), material)
}

export function tube(points, radius, material, bend = 0.06) {
  const corners = points.map(point => new THREE.Vector3(...point))
  const path = new THREE.CurvePath()
  let from = corners[0]

  for (let index = 1; index < corners.length - 1; index++) {
    const corner = corners[index]
    const before = corner.clone().sub(corners[index - 1])
    const after = corners[index + 1].clone().sub(corner)
    const round = Math.min(bend, before.length() / 2, after.length() / 2)
    const enter = corner.clone().addScaledVector(before.normalize(), -round)
    const leave = corner.clone().addScaledVector(after.normalize(), round)

    path.add(new THREE.LineCurve3(from, enter))
    path.add(new THREE.QuadraticBezierCurve3(enter, corner, leave))
    from = leave
  }

  path.add(new THREE.LineCurve3(from, corners.at(-1)))
  return new THREE.Mesh(new THREE.TubeGeometry(path, Math.ceil(path.getLength() / 0.008), radius, 12), material)
}

export function swept(points, radius, material, segments = 96) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)))
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 10), material)
}

export function profile(points, thickness, material) {
  const curve = new THREE.CatmullRomCurve3(points.map(([u, v]) => new THREE.Vector3(u, v, 0)), true, 'centripetal')
  const shape = new THREE.Shape(curve.getPoints(64).map(point => new THREE.Vector2(point.x, point.y)))
  const bevel = Math.min(0.003, thickness / 4)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1 })
  geometry.translate(0, 0, bevel - thickness / 2)
  geometry.rotateY(-Math.PI / 2)
  return new THREE.Mesh(geometry, material)
}

export function lathe(profile, material, segments = 48) {
  return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), segments), material)
}

export function outline(width, depth, radius) {
  const shape = new THREE.Shape()
  const x = width / 2 - radius
  const y = depth / 2 - radius

  shape.moveTo(-x, -depth / 2)
  shape.lineTo(x, -depth / 2)
  shape.absarc(x, -y, radius, -Math.PI / 2, 0)
  shape.lineTo(width / 2, y)
  shape.absarc(x, y, radius, 0, Math.PI / 2)
  shape.lineTo(-x, depth / 2)
  shape.absarc(-x, y, radius, Math.PI / 2, Math.PI)
  shape.lineTo(-width / 2, -y)
  shape.absarc(-x, -y, radius, Math.PI, Math.PI * 1.5)
  return shape
}

export function slab(shape, thickness, material, bevel = 0.003) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, bevel, 0)
  return new THREE.Mesh(geometry, material)
}

export function place(object, [x, y, z], [turnX = 0, turnY = 0, turnZ = 0] = []) {
  object.position.set(x, y, z)
  object.rotation.set(turnX, turnY, turnZ)
  return object
}

export function named(name, parts, [x, z] = [0, 0], turn = 0) {
  const group = new THREE.Group()
  group.name = name
  group.add(...parts)
  group.position.set(x, 0, z)
  group.rotation.y = turn
  return group
}

export function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}
