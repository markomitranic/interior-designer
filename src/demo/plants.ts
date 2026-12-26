import * as THREE from 'three'
import * as look from './materials.ts'
import { about, named, random, scatter, type Next, type Spot } from './shapes.ts'
import { trees } from './trees.ts'

interface Shrub {
  width: number
  height: number
  base: THREE.Material
  tones: string[]
  leaf: THREE.BufferGeometry
  density: number
  blooms?: { count: number; size: number; floret: number; florets: number; tones: string[] }
  seed: number
}

type Bump = (direction: THREE.Vector3) => number

const FACING = new THREE.Vector3(0, 0, 1)

export function birch(name: string, tall: number, variant: number) {
  return about(named(name, trees([{ kind: 'birch', tall, variant }])), { heldBy: 'floor', kind: 'Trees' })
}

export function appleTree(name: string, seed: number) {
  const tall = 3.4
  const [wood, leaves] = trees([{ kind: 'apple', tall }])
  const { attributes: { position } } = leaves.geometry
  const index = leaves.geometry.index!

  const onTwig = (next: Next) => {
    const corner = Math.floor(next() * index.count / 3) * 3
    const spot = new THREE.Vector3()
    for (let side = 0; side < 3; side++) spot.add(new THREE.Vector3().fromBufferAttribute(position, index.getX(corner + side)))
    return spot.y / 3 < 0.35 ? null : { position: spot.multiplyScalar(tall / 3).setY(spot.y - 0.05) }
  }

  return about(named(name, [wood, leaves, scatter(new THREE.SphereGeometry(0.036, 12, 10), look.ingridMarie, 110, onTwig, seed)]), { heldBy: 'floor', kind: 'Trees' })
}

function lumps(seed: number): Bump {
  const phase = random(seed)() * 100
  return direction => 0.86 + 0.1 * Math.abs(Math.sin(direction.x * 4.3 + direction.y * 5.1 + direction.z * 3.7 + phase)) + 0.06 * Math.sin(direction.x * 11.9 + direction.y * 9.3 + direction.z * 13.1 + phase)
}

function body(radii: THREE.Vector3, bump: Bump, material: THREE.Material) {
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

function onSkin(next: Next, centre: THREE.Vector3, radii: THREE.Vector3, bump: Bump, lift = 0) {
  const direction = new THREE.Vector3(next() - 0.5, next() - 0.5 + lift, next() - 0.5).normalize()
  const out = bump(direction) * (0.97 + next() * 0.08)
  const position = direction.clone().multiply(radii).multiplyScalar(out).add(centre)
  const facing = direction.clone().add(new THREE.Vector3(next() - 0.5, next() - 0.3, next() - 0.5).multiplyScalar(0.9)).normalize()
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(FACING, facing))
  return { position, turn, direction }
}

function area({ x, y, z }: THREE.Vector3) {
  const p = 1.6
  return 4 * Math.PI * Math.pow((Math.pow(x * y, p) + Math.pow(x * z, p) + Math.pow(y * z, p)) / 3, 1 / p)
}

function shrub(name: string, { width, height, base, tones, leaf, density, blooms, seed }: Shrub) {
  const next = random(seed)
  const radii = new THREE.Vector3(width / 2, height / 2, width / 2 * (0.85 + next() * 0.3))
  const centre = new THREE.Vector3(0, height * 0.42, 0)
  const bump = lumps(seed)
  const below = (spot: Spot) => spot.position.y < 0.03 ? null : spot

  const parts = [
    body(radii, bump, base).translateY(centre.y),
    scatter(leaf, tones, Math.round(area(radii) * density), next => below(onSkin(next, centre, radii, bump, 0.15)), seed + 1),
  ]

  if (blooms) {
    const heads = Array.from({ length: blooms.count }, () => onSkin(next, centre, radii, bump, 0.6)).filter(head => head.direction.y > 0.05)
    const floret = new THREE.CircleGeometry(blooms.floret, 4)
    const onHead = (next: Next) => {
      const head = heads[Math.floor(next() * heads.length)]
      const direction = new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize()
      if (direction.dot(head.direction) < -0.2) return null
      const position = direction.clone().multiplyScalar(blooms.size * (0.9 + next() * 0.15)).add(head.position).addScaledVector(head.direction, blooms.size * 0.4)
      return { position, turn: new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(FACING, direction)) }
    }
    parts.push(scatter(floret, blooms.tones, heads.length * blooms.florets, onHead, seed + 2))
  }

  const plant = new THREE.Group().add(...parts)
  plant.rotation.y = next() * Math.PI * 2
  return about(named(name, [plant]), { heldBy: 'floor', kind: 'Planting' })
}

export function annabelle(name: string, seed: number) {
  return shrub(name, {
    width: 1.15,
    height: 1.0,
    base: look.leafBase('#4d6a35', seed),
    tones: look.hydrangeaTones,
    leaf: new THREE.CircleGeometry(0.06, 7).scale(0.7, 1, 1),
    density: 420,
    blooms: { count: 16, size: 0.1, floret: 0.016, florets: 190, tones: look.annabelleTones },
    seed,
  })
}

export function rhododendron(name: string, seed: number) {
  return shrub(name, {
    width: 1.7,
    height: 1.45,
    base: look.leafBase('#2c4326', seed),
    tones: look.rhododendronTones,
    leaf: new THREE.CircleGeometry(0.06, 8).scale(0.4, 1.25, 1),
    density: 380,
    seed,
  })
}

export function boxBall(name: string, size: number, seed: number) {
  return shrub(name, {
    width: size,
    height: size * 0.92,
    base: look.leafBase('#38502a', seed),
    tones: look.boxTones,
    leaf: new THREE.CircleGeometry(0.013, 6).scale(0.7, 1, 1),
    density: 5200,
    seed,
  })
}

export function fountainGrass(name: string, seed: number) {
  const length = 0.62
  const blade = new THREE.PlaneGeometry(0.009, length, 1, 8).translate(0, length / 2, 0)
  const position = blade.attributes.position
  for (let index = 0; index < position.count; index++) {
    const along = position.getY(index) / length
    position.setZ(index, 0.22 * along * along)
    position.setX(index, position.getX(index) * (1 - along * 0.8))
  }
  blade.computeVertexNormals()

  const tips: Spot[] = []
  const blades = scatter(blade, look.grassTones, 220, next => {
    const turn = new THREE.Euler(0.05 + next() * 0.55, next() * Math.PI * 2, 0, 'YXZ')
    const scale = 0.75 + next() * 0.4
    if (tips.length < 46 && next() < 0.3) tips.push({ position: new THREE.Vector3(0, length * 0.86, 0.17).multiplyScalar(scale).applyEuler(turn), turn: new THREE.Euler(turn.x + 0.55, turn.y, 0, 'YXZ'), scale })
    return { position: new THREE.Vector3((next() - 0.5) * 0.14, 0, (next() - 0.5) * 0.14), turn, scale }
  }, seed)

  let plume = 0
  const plumes = scatter(new THREE.CapsuleGeometry(0.016, 0.11, 3, 8).translate(0, 0.07, 0), look.plumeTones, tips.length, () => tips[plume++], seed + 1)

  return about(named(name, [blades, plumes]), { heldBy: 'floor', kind: 'Planting' })
}
