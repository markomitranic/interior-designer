import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { bough, leafCluster, photo } from './textures.js'
import { random } from './shapes.js'
import { STREET } from './street.js'

const HORIZON = 420
const HAZE = new THREE.Color('#c3cfdc')

const skyPhoto = await photo('sky-partly-cloudy.webp')
skyPhoto.wrapS = THREE.ClampToEdgeWrapping
skyPhoto.repeat.setScalar(1)

const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })

const haze = (color, distance) => new THREE.Color(color).lerp(HAZE, Math.min(0.6, Math.max(0, (distance - 20) / 160)))

function hazed(shape, color, distance) {
  const geometry = shape.index ? shape.toNonIndexed() : shape
  const tint = haze(color, distance)
  const colors = new Float32Array(geometry.attributes.position.count * 3)
  for (let index = 0; index < colors.length; index += 3) tint.toArray(colors, index)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function sky() {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(HORIZON, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: skyPhoto, side: THREE.BackSide, fog: false, depthWrite: false }),
  )
  dome.name = 'Sky – partly cloudy'
  dome.rotation.y = 2.9
  dome.renderOrder = -1
  return dome
}

const CROPS = ['#7c8a55', '#869459', '#97995f', '#6f7f4a', '#a9a36c', '#7a8650', '#8e9a62']

function fields(ground) {
  const land = new THREE.RingGeometry(0.1, HORIZON, 180, 90).rotateX(-Math.PI / 2)
  const position = land.attributes.position
  const colors = new Float32Array(position.count * 3)
  const tint = new THREE.Color()

  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const z = position.getZ(index)
    const wobble = Math.sin(x * 0.013 + z * 0.021) * 18
    const field = Math.abs(Math.floor((x + wobble) / 70) * 7 + Math.floor((z - wobble) / 48) * 13) % CROPS.length
    const furrows = 1 + 0.04 * Math.sin((x + z * 0.3) * 1.4)
    tint.set(CROPS[field]).multiplyScalar(furrows).lerp(HAZE, Math.min(0.65, Math.max(0, (Math.hypot(x, z) - 25) / 260)))
    tint.toArray(colors, index * 3)
  }

  land.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(land, painted)
  mesh.name = 'Fields'
  mesh.position.y = ground - 0.13
  return mesh
}

function crown(next, radius, height) {
  const blob = new THREE.IcosahedronGeometry(1, 2)
  const position = blob.attributes.position
  const phase = next() * 100

  for (let index = 0; index < position.count; index++) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)]
    const bump = 0.78 + 0.22 * Math.abs(Math.sin(x * 5.3 + y * 7.1 + z * 4.7 + phase)) + 0.18 * Math.sin(x * 17.9 + y * 13.3 + z * 19.1 + phase)
    position.setXYZ(index, x * radius * bump, y * height * bump, z * radius * bump)
  }

  return toCreasedNormals(blob, Math.PI)
}

function tree(next, [x, z], ground, cards, linden = false) {
  const distance = Math.hypot(x, z)
  const conifer = !linden && next() < 0.3
  const tall = linden ? 8.5 + next() * 2.5 : conifer ? 11 + next() * 10 : 9 + next() * 8
  const pose = new THREE.Object3D()
  const bole = conifer ? 0.95 : linden ? 0.48 : 0.6
  const trunk = hazed(new THREE.CylinderGeometry(0.1, 0.26, tall * bole, 7).translate(x, ground + tall * bole / 2, z), linden ? '#5b554e' : '#5a4a3c', distance)

  const card = (list, color) => {
    pose.updateMatrix()
    list.push({ matrix: pose.matrix.clone(), color: haze(color, distance) })
  }

  if (conifer) {
    const tone = ['#3d5a3a', '#44613d', '#38533a'][Math.floor(next() * 3)]
    for (let tier = 0; tier < 14; tier++) {
      const height = ground + tall * (0.18 + tier * 0.058)
      const reach = tall * (0.26 - tier * 0.017) * (0.85 + next() * 0.3)
      const boughs = Math.max(6, Math.round(reach * 11))

      for (let index = 0; index < boughs; index++) {
        const angle = (index / boughs) * Math.PI * 2 + next() * 0.5
        pose.position.set(x, height + (next() - 0.5) * 0.3, z)
        pose.rotation.set(0, -angle, -0.25 - next() * 0.25 - tier * 0.01, 'YZX')
        pose.scale.set(reach, 1, reach * 0.62)
        card(cards.boughs, new THREE.Color(tone).offsetHSL(0, 0, (next() - 0.5) * 0.08))
      }
    }

    return [trunk]
  }

  const tone = linden ? '#62803c' : ['#5f7d3c', '#6c8a45', '#557437', '#789247'][Math.floor(next() * 4)]
  const spread = tall * (linden ? 0.3 : 0.27 + next() * 0.1)
  const centre = new THREE.Vector3(x, ground + tall * (linden ? 0.58 : 0.66), z)
  const inside = crown(next, spread * 0.55, spread * 0.45).translate(centre.x, centre.y, centre.z)
  const leaves = Math.round(spread * spread * 22)

  for (let index = 0; index < leaves; index++) {
    const direction = new THREE.Vector3(next() - 0.5, (next() - 0.42) * 0.9, next() - 0.5).normalize()
    const depth = 0.55 + Math.pow(next(), 0.4) * 0.5
    pose.position.copy(centre).add(direction.multiply(new THREE.Vector3(spread, spread * 0.82, spread)).multiplyScalar(depth))
    pose.rotation.set(next() * Math.PI, next() * Math.PI * 2, next() * Math.PI)
    pose.scale.setScalar(1.1 + next() * 0.9)
    const sunlit = Math.max(0, direction.y) * 0.08
    card(cards.leaves, new THREE.Color(tone).offsetHSL((next() - 0.5) * 0.02, 0, (next() - 0.5) * 0.1 + sunlit))
  }

  return [trunk, hazed(inside, new THREE.Color(tone).multiplyScalar(0.3), distance)]
}

function instanced(geometry, map, list, name) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), list.length)
  list.forEach(({ matrix, color }, index) => {
    mesh.setMatrixAt(index, matrix)
    mesh.setColorAt(index, color)
  })
  mesh.name = name
  return mesh
}

function roofOf(width, depth, pitch) {
  const rise = (width / 2) * Math.tan(pitch)
  const shape = new THREE.Shape([new THREE.Vector2(-width / 2 - 0.35, -0.1), new THREE.Vector2(width / 2 + 0.35, -0.1), new THREE.Vector2(0, rise)])
  return new THREE.ExtrudeGeometry(shape, { depth: depth + 0.5, bevelEnabled: false }).translate(0, 0, -(depth + 0.5) / 2)
}

function neighbour({ at: [x, z], turn, width, depth, eaves, wall, roof, pitch = 0.75 }, ground) {
  const distance = Math.hypot(x, z)
  const pose = new THREE.Matrix4().makeRotationY(turn).setPosition(x, ground, z)
  const rise = (width / 2) * Math.tan(pitch)

  const windows = [-0.3, 0, 0.3].flatMap(share => [1, -1].map(side => new THREE.BoxGeometry(0.06, 1.3, 1.1).translate(side * width / 2, 1.4, share * depth)))
  const door = new THREE.BoxGeometry(0.06, 2.1, 1).translate(width / 2, 1.05, depth * 0.15)

  return [
    hazed(new THREE.BoxGeometry(width, eaves, depth).translate(0, eaves / 2, 0), wall, distance),
    hazed(roofOf(width, depth, pitch).translate(0, eaves, 0), roof, distance),
    hazed(new THREE.BoxGeometry(0.5, 1.4, 0.5).translate(width * 0.18, eaves + rise * 0.7, depth * 0.2), '#7a4a3a', distance),
    hazed(mergeGeometries(windows), '#2e3538', distance),
    hazed(door, '#3d3a36', distance),
  ].map(geometry => geometry.applyMatrix4(pose))
}

const NEIGHBOURS = [
  { at: [-34, -30], turn: 0.3, width: 8, depth: 13, eaves: 3, wall: '#e8dcc0', roof: '#3a3634' },
  { at: [6, -46], turn: -0.1, width: 9, depth: 15, eaves: 3.2, wall: '#f2efe8', roof: '#2c2c2e' },
  { at: [42, -28], turn: 1.2, width: 7.5, depth: 12, eaves: 2.8, wall: '#a8553e', roof: '#a1452f' },
  { at: [52, 18], turn: 1.6, width: 8.5, depth: 14, eaves: 3, wall: '#e6c766', roof: '#a1452f' },
  { at: [18, 52], turn: 0.1, width: 10, depth: 16, eaves: 3.4, wall: '#efe9de', roof: '#3a3634' },
  { at: [-30, 44], turn: -0.4, width: 8, depth: 12, eaves: 2.9, wall: '#b8644a', roof: '#2c2c2e' },
  { at: [-55, 4], turn: 1.4, width: 9, depth: 14, eaves: 3.1, wall: '#f2efe8', roof: '#a1452f' },
  { at: [-82, -64], turn: 0.7, width: 9, depth: 18, eaves: 4, wall: '#d6b25a', roof: '#3a3634', pitch: 0.85 },
  { at: [90, -40], turn: 0.2, width: 12, depth: 20, eaves: 5, wall: '#efe9de', roof: '#2c2c2e', pitch: 0.6 },
]

function clearOf(x, z) {
  if (Math.abs(x) < 17 && Math.abs(z) < 16) return false
  if (z > STREET.boundary - 2 && z < STREET.far + 3) return false
  return NEIGHBOURS.every(({ at: [houseX, houseZ], depth }) => Math.hypot(x - houseX, z - houseZ) > depth * 0.8)
}

export function surroundings(ground) {
  const next = random(97)
  const trees = []
  const cards = { leaves: [], boughs: [] }
  let spots = 0

  while (spots < 160) {
    const angle = next() * Math.PI * 2
    const reach = 30 + Math.pow(next(), 0.7) * 150
    const spot = [Math.cos(angle) * reach, Math.sin(angle) * reach]
    if (!clearOf(...spot)) continue
    trees.push(...tree(next, spot, ground, cards))
    spots++
  }

  const [ours, across] = STREET.trees
  for (let x = -54; x <= 54; x += 9) {
    if (x < -10 || x > 13) trees.push(...tree(next, [x, ours], ground, cards, true))
    trees.push(...tree(next, [x + 4.5, across], ground, cards, true))
  }

  const town = new THREE.Mesh(mergeGeometries(NEIGHBOURS.flatMap(house => neighbour(house, ground))), painted)
  town.name = 'Neighbours'

  const woods = new THREE.Mesh(mergeGeometries(trees), painted)
  woods.name = 'Trees in the distance'

  const group = new THREE.Group()
  group.name = 'Surroundings'
  group.userData.backdrop = true
  group.add(
    sky(),
    fields(ground),
    woods,
    instanced(new THREE.PlaneGeometry(1, 1), leafCluster(101), cards.leaves, 'Leaves in the distance'),
    instanced(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(Math.PI / 2), bough(103), cards.boughs, 'Spruce boughs in the distance'),
    town,
  )
  return group
}
