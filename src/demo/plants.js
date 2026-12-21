import * as THREE from 'three'
import * as look from './materials.js'
import { insideBall, named, random, scatter, swept, tumble } from './shapes.js'

const FACING = new THREE.Vector3(0, 0, 1)

function grounded(group, ground) {
  group.position.y = ground
  return group
}

function broadleaf(name, [x, z], { height, spread, seed, bark, tones, leaf, density, limbs, forkAt, climb, rise, leader, girth, fruit }, ground) {
  const next = random(seed)
  const top = new THREE.Vector3(0, height, 0)

  const branches = Array.from({ length: limbs }, (_, index) => {
    const angle = index * 2.3 + next() * 0.5
    const start = height * (forkAt + index * climb)
    const reach = spread * (0.35 + next() * 0.25)
    const tip = new THREE.Vector3(Math.cos(angle) * reach, start + rise + next() * 0.5, Math.sin(angle) * reach)
    return { tip, points: [[0, start, 0], [tip.x * 0.4, start + rise / 2, tip.z * 0.4], [tip.x, tip.y, tip.z]] }
  })

  const clusters = [...(leader ? [top] : []), ...branches.map(branch => branch.tip)]
  const inCrown = next => ({ position: insideBall(next, clusters[Math.floor(next() * clusters.length)], [spread * 0.4, 0.6, spread * 0.4]), turn: tumble(next) })
  const tall = leader ? height : height * forkAt + 0.15

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(leader ? 0.04 : girth * 0.7, girth, tall, 20), bark)
  trunk.position.y = tall / 2

  const parts = [
    trunk,
    ...branches.map(branch => swept(branch.points, leader ? 0.022 : girth * 0.45, bark, 24)),
    scatter(leaf, tones, Math.round(spread * spread * density), inCrown, seed + 1),
  ]

  if (fruit) {
    const outside = next => {
      const position = insideBall(next, clusters[Math.floor(next() * clusters.length)], [spread * 0.42, 0.5, spread * 0.42])
      return position.y < tall + 0.2 ? null : { position }
    }
    parts.push(scatter(new THREE.SphereGeometry(0.036, 10, 8), fruit, 90, outside, seed + 2))
  }

  return grounded(named(name, parts, [x, z]), ground)
}

export function birch(name, at, height, spread, seed, ground) {
  return broadleaf(name, at, {
    height, spread, seed,
    bark: look.bark,
    tones: look.birchTones,
    leaf: new THREE.CircleGeometry(0.032, 5).scale(0.65, 1, 1),
    density: 8000,
    limbs: 7,
    forkAt: 0.45,
    climb: 0.06,
    rise: 0.5,
    leader: true,
    girth: height * 0.025,
  }, ground)
}

export function appleTree(name, at, seed, ground) {
  return broadleaf(name, at, {
    height: 3.4,
    spread: 2.1,
    seed,
    bark: look.appleBark,
    tones: look.appleLeafTones,
    leaf: new THREE.CircleGeometry(0.036, 6).scale(0.62, 1, 1),
    density: 6500,
    limbs: 6,
    forkAt: 0.3,
    climb: 0.035,
    rise: 0.9,
    leader: false,
    girth: 0.1,
    fruit: look.ingridMarie,
  }, ground)
}

function lumps(seed) {
  const phase = random(seed)() * 100
  return direction => 0.86 + 0.1 * Math.abs(Math.sin(direction.x * 4.3 + direction.y * 5.1 + direction.z * 3.7 + phase)) + 0.06 * Math.sin(direction.x * 11.9 + direction.y * 9.3 + direction.z * 13.1 + phase)
}

function body(radii, bump, material) {
  const geometry = new THREE.IcosahedronGeometry(1, 4)
  const position = geometry.attributes.position
  const direction = new THREE.Vector3()

  for (let index = 0; index < position.count; index++) {
    direction.fromBufferAttribute(position, index)
    const scale = bump(direction) * 0.94
    position.setXYZ(index, direction.x * radii.x * scale, direction.y * radii.y * scale, direction.z * radii.z * scale)
  }

  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, material)
}

function onSkin(next, centre, radii, bump, lift = 0) {
  const direction = new THREE.Vector3(next() - 0.5, next() - 0.5 + lift, next() - 0.5).normalize()
  const out = bump(direction) * (0.97 + next() * 0.08)
  const position = direction.clone().multiply(radii).multiplyScalar(out).add(centre)
  const facing = direction.clone().add(new THREE.Vector3(next() - 0.5, next() - 0.3, next() - 0.5).multiplyScalar(0.9)).normalize()
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(FACING, facing))
  return { position, turn, direction }
}

function area({ x, y, z }) {
  const p = 1.6
  return 4 * Math.PI * Math.pow((Math.pow(x * y, p) + Math.pow(x * z, p) + Math.pow(y * z, p)) / 3, 1 / p)
}

function shrub(name, [x, z], { width, height, base, tones, leaf, density, blooms, seed }, ground) {
  const next = random(seed)
  const radii = new THREE.Vector3(width / 2, height / 2, width / 2 * (0.85 + next() * 0.3))
  const centre = new THREE.Vector3(0, height * 0.42, 0)
  const bump = lumps(seed)
  const below = spot => spot.position.y < 0.03 ? null : spot

  const parts = [
    body(radii, bump, base).translateY(centre.y),
    scatter(leaf, tones, Math.round(area(radii) * density), next => below(onSkin(next, centre, radii, bump, 0.15)), seed + 1),
  ]

  if (blooms) {
    const heads = Array.from({ length: blooms.count }, () => onSkin(next, centre, radii, bump, 0.6)).filter(head => head.direction.y > 0.05)
    const floret = new THREE.CircleGeometry(blooms.floret, 4)
    const onHead = next => {
      const head = heads[Math.floor(next() * heads.length)]
      const direction = new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize()
      if (direction.dot(head.direction) < -0.2) return null
      const position = direction.clone().multiplyScalar(blooms.size * (0.9 + next() * 0.15)).add(head.position).addScaledVector(head.direction, blooms.size * 0.4)
      return { position, turn: new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(FACING, direction)) }
    }
    parts.push(scatter(floret, blooms.tones, heads.length * blooms.florets, onHead, seed + 2))
  }

  return grounded(named(name, parts, [x, z], next() * Math.PI * 2), ground)
}

export function annabelle(name, at, seed, ground) {
  return shrub(name, at, {
    width: 1.15,
    height: 1.0,
    base: look.leafBase('#4d6a35', seed),
    tones: look.hydrangeaTones,
    leaf: new THREE.CircleGeometry(0.06, 7).scale(0.7, 1, 1),
    density: 420,
    blooms: { count: 16, size: 0.1, floret: 0.016, florets: 190, tones: look.annabelleTones },
    seed,
  }, ground)
}

export function rhododendron(name, at, seed, ground) {
  return shrub(name, at, {
    width: 1.7,
    height: 1.45,
    base: look.leafBase('#2c4326', seed),
    tones: look.rhododendronTones,
    leaf: new THREE.CircleGeometry(0.06, 8).scale(0.4, 1.25, 1),
    density: 380,
    seed,
  }, ground)
}

export function boxBall(name, at, size, seed, ground) {
  return shrub(name, at, {
    width: size,
    height: size * 0.92,
    base: look.leafBase('#38502a', seed),
    tones: look.boxTones,
    leaf: new THREE.CircleGeometry(0.013, 6).scale(0.7, 1, 1),
    density: 5200,
    seed,
  }, ground)
}

export function fountainGrass(name, [x, z], seed, ground) {
  const length = 0.62
  const blade = new THREE.PlaneGeometry(0.009, length, 1, 8).translate(0, length / 2, 0)
  const position = blade.attributes.position
  for (let index = 0; index < position.count; index++) {
    const along = position.getY(index) / length
    position.setZ(index, 0.22 * along * along)
    position.setX(index, position.getX(index) * (1 - along * 0.8))
  }
  blade.computeVertexNormals()

  const tips = []
  const blades = scatter(blade, look.grassTones, 220, next => {
    const turn = new THREE.Euler(0.05 + next() * 0.55, next() * Math.PI * 2, 0, 'YXZ')
    const scale = 0.75 + next() * 0.4
    if (tips.length < 46 && next() < 0.3) tips.push({ position: new THREE.Vector3(0, length * 0.86, 0.17).multiplyScalar(scale).applyEuler(turn), turn: new THREE.Euler(turn.x + 0.55, turn.y, 0, 'YXZ'), scale })
    return { position: new THREE.Vector3((next() - 0.5) * 0.14, 0, (next() - 0.5) * 0.14), turn, scale }
  }, seed)

  let plume = 0
  const plumes = scatter(new THREE.CapsuleGeometry(0.016, 0.11, 3, 8).translate(0, 0.07, 0), look.plumeTones, tips.length, () => tips[plume++], seed + 1)

  return grounded(named(name, [blades, plumes], [x, z]), ground)
}
