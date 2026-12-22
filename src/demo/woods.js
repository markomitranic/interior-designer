import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bough, boughShape, leafCluster, leafShape, treeline } from './textures.js'

const UP = new THREE.Vector3(0, 1, 0)
const FAR = 85

const BROADLEAF = ['#75874c', '#6b8047', '#808d52', '#667a45', '#8a9156']
const SPRUCE = ['#4b5f45', '#53664a', '#445a42']
const LINDEN = '#74894a'
const BARK = '#625c54'

const leaf = leafCluster(101)
const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
const core = new THREE.MeshStandardMaterial({ map: leaf, vertexColors: true, roughness: 1 })

const foliage = (map, alphaMap) => new THREE.MeshStandardMaterial({ map, alphaMap, alphaTest: 0.42, vertexColors: true, roughness: 1 })

const leafy = foliage(leaf, leafShape(101))
const needled = foliage(bough(103), boughShape(103))

const anywhere = next => new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize()

export function tinted(shape, color) {
  const geometry = shape.index ? shape.toNonIndexed() : shape
  const tint = new THREE.Color(color)
  const colors = new Float32Array(geometry.attributes.position.count * 3)
  for (let index = 0; index < colors.length; index += 3) tint.toArray(colors, index)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function cards() {
  const position = []
  const normal = []
  const uv = []
  const color = []
  const index = []

  return {
    add({ at, across, along, light, tint }) {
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

    mesh(material) {
      if (!index.length) return null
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

export function planting(next, ground) {
  const leaves = cards()
  const boughs = cards()
  const trunks = []
  const cores = []
  const shades = []

  const shade = (x, z, width, depth = width, turn = 0) => shades.push({ x, z, width, depth, turn })

  function trunk([x, z], height, girth) {
    trunks.push(tinted(new THREE.CylinderGeometry(girth * 0.45, girth, height, 7, 1, true).translate(x, ground + height / 2, z), BARK))
  }

  function spray({ at, facing, light, size, tint }) {
    const across = anywhere(next).cross(facing).normalize()
    const along = facing.clone().cross(across)
    leaves.add({ at, across: across.multiplyScalar(size), along: along.multiplyScalar(size), light, tint })
  }

  function crown(centre, [width, height], tone, { lobes, dense }) {
    const radii = new THREE.Vector3(width, height, width)

    for (let lobe = 0; lobe < lobes; lobe++) {
      const turn = lobe * 2.4 + next()
      const rise = lobes === 1 ? 0 : 1 - (lobe + 0.5) / lobes * 1.7
      const flat = Math.sqrt(1 - rise * rise)
      const reach = lobes === 1 ? 1 : 0.5 + next() * 0.12
      const middle = new THREE.Vector3(Math.cos(turn) * flat, rise, Math.sin(turn) * flat).multiply(radii).multiplyScalar(lobes === 1 ? 0 : 0.52).add(centre)
      const size = radii.clone().multiplyScalar(reach)

      cores.push(tinted(new THREE.IcosahedronGeometry(0.74, 1).scale(size.x, size.y, size.z).translate(middle.x, middle.y, middle.z), new THREE.Color(tone).multiplyScalar(0.55)))

      for (let leaf = 0; leaf < dense; leaf++) {
        const direction = anywhere(next)
        const at = direction.clone().multiply(size).multiplyScalar(0.84 + next() * 0.26).add(middle)
        const outward = at.clone().sub(centre).divide(radii)
        const light = outward.clone().normalize().add(direction).addScaledVector(UP, 0.55).normalize()
        const open = THREE.MathUtils.smoothstep(outward.y * 0.7 + outward.length() * 0.6, -0.5, 1.1)
        const tint = new THREE.Color(tone).offsetHSL((next() - 0.5) * 0.02, 0, (next() - 0.5) * 0.05).multiplyScalar(0.72 + open * 0.55)
        spray({ at, facing: direction.add(anywhere(next).multiplyScalar(0.5)).normalize(), light, size: Math.max(size.x, size.y) * (0.64 + next() * 0.32), tint })
      }
    }
  }

  function spruce([x, z], tall) {
    const tone = SPRUCE[Math.floor(next() * SPRUCE.length)]
    const wide = tall * 0.24
    const tiers = Math.hypot(x, z) > FAR ? 9 : 14
    trunk([x, z], tall * 0.85, 0.2)
    cores.push(tinted(new THREE.ConeGeometry(wide * 0.42, tall * 0.84, 8, 1, true).translate(x, ground + tall * 0.54, z), new THREE.Color(tone).multiplyScalar(0.3)))

    for (let tier = 0; tier < tiers; tier++) {
      const share = tier / (tiers - 1)
      const reach = wide * (1.04 - share * 0.94) * (0.85 + next() * 0.3)
      const round = Math.max(5, Math.round(7 + reach * 3))

      for (let index = 0; index < round; index++) {
        const angle = (index / round) * Math.PI * 2 + next() * 0.7
        const out = new THREE.Vector3(Math.cos(angle), -0.3 - next() * 0.3 + share * 0.5, Math.sin(angle)).normalize()
        const side = new THREE.Vector3(Math.sin(angle), (next() - 0.5) * 2.2, -Math.cos(angle)).normalize()
        const at = new THREE.Vector3(x, ground + tall * (0.1 + share * 0.86), z).addScaledVector(out, reach / 2)
        const light = new THREE.Vector3(Math.cos(angle), 0.55, Math.sin(angle)).normalize()
        const tint = new THREE.Color(tone).offsetHSL(0, 0, (next() - 0.5) * 0.05).multiplyScalar(0.8 + share * 0.5)
        boughs.add({ at, across: out.multiplyScalar(reach), along: side.multiplyScalar(reach * 0.75), light, tint })
      }
    }

    shade(x, z, wide * 3.2)
  }

  function broadleaf([x, z], tall, tone = BROADLEAF[Math.floor(next() * BROADLEAF.length)]) {
    const far = Math.hypot(x, z) > FAR
    const wide = tall * (0.32 + next() * 0.08)
    const high = tall * 0.4
    trunk([x, z], tall * 0.6, tall * 0.026)
    crown(new THREE.Vector3(x, ground + tall - high, z), [wide, high], tone, far ? { lobes: 5, dense: 22 } : { lobes: 9, dense: 40 })
    shade(x, z, wide * 3.2)
  }

  function linden([x, z], tall) {
    const wide = tall * 0.3
    const high = tall * 0.36
    trunk([x, z], tall * 0.62, 0.2)
    crown(new THREE.Vector3(x, ground + tall - high, z), [wide, high], LINDEN, { lobes: 11, dense: 52 })
    shade(x, z, wide * 3.2)
  }

  function thicket([x, z], width, height, tone = BROADLEAF[Math.floor(next() * BROADLEAF.length)]) {
    crown(new THREE.Vector3(x, ground + height * 0.42, z), [width / 2, height * 0.58], tone, { lobes: 1, dense: 34 })
    shade(x, z, width * 1.7)
  }

  function clipped([fromX, fromZ], [toX, toZ], height, tone = '#6d7f45') {
    const run = new THREE.Vector3(toX - fromX, 0, toZ - fromZ)
    const length = run.length()
    const middle = [(fromX + toX) / 2, (fromZ + toZ) / 2]
    const turn = -Math.atan2(run.z, run.x)
    const thick = 0.7
    run.normalize()
    const side = new THREE.Vector3(-run.z, 0, run.x)

    const core = new THREE.BoxGeometry(length, height, thick - 0.1)
    for (let corner = 0; corner < core.attributes.uv.count; corner++) core.attributes.uv.setXY(corner, core.attributes.uv.getX(corner) * length, core.attributes.uv.getY(corner) * height)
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
    meshes() {
      return [
        new THREE.Mesh(mergeGeometries(trunks), plain),
        new THREE.Mesh(mergeGeometries(cores), core),
        leaves.mesh(leafy),
        boughs.mesh(needled),
      ].filter(Boolean)
    },
  }
}

const RIDGES = [
  { radius: 345, height: 34, seed: 5, repeat: 7, tone: '#707f5c' },
  { radius: 262, height: 25, seed: 7, repeat: 8, tone: '#74845a' },
  { radius: 188, height: 17, seed: 9, repeat: 8, tone: '#778755' },
]

export function ridges(ground) {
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
