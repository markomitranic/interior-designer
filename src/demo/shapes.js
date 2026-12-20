import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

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
