import * as THREE from 'three'
import { DEPTH, room } from './room.js'
import * as furniture from './furniture.js'
import { decide } from 'interior-designer'

const north = -DEPTH / 2

const home = new THREE.Group()
home.name = 'Living and dining room'

home.add(
  ...room(),
  decide('Rug', {
    'Wool rug': () => furniture.rug(-1.45, -0.95),
    'Bare oak': () => new THREE.Group(),
  }),
  furniture.sofa(-1.45, north + 0.55),
  furniture.coffeeTable(-1.45, -0.75),
  decide('Reading corner', {
    'Armchair': () => furniture.armchair(-0.05, -0.55, -Math.PI / 2 - 0.35),
    'Fiddle leaf fig': () => furniture.plant(-0.1, -0.6),
    'Leave it open': () => new THREE.Group(),
  }),
  furniture.floorLamp(-2.75, north + 0.3),
  furniture.bookshelf(-2.84, 0.85, Math.PI / 2),
  furniture.plant(-2.55, 1.85),
  furniture.diningTable(1.6, 0.55),
  furniture.chair('Chair NW', 1.15, -0.02, 0),
  furniture.chair('Chair NE', 2.05, -0.02, 0),
  furniture.chair('Chair SW', 1.15, 1.12, Math.PI),
  furniture.chair('Chair SE', 2.05, 1.12, Math.PI),
  decide('Dining light', {
    'One pendant': () => furniture.pendant(1.6, 0.55),
    'Two pendants': () => new THREE.Group().add(furniture.pendant(1.2, 0.55), furniture.pendant(2.0, 0.55)),
  }),
  furniture.sideboard(1.55, north + 0.25),
)

export default home
