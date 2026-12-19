import * as THREE from 'three'
import { DEPTH, room } from './room.js'
import * as furniture from './furniture.js'

const north = -DEPTH / 2

const home = new THREE.Group()
home.name = 'Living and dining room'

home.add(
  ...room(),
  furniture.rug(-1.45, -0.95),
  furniture.sofa(-1.45, north + 0.55),
  furniture.coffeeTable(-1.45, -0.75),
  furniture.armchair(-0.05, -0.55, -Math.PI / 2 - 0.35),
  furniture.floorLamp(-2.75, north + 0.3),
  furniture.bookshelf(-2.84, 0.85, Math.PI / 2),
  furniture.plant(-2.55, 1.85),
  furniture.diningTable(1.6, 0.55),
  furniture.chair('Chair NW', 1.15, -0.02, 0),
  furniture.chair('Chair NE', 2.05, -0.02, 0),
  furniture.chair('Chair SW', 1.15, 1.12, Math.PI),
  furniture.chair('Chair SE', 2.05, 1.12, Math.PI),
  furniture.pendant(1.6, 0.55),
  furniture.sideboard(1.55, north + 0.25),
)

export default home
