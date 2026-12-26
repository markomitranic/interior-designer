import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SPECIES, trees, type Kind, type Tree } from './trees.ts'
import { photo, treeline } from './textures.ts'
import type { Next } from './shapes.ts'

const UP = new THREE.Vector3(0, 1, 0)
const NEAR = 45
const BUSHES = ['#5b7040', '#647843', '#556b3e', '#6d7c48']

const cluster = await photo('leaves-cluster.webp')
const leafy = new THREE.MeshStandardMaterial({ map: cluster, alphaTest: 0.42, vertexColors: true, roughness: 1 })
const core = new THREE.MeshStandardMaterial({ map: cluster, vertexColors: true, roughness: 1 })

const anywhere = (next: Next) => new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize()

export function tinted(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const geometry = shape.index ? shape.toNonIndexed() : shape
  const tint = new THREE.Color(color)
  const colors = new Float32Array(geometry.attributes.position.count * 3)
  for (let index = 0; index < colors.length; index += 3) tint.toArray(colors, index)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

interface Card {
  at: THREE.Vector3
  across: THREE.Vector3
  along: THREE.Vector3
  light: THREE.Vector3
  tint: THREE.Color
}

function cards() {
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const color: number[] = []
  const index: number[] = []

  return {
    add({ at, across, along, light, tint }: Card) {
      const first = position.length / 3
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        position.push(
          at.x + across.x * (u - 0.5) + along.x * (v - 0.5),
          at.y + across.y * (u - 0.5) + along.y * (v - 0.5),
          at.z + across.z * (u - 0.5) + along.z * (v - 0.5),
        )
        normal.push(light.x, light.y, light.z)
        uv.push(u, v)
        color.push(tint.r, tint.g, tint.b)
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3)
      index.push(first, first + 2, first + 1, first, first + 3, first + 2)
    },

    mesh(material: THREE.Material) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
      geometry.setIndex(index)
      return new THREE.Mesh(geometry, material)
    },
  }
}

export function planting(next: Next, ground: number) {
  const leaves = cards()
  const cores: THREE.BufferGeometry[] = []
  const shades: { x: number; z: number; width: number; depth: number; turn: number }[] = []
  const planted: Tree[] = []

  const oneOf = (list: string[]) => list[Math.floor(next() * list.length)]
  const shade = (x: number, z: number, width: number, depth = width, turn = 0) => shades.push({ x, z, width, depth, turn })

  function plant(kind: Kind, [x, z]: [number, number], tall: number, crown: number, slim = 1) {
    const { variants, tones } = SPECIES[kind]
    const detail = kind !== 'spruce' && Math.hypot(x, z) < NEAR ? 'near' : 'far'
    planted.push({ kind, variant: Math.floor(next() * variants), detail, at: [x, ground, z], tall, slim, turn: next() * Math.PI * 2, tone: oneOf(tones) })
    shade(x, z, tall * crown * slim * 1.2)
  }

  const spruce = (spot: [number, number], tall: number) => plant('spruce', spot, tall, 0.7)
  const linden = (spot: [number, number], tall: number) => plant('linden', spot, tall, 1.1, 0.75)

  function broadleaf(spot: [number, number], tall: number) {
    const kind = next()
    if (kind < 0.2) plant('birch', spot, tall, 0.5)
    else if (kind < 0.55) plant('linden', spot, tall, 1.1, 0.85)
    else plant('oak', spot, tall, 0.95)
  }

  function spray({ at, facing, light, size, tint }: { at: THREE.Vector3; facing: THREE.Vector3; light: THREE.Vector3; size: number; tint: THREE.Color }) {
    const across = anywhere(next).cross(facing).normalize()
    const along = facing.clone().cross(across)
    leaves.add({ at, across: across.multiplyScalar(size), along: along.multiplyScalar(size), light, tint })
  }

  function thicket([x, z]: [number, number], width: number, height: number) {
    const tone = oneOf(BUSHES)
    const size = new THREE.Vector3(width / 2, height * 0.58, width / 2)
    const centre = new THREE.Vector3(x, ground + height * 0.36, z)

    cores.push(tinted(new THREE.IcosahedronGeometry(0.74, 1).scale(size.x, size.y, size.z).translate(centre.x, centre.y, centre.z), new THREE.Color(tone).multiplyScalar(0.55)))

    const dense = Math.hypot(x, z) < NEAR ? 110 : 45
    for (let leaf = 0; leaf < dense; leaf++) {
      const direction = anywhere(next)
      const reach = 0.84 + next() * 0.26
      const light = direction.clone().addScaledVector(UP, 0.3).normalize()
      const open = THREE.MathUtils.smoothstep((direction.y * 0.7 + 0.6) * reach, -0.5, 1.1)
      const tint = new THREE.Color(tone).offsetHSL((next() - 0.5) * 0.02, 0, (next() - 0.5) * 0.05).multiplyScalar(0.72 + open * 0.55)
      const at = direction.clone().multiply(size).multiplyScalar(reach)
      if (at.y < 0) at.multiply(new THREE.Vector3(1.15, 0.6, 1.15))
      at.add(centre)
      spray({ at, facing: direction.add(anywhere(next).multiplyScalar(0.5)).normalize(), light, size: Math.max(size.x, size.y) * (0.5 + next() * 0.28), tint })
    }

    shade(x, z, width * 1.7)
  }

  function clipped([fromX, fromZ]: [number, number], [toX, toZ]: [number, number], height: number, tone = '#587038') {
    const run = new THREE.Vector3(toX - fromX, 0, toZ - fromZ)
    const length = run.length()
    const middle: [number, number] = [(fromX + toX) / 2, (fromZ + toZ) / 2]
    const turn = -Math.atan2(run.z, run.x)
    const thick = 0.7
    run.normalize()
    const side = new THREE.Vector3(-run.z, 0, run.x)

    const core = new THREE.BoxGeometry(length, height, thick - 0.1)
    for (let corner = 0; corner < core.attributes.uv.count; corner++) core.attributes.uv.setXY(corner, core.attributes.uv.getX(corner) * length * 1.6, core.attributes.uv.getY(corner) * height * 1.6)
    cores.push(tinted(core.rotateY(turn).translate(middle[0], ground + height / 2 - 0.05, middle[1]), new THREE.Color(tone).multiplyScalar(0.8)))

    for (let index = 0; index < length * 9; index++) {
      const face = [side, side.clone().negate(), UP][Math.floor(next() * 3)]
      const at = new THREE.Vector3(fromX, ground, fromZ).addScaledVector(run, next() * length)
      if (face === UP) at.addScaledVector(side, (next() - 0.5) * thick).setY(ground + height - 0.06)
      else at.addScaledVector(face, thick / 2 - 0.06).setY(ground + 0.1 + next() * (height - 0.25))
      const up = (at.y - ground) / height
      const tint = new THREE.Color(tone).offsetHSL(0, 0, (next() - 0.5) * 0.05).multiplyScalar(0.65 + up * 0.5)
      spray({ at, facing: face.clone().add(anywhere(next).multiplyScalar(0.35)).normalize(), light: face.clone().addScaledVector(UP, 0.4).normalize(), size: 0.6 + next() * 0.25, tint })
    }

    shade(...middle, length + 1.4, 2.6, turn)
  }

  return {
    ground,
    broadleaf,
    linden,
    spruce,
    thicket,
    clipped,
    shade,
    shades,
    planted,
    meshes: () => [new THREE.Mesh(mergeGeometries(cores), core), leaves.mesh(leafy), ...trees(planted)],
  }
}

const RIDGES = [
  { radius: 345, height: 34, seed: 5, repeat: 7, tone: '#707f5c' },
  { radius: 262, height: 25, seed: 7, repeat: 8, tone: '#74845a' },
  { radius: 188, height: 17, seed: 9, repeat: 8, tone: '#778755' },
]

export function ridges(ground: number) {
  return RIDGES.map(({ radius, height, seed, repeat, tone }) => {
    const ring = new THREE.CylinderGeometry(radius, radius, height, 180, 1, true).translate(0, ground + height / 2 - 0.6, 0).scale(-1, 1, 1)
    const { position, normal, uv } = ring.attributes

    for (let index = 0; index < position.count; index++) {
      const angle = uv.getX(index) * Math.PI * 2
      const wander = 1 + 0.07 * Math.sin(angle * 5 + seed) + 0.04 * Math.sin(angle * 11 + seed * 2)
      position.setX(index, position.getX(index) * wander)
      position.setZ(index, position.getZ(index) * wander)
      normal.setXYZ(index, 0, 1, 0)
      uv.setX(index, uv.getX(index) * repeat)
    }

    const [map, alphaMap] = treeline(seed)
    const mesh = new THREE.Mesh(ring, new THREE.MeshStandardMaterial({ map, alphaMap, alphaTest: 0.45, color: tone, roughness: 1 }))
    mesh.name = `Woods on the horizon – ${radius} m`
    return mesh
  })
}
