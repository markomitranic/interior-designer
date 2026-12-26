import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { photo, veil } from './textures.ts'

export const HORIZON = 420

const HAZE = '#ccd5dd'
const SHELLS = [340, 290, 246, 209, 178, 151, 128, 109, 93, 79, 67, 57]

const skyPhoto = await photo('sky-partly-cloudy.webp')
skyPhoto.wrapS = THREE.ClampToEdgeWrapping
skyPhoto.repeat.setScalar(1)

const unlit = (extra: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, ...extra })

export function sky() {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(HORIZON, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), unlit({ map: skyPhoto }))
  dome.name = 'Sky – partly cloudy'
  dome.rotation.y = 2.9
  dome.renderOrder = -4
  return dome
}

const shell = (radius: number, height: number, ground: number) => new THREE.CylinderGeometry(radius, radius, height, 96, 1, true).translate(0, ground + height / 2, 0)

function curtain(name: string, geometry: THREE.BufferGeometry, opacity: number, clearing: number) {
  const mesh = new THREE.Mesh(geometry, unlit({ color: HAZE, alphaMap: veil(clearing), transparent: true, opacity }))
  mesh.name = name
  mesh.renderOrder = -2
  return mesh
}

export function haze(ground: number) {
  const horizon = curtain('Haze on the horizon', shell(HORIZON - 20, 120, ground), 0.97, 0.01)
  horizon.renderOrder = -3

  return [
    horizon,
    curtain('Haze', mergeGeometries(SHELLS.map(radius => shell(radius, 14 + radius * 0.22, ground))), 0.09, 0.05),
  ]
}
