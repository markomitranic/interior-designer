import * as THREE from 'three'

export const looks = {
  wall: new THREE.MeshStandardMaterial({ color: '#ece7df', roughness: 0.92 }),
  floor: new THREE.MeshStandardMaterial({ color: '#d8ccb9', roughness: 0.7 }),
  trim: new THREE.MeshStandardMaterial({ color: '#f7f5f1', roughness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: '#2b2927', roughness: 0.45, metalness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: '#dfeaf0', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
}
