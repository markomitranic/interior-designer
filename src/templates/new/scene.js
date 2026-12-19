import * as THREE from 'three'

const oak = new THREE.MeshStandardMaterial({ color: '#c8a57c', roughness: 0.65 })

const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.04, 3), oak)
floor.name = 'Floor 400×300'
floor.position.y = -0.02

const room = new THREE.Group()
room.add(floor)

export default room
