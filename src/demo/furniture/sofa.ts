import * as THREE from 'three'
import { adjustable } from 'interior-designer'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import * as look from '../materials.ts'
import { model } from '../models.ts'
import { about, named, place, random } from '../shapes.ts'

const WIDTH = 2.964
const ARM = 0.077
const ARM_TOP = 0.685
const SEAT = 0.411
const DEPTH = 0.99
const SECTION = 0.94
const FRAME = 0.1
const BACK = -DEPTH / 2
const CENTRES = [-SECTION, 0, SECTION]

const ikea = await model('soderhamn')

function rumple(mesh: THREE.Mesh, seed: number, amount: number) {
  const next = random(seed)
  const waves = Array.from({ length: 6 }, () => ({
    direction: new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize().multiplyScalar(9 + next() * 22),
    phase: next() * Math.PI * 2,
    size: amount * (0.4 + next() * 0.6),
  }))

  const geometry = mesh.geometry
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const point = new THREE.Vector3()
  const facing = new THREE.Vector3()

  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index)
    facing.fromBufferAttribute(normal, index)
    const push = waves.reduce((sum, wave) => sum + wave.size * Math.sin(point.dot(wave.direction) + wave.phase), 0)
    position.setXYZ(index, point.x + facing.x * push, point.y + facing.y * push, point.z + facing.z * push)
  }

  mesh.geometry = toCreasedNormals(geometry, Math.PI / 3)
  return mesh
}

function pillow([width, height, thickness]: THREE.Vector3Tuple, material: THREE.Material, seed: number) {
  const geometry = new THREE.BoxGeometry(width, height, thickness, 32, 32, 4)
  const position = geometry.attributes.position

  for (let index = 0; index < position.count; index++) {
    const across = THREE.MathUtils.clamp(position.getX(index) / (width / 2), -1, 1)
    const up = THREE.MathUtils.clamp(position.getY(index) / (height / 2), -1, 1)
    const fill = Math.sqrt((1 - across * across) * (1 - up * up))
    const side = Math.sign(position.getZ(index)) || 1
    const chop = 0.05 * height * Math.exp(-across * across * 7) * Math.max(0, up) ** 3

    position.setXYZ(
      index,
      position.getX(index) * (1 - 0.06 * fill),
      position.getY(index) * (1 - 0.06 * fill) - chop,
      side * (thickness / 2) * (0.08 + 0.92 * fill ** 0.6) * (1 - 0.4 * Math.exp(-across * across * 7) * Math.max(0, up) ** 3),
    )
  }

  return rumple(new THREE.Mesh(toCreasedNormals(geometry, Math.PI / 2.5), material), seed, 0.0035)
}

function throwBlanket() {
  const inner = WIDTH / 2 - ARM
  const path = new THREE.CatmullRomCurve3([
    [inner - 0.62, SEAT + 0.035], [inner - 0.36, SEAT + 0.045], [inner - 0.12, SEAT + 0.07], [inner - 0.02, SEAT + 0.2],
    [inner + 0.01, ARM_TOP + 0.005], [inner + ARM / 2, ARM_TOP + 0.022], [WIDTH / 2 + 0.008, ARM_TOP], [WIDTH / 2 + 0.018, ARM_TOP - 0.12], [WIDTH / 2 + 0.024, 0.3],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0)))

  const next = random(41)
  const columns = 140
  const rows = 80
  const from = -0.17
  const across = 0.6
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows)
  const position = geometry.attributes.position
  const uv = geometry.attributes.uv
  const ripples = Array.from({ length: 5 }, () => [6 + next() * 18, next() * Math.PI * 2, 0.4 + next() * 0.6])
  const length = path.getLength()

  for (let index = 0; index < position.count; index++) {
    const u = index % (columns + 1) / columns
    const w = Math.floor(index / (columns + 1)) / rows
    const reach = u * (0.94 + 0.06 * Math.sin(w * 5.3 + 1.2))
    const point = path.getPointAt(reach)
    const tangent = path.getTangentAt(reach)
    const lift = new THREE.Vector3(-tangent.y, tangent.x, 0)

    const onSeat = 1 - THREE.MathUtils.smoothstep(reach, 0.25, 0.45)
    const hanging = THREE.MathUtils.smoothstep(reach, 0.72, 0.85)
    const heap = onSeat * Math.max(0, ripples.reduce((sum, [frequency, phase, size]) => sum + size * Math.sin(w * frequency + reach * 9 + phase), 0)) * 0.03
    const drape = hanging * 0.012 * Math.sin(w * 26 + Math.sin(reach * 7) * 2)
    const sag = hanging * 0.05 * (w - 0.5) ** 2

    position.setXYZ(index, point.x + lift.x * (heap + drape), point.y + lift.y * (heap + drape) - sag, from + w * across + onSeat * 0.03 * Math.sin(reach * 11 + w * 3))
    uv.setXY(index, u * length, w * across)
  }

  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, look.boucle)
}

export const soderhamn = () => adjustable({
  flipped: { type: 'toggle', label: 'Chaise on the other side', default: false },
}, ({ flipped }) => sofaWithChaise(flipped))

function sofaWithChaise(flipped: boolean) {
  const sofa = ikea.clone()
  sofa.scale.x = -1
  sofa.position.z = BACK + 0.772

  const sections = new THREE.Group()
  sections.scale.x = flipped ? -1 : 1
  sections.add(
    sofa,
    place(pillow([0.45, 0.45, 0.17], look.velvet, 51), [WIDTH / 2 - ARM - 0.2, SEAT + 0.27, BACK + FRAME + 0.34], [-0.42, -0.55, 0.12]),
    place(pillow([0.5, 0.5, 0.16], look.corduroy, 53), [CENTRES[0] + 0.12, SEAT + 0.095, BACK + 1.05], [-Math.PI / 2 + 0.12, 0, 0.6]),
    place(pillow([0.4, 0.4, 0.15], look.navyLinen, 57), [-SECTION / 2 + 0.06, SEAT + 0.22, BACK + FRAME + 0.33], [-0.5, 0.35, -0.22]),
    throwBlanket(),
  )

  return about(named('Söderhamn 4-seat sofa with chaise 291×151', [sections]), {
    heldBy: 'floor',
    kind: 'Seating',
    note: 'Four sections with a chaise longue and an open end, in Viarp beige-brown.',
    facts: { Maker: 'IKEA', Designer: 'Ola Wihlborg', Article: '893.058.23' },
    links: { IKEA: 'https://www.ikea.com/gb/en/p/soederhamn-4-seat-sofa-with-chaise-longue-and-open-end-viarp-beige-brown-s89305823/' },
  })
}
