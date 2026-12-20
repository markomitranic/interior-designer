import * as THREE from 'three'
import * as look from '../materials.js'
import { block, lathe, named, padded, place, random, swept } from '../shapes.js'

export function juteRug(x, z) {
  return named('Jute rug 240×170', [place(padded([2.4, 0.014, 1.7], look.jutes, { radius: 0.006 }), [0, 0.007, 0])], [x, z])
}

export function fiddleLeafFig(x, z) {
  const next = random(23)
  const leafShape = new THREE.SphereGeometry(0.1, 16, 10)
  leafShape.scale(0.75, 0.08, 1.2)
  leafShape.translate(0, 0, 0.1)

  const trunk = [[0, 0.36, 0], [0.02, 0.8, 0.01], [-0.03, 1.2, 0.03], [0.01, 1.62, 0]]
  const leaves = Array.from({ length: 44 }, (_, index) => {
    const height = 0.85 + next() * 0.85
    const angle = index * 2.39 + next() * 0.3
    const leaf = new THREE.Mesh(leafShape, look.leaves[index % look.leaves.length])
    leaf.position.set(Math.cos(angle) * 0.05, height, Math.sin(angle) * 0.05)
    leaf.rotation.set(0, -angle + Math.PI / 2, 0)
    leaf.rotateX(-0.15 - next() * 0.55)
    leaf.rotateZ((next() - 0.5) * 0.6)
    return leaf
  })

  return named('Fiddle leaf fig 180', [
    lathe([[0, 0], [0.14, 0], [0.17, 0.05], [0.19, 0.32], [0.2, 0.36], [0.185, 0.36], [0.17, 0.34], [0, 0.34]], look.stoneware, 48),
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 32), look.soil), [0, 0.335, 0]),
    swept(trunk, 0.016, look.stem, 32),
    ...leaves,
  ], [x, z])
}

export function prints(x, z) {
  const frame = (offset, artwork, [width, height]) => [
    block([width, height, 0.025], [offset, 1.12, 0.0125], look.oak),
    block([width - 0.03, height - 0.03, 0.002], [offset, 1.135, 0.026], look.paint),
    block([width - 0.16, (width - 0.16) * 1.3, 0.002], [offset, 1.12 + (height - (width - 0.16) * 1.3) / 2, 0.028], artwork),
  ]

  const group = named('Vilhelm Lundstrøm prints – Hvid kande, Appelsin og bog', [
    ...frame(-0.33, look.whiteJugPrint, [0.5, 0.7]),
    ...frame(0.33, look.orangeAndBookPrint, [0.5, 0.7]),
  ], [x, z])

  group.userData.wall = true
  return group
}
