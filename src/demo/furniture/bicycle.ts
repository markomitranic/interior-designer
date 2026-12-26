import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as look from '../materials.ts'
import { about, block, named, outline, place, soft, swept, type Pair } from '../shapes.ts'

const UP = new THREE.Vector3(0, 1, 0)
const AXLE = 0.35
const REAR: Pair = [-0.55, AXLE]
const FRONT: Pair = [0.55, AXLE]
const CRANK: Pair = [-0.1, 0.28]
const SEAT: Pair = [-0.27, 0.8]
const HEAD: Record<'top' | 'bottom', Pair> = { top: [0.4, 0.87], bottom: [0.455, 0.7] }
const LEAN = -0.07

function between(from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, radius: number, segments = 12) {
  const start = new THREE.Vector3(...from)
  const end = new THREE.Vector3(...to)
  const direction = end.clone().sub(start)
  return new THREE.CylinderGeometry(radius, radius, direction.length(), segments)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
    .translate(...start.clone().add(end).multiplyScalar(0.5).toArray())
}

function strut(from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, radius: number, material: THREE.Material) {
  return new THREE.Mesh(between(from, to, radius), material)
}

function wheel([x, y]: Pair) {
  const spokes = Array.from({ length: 36 }, (_, index) => {
    const side = index % 2 ? 1 : -1
    const angle = (index / 36) * Math.PI * 2
    const hub: THREE.Vector3Tuple = [Math.cos(angle + side * 0.35) * 0.025, Math.sin(angle + side * 0.35) * 0.025, side * 0.028]
    const rim: THREE.Vector3Tuple = [Math.cos(angle) * 0.302, Math.sin(angle) * 0.302, 0]
    return between(hub, rim, 0.0011, 4)
  })

  return [
    new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.021, 14, 96), look.rubber),
    new THREE.Mesh(new THREE.TorusGeometry(0.309, 0.009, 8, 96).scale(1, 1, 1.6), look.aluminium),
    new THREE.Mesh(mergeGeometries(spokes), look.steel),
    strut([0, 0, -0.05], [0, 0, 0.05], 0.019, look.aluminium),
    strut([0, 0, -0.07], [0, 0, 0.07], 0.005, look.steel),
  ].map(part => place(part, [x, y, 0]))
}

function mudguard([x, y]: Pair, start: number, length: number) {
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.056, 64, 1, true, start, length).rotateX(Math.PI / 2), look.bikeGreen)
  return place(guard, [x, y, 0])
}

function frame() {
  const [crankX, crankY] = CRANK
  const [seatX, seatY] = SEAT
  const [rearX, rearY] = REAR
  const [frontX, frontY] = FRONT

  const stays = [-1, 1].flatMap(side => [
    between([seatX + 0.01, seatY - 0.03, side * 0.02], [rearX, rearY, side * 0.056], 0.008),
    between([crankX - 0.02, crankY, side * 0.035], [rearX, rearY, side * 0.058], 0.009),
  ])

  const fork = [-1, 1].map(side => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.455, 0.68, side * 0.045], [0.49, 0.52, side * 0.05], [frontX, frontY, side * 0.05]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 24, 0.011, 10))

  const step = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.422, 0.8, 0], [0.3, 0.58, 0], [0.12, 0.36, 0], [crankX, crankY, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 48, 0.019, 14)

  return new THREE.Mesh(mergeGeometries([
    between([crankX, crankY, 0], [seatX - 0.006, seatY + 0.03, 0], 0.017),
    between([...HEAD.bottom, 0], [...HEAD.top, 0], 0.021),
    between([HEAD.top[0] - 0.003, HEAD.top[1], 0], [0.39, 1.0, 0], 0.012),
    step,
    ...stays,
    ...fork,
    between([0.455, 0.69, -0.05], [0.455, 0.69, 0.05], 0.014),
    between([crankX, crankY, -0.04], [crankX, crankY, 0.04], 0.022),
  ]), look.bikeGreen)
}

function handlebar() {
  const bar: THREE.Vector3Tuple[] = [[0.14, 1.03, -0.29], [0.25, 1.03, -0.265], [0.37, 1.01, -0.14], [0.4, 1.0, 0], [0.37, 1.01, 0.14], [0.25, 1.03, 0.265], [0.14, 1.03, 0.29]]
  return [
    swept(bar, 0.011, look.chrome, 64),
    ...[-1, 1].map(side => strut([0.215, 1.03, side * 0.278], [0.115, 1.03, side * 0.293], 0.017, look.saddleLeather)),
    place(new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), look.chrome), [0.33, 1.035, -0.125]),
  ]
}

function saddle() {
  const shape = new THREE.Shape()
  shape.moveTo(0.12, 0)
  shape.bezierCurveTo(0.12, 0.03, 0.04, 0.035, -0.04, 0.08)
  shape.bezierCurveTo(-0.12, 0.115, -0.16, 0.09, -0.16, 0)
  shape.bezierCurveTo(-0.16, -0.09, -0.12, -0.115, -0.04, -0.08)
  shape.bezierCurveTo(0.04, -0.035, 0.12, -0.03, 0.12, 0)

  const seat = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 4, curveSegments: 24 }).rotateX(-Math.PI / 2), look.saddleLeather)

  const springs = [-1, 1].map(side => {
    const coil = Array.from({ length: 40 }, (_, index): THREE.Vector3Tuple => {
      const angle = index * 0.6
      return [-0.1 + Math.cos(angle) * 0.016, -0.065 + index * 0.0016, side * 0.055 + Math.sin(angle) * 0.016]
    })
    return swept(coil, 0.0028, look.chrome, 120)
  })

  return [
    strut([SEAT[0], SEAT[1], 0], [-0.295, 0.93, 0], 0.0135, look.chrome),
    place(new THREE.Group().add(seat, ...springs, place(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.03), look.chrome), [-0.02, -0.015, 0])), [-0.3, 0.955, 0]),
  ]
}

function drivetrain() {
  const [crankX, crankY] = CRANK
  const pedal = (angle: number, side: number) => {
    const end: THREE.Vector3Tuple = [crankX + Math.cos(angle) * 0.17, crankY + Math.sin(angle) * 0.17, side * 0.095]
    return [
      strut([crankX, crankY, side * 0.07], end, 0.009, look.aluminium),
      block([0.09, 0.024, 0.1], [end[0], end[1] - 0.012, side * 0.15], look.rubber),
    ]
  }

  const guard = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(0.62, 0.15, 0.07), { depth: 0.004, bevelEnabled: false }), look.bikeGreen)

  return [
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.004, 40).rotateX(Math.PI / 2), look.steel), [crankX, crankY, 0.055]),
    place(guard, [-0.32, 0.355, 0.075]),
    ...pedal(-0.4, 1),
    ...pedal(Math.PI - 0.4, -1),
  ]
}

function carriers() {
  const [x, bottom] = [0.66, 0.85]
  const walls = [
    block([0.34, 0.012, 0.28], [x, bottom, 0], look.coir),
    block([0.34, 0.22, 0.012], [x, bottom, 0.14], look.coir),
    block([0.34, 0.22, 0.012], [x, bottom, -0.14], look.coir),
    block([0.012, 0.22, 0.28], [x + 0.17, bottom, 0], look.coir),
    block([0.012, 0.22, 0.28], [x - 0.17, bottom, 0], look.coir),
  ]

  const rim = swept([[x - 0.17, bottom + 0.22, -0.14], [x + 0.17, bottom + 0.22, -0.14], [x + 0.17, bottom + 0.22, 0.14], [x - 0.17, bottom + 0.22, 0.14], [x - 0.17, bottom + 0.22, -0.14]], 0.009, look.saddleLeather, 80)

  const rack = new THREE.Mesh(mergeGeometries([
    ...[-1, 1].flatMap(side => [
      between([-0.3, 0.74, side * 0.065], [-0.82, 0.74, side * 0.065], 0.005),
      between([-0.81, 0.74, side * 0.065], [-0.56, AXLE + 0.01, side * 0.062], 0.004),
      between([-0.31, 0.74, side * 0.065], [-0.3, 0.72, side * 0.03], 0.004),
      between([x - 0.04, bottom, side * 0.07], [FRONT[0], AXLE + 0.01, side * 0.055], 0.004),
    ]),
    ...[-0.4, -0.55, -0.7].map(at => between([at, 0.74, -0.065], [at, 0.74, 0.065], 0.004)),
    between([x - 0.17, bottom + 0.02, 0], [0.45, 0.8, 0], 0.005),
  ]), look.steel)

  return [
    ...walls,
    rim,
    rack,
    soft([0.02, 0.05, 0.06], [-0.83, 0.68, 0], look.reflector, 0.006),
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.07, 20).rotateZ(Math.PI / 2), look.powderBlack), [x + 0.21, bottom + 0.02, 0]),
    place(new THREE.Mesh(new THREE.CircleGeometry(0.026, 20).rotateY(Math.PI / 2), look.glow), [x + 0.246, bottom + 0.02, 0]),
  ]
}

function kickstand() {
  const foot: THREE.Vector3Tuple = [-0.43, 0.014, -0.2]
  return [
    strut([-0.32, 0.3, -0.05], foot, 0.009, look.aluminium),
    soft([0.05, 0.012, 0.03], [foot[0], foot[1] - 0.012, foot[2]], look.aluminium, 0.004),
  ]
}

export function cityBike(name: string) {
  const bike = new THREE.Group().add(
    ...wheel(REAR),
    ...wheel(FRONT),
    mudguard(REAR, Math.PI * 0.82, Math.PI * 0.84),
    mudguard(FRONT, Math.PI * 0.38, Math.PI * 0.86),
    frame(),
    ...handlebar(),
    ...saddle(),
    ...drivetrain(),
    ...carriers(),
    ...kickstand(),
  )
  bike.rotation.x = LEAN
  return about(named(name, [bike]), { heldBy: 'floor', kind: 'Garden' })
}
