import * as THREE from 'three'
import * as look from './materials.js'
import { block, named, random, rod, soft } from './shapes.js'

export function sofa(x, z) {
  const legs = [[-1.02, -0.38], [1.02, -0.38], [-1.02, 0.38], [1.02, 0.38]].map(([lx, lz]) => block([0.05, 0.08, 0.05], [lx, 0, lz], look.steel))

  return named('Sofa 220×95', [
    ...legs,
    soft([2.2, 0.26, 0.95], [0, 0.08, 0], look.linenDark, 0.05),
    soft([0.98, 0.14, 0.72], [-0.5, 0.33, 0.1], look.linen, 0.06),
    soft([0.98, 0.14, 0.72], [0.5, 0.33, 0.1], look.linen, 0.06),
    soft([2.2, 0.5, 0.22], [0, 0.3, -0.37], look.linenDark, 0.08),
    soft([0.98, 0.42, 0.18], [-0.5, 0.42, -0.22], look.linen, 0.08),
    soft([0.98, 0.42, 0.18], [0.5, 0.42, -0.22], look.linen, 0.08),
    soft([0.16, 0.3, 0.95], [-1.02, 0.3, 0], look.linenDark, 0.07),
    soft([0.16, 0.3, 0.95], [1.02, 0.3, 0], look.linenDark, 0.07),
    soft([0.42, 0.38, 0.13], [-0.72, 0.47, -0.08], look.terracotta, 0.08),
    soft([0.4, 0.36, 0.13], [0.74, 0.47, -0.08], look.sage, 0.08),
  ], [x, z])
}

export function armchair(x, z, turn) {
  const legs = [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].map(([lx, lz]) => rod(0.18, 0.018, [lx, 0, lz], look.oak))

  return named('Armchair 80×80', [
    ...legs,
    soft([0.78, 0.2, 0.8], [0, 0.18, 0], look.cognac, 0.06),
    soft([0.78, 0.55, 0.16], [0, 0.32, -0.32], look.cognac, 0.07),
    soft([0.12, 0.25, 0.7], [-0.34, 0.36, 0.04], look.cognac, 0.05),
    soft([0.12, 0.25, 0.7], [0.34, 0.36, 0.04], look.cognac, 0.05),
  ], [x, z], turn)
}

export function coffeeTable(x, z) {
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.035, 48), look.oak)
  top.position.y = 0.38

  const legs = [0, 1, 2].map(index => {
    const angle = index * Math.PI * 2 / 3
    return rod(0.36, 0.022, [Math.cos(angle) * 0.3, 0, Math.sin(angle) * 0.3], look.oak)
  })

  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), look.ceramic)
  bowl.position.set(0.12, 0.505, -0.05)
  bowl.rotation.x = Math.PI

  return named('Coffee table Ø90', [top, ...legs, bowl, block([0.24, 0.03, 0.17], [-0.15, 0.3975, 0.1], look.books[2]), block([0.22, 0.025, 0.16], [-0.15, 0.4275, 0.1], look.books[3])], [x, z])
}

export function rug(x, z) {
  const mesh = soft([2.4, 0.012, 1.7], [0, 0, 0], look.wool, 0.005)
  mesh.castShadow = false
  return named('Rug 240×170', [mesh], [x, z])
}

export function floorLamp(x, z) {
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.3, 40, 1, true), look.glow)
  shade.position.y = 1.42
  shade.userData.shadow = false

  const light = new THREE.PointLight('#ffcf94', 1.6, 5, 2)
  light.position.y = 1.4

  return named('Floor lamp', [
    rod(0.025, 0.15, [0, 0, 0], look.steel),
    rod(1.5, 0.012, [0, 0.02, 0], look.steel),
    shade,
    light,
  ], [x, z])
}

export function bookshelf(x, z, turn) {
  const next = random(11)
  const width = 1.6
  const height = 1.92
  const depth = 0.3
  const shelves = [0.06, 0.44, 0.82, 1.2, 1.58]

  const books = shelves.slice(0, 4).flatMap(bottom => {
    const row = []
    let cursor = -width / 2 + 0.06

    while (cursor < width / 2 - 0.25) {
      const thick = 0.025 + next() * 0.035
      const tall = 0.2 + next() * 0.12
      if (next() < 0.12) cursor += 0.12

      row.push(block([thick, tall, 0.2 + next() * 0.05], [cursor + thick / 2, bottom + 0.025, 0.01], look.books[Math.floor(next() * look.books.length)]))
      cursor += thick + 0.003
    }

    return row
  })

  return named('Bookshelf 160×192', [
    block([0.025, height, depth], [-width / 2, 0, 0], look.oak),
    block([0.025, height, depth], [width / 2, 0, 0], look.oak),
    block([width, 0.02, depth], [0, height - 0.02, 0], look.oak),
    ...shelves.map(bottom => block([width - 0.03, 0.025, depth], [0, bottom, 0], look.oak)),
    ...books,
  ], [x, z], turn)
}

export function plant(x, z) {
  const next = random(23)
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 32), look.terracotta)
  pot.position.y = 0.2

  const earth = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.02, 32), look.soil)
  earth.position.y = 0.38

  const leaves = Array.from({ length: 26 }, (_, index) => {
    const height = 0.6 + next() * 0.95
    const angle = index * 2.4 + next() * 0.4
    const reach = 0.12 + next() * 0.22

    const leafMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), look.leaf)
    leafMesh.scale.set(0.62, 0.06, 1)
    leafMesh.position.set(Math.cos(angle) * reach, height, Math.sin(angle) * reach)
    leafMesh.rotation.set(-0.4 + next() * 0.3, -angle + Math.PI / 2, 0.3)
    return leafMesh
  })

  return named('Plant – fiddle leaf fig', [pot, earth, rod(1.3, 0.012, [0, 0.38, 0], look.soil), ...leaves], [x, z])
}

export function diningTable(x, z) {
  const legs = [[-0.72, -0.37], [0.72, -0.37], [-0.72, 0.37], [0.72, 0.37]].map(([lx, lz]) => block([0.06, 0.71, 0.06], [lx, 0, lz], look.oak))
  return named('Dining table 160×90', [...legs, soft([1.6, 0.035, 0.9], [0, 0.71, 0], look.oak, 0.01)], [x, z])
}

export function chair(name, x, z, turn) {
  const tube = (from, to) => {
    const start = new THREE.Vector3(...from)
    const end = new THREE.Vector3(...to)
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, start.distanceTo(end), 10), look.chrome)
    mesh.position.copy(start).add(end).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize())
    return mesh
  }

  return named(name, [
    tube([-0.21, 0.01, 0.24], [0.21, 0.01, 0.24]),
    tube([-0.21, 0.01, 0.24], [-0.21, 0.44, 0.22]),
    tube([0.21, 0.01, 0.24], [0.21, 0.44, 0.22]),
    tube([-0.21, 0.44, 0.22], [-0.21, 0.44, -0.18]),
    tube([0.21, 0.44, 0.22], [0.21, 0.44, -0.18]),
    tube([-0.21, 0.44, -0.18], [-0.21, 0.84, -0.22]),
    tube([0.21, 0.44, -0.18], [0.21, 0.84, -0.22]),
    soft([0.46, 0.03, 0.42], [0, 0.44, 0.02], look.steel, 0.012),
    block([0.4, 0.01, 0.37], [0, 0.472, 0.02], look.cane),
    soft([0.46, 0.2, 0.03], [0, 0.62, -0.2], look.steel, 0.012),
    block([0.4, 0.15, 0.01], [0, 0.645, -0.185], look.cane),
  ], [x, z], turn)
}

export function pendant(x, z) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), look.paint)
  dome.material = look.paint.clone()
  dome.material.side = THREE.DoubleSide
  dome.position.y = 1.62

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), look.glow)
  bulb.position.y = 1.64
  bulb.userData.shadow = false

  const light = new THREE.PointLight('#ffd29a', 2.2, 6, 2)
  light.position.y = 1.55

  return named('Pendant lamp Ø44', [rod(0.98, 0.004, [0, 1.62, 0], look.steel), dome, bulb, light], [x, z])
}

export function sideboard(x, z) {
  const fronts = [-0.53, 0, 0.53].map(fx => soft([0.5, 0.5, 0.02], [fx, 0.21, 0.225], look.oak, 0.008))

  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.32, 32), look.ceramic)
  vase.position.set(0.5, 0.91, 0)

  const branches = [-0.4, 0.1, 0.5].map((tilt, index) => {
    const branch = rod(0.55 + index * 0.08, 0.005, [0, 0, 0], look.soil)
    branch.position.set(0.5 + tilt * 0.12, 0.98 + (0.55 + index * 0.08) / 2, 0)
    branch.rotation.z = tilt * 0.6
    return branch
  })

  return named('Sideboard 160×45', [
    soft([1.6, 0.56, 0.45], [0, 0.18, 0], look.oak, 0.01),
    ...fronts,
    ...[[-0.74, -0.18], [0.74, -0.18], [-0.74, 0.18], [0.74, 0.18]].map(([lx, lz]) => block([0.04, 0.18, 0.04], [lx, 0, lz], look.steel)),
    vase,
    ...branches,
    block([0.3, 0.04, 0.22], [-0.45, 0.74, 0], look.books[0]),
    block([0.27, 0.035, 0.2], [-0.45, 0.78, 0], look.books[3]),
  ], [x, z])
}
