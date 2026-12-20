import * as THREE from 'three'
import { DEPTH, room } from './room.js'
import * as furniture from './furniture.js'

const north = -DEPTH / 2

const option = (decision, name, ...objects) => {
  const group = new THREE.Group()
  for (const object of objects) group.add(object)
  group.userData.decision = decision
  group.userData.option = name
  return group
}

const home = new THREE.Group()
home.name = 'Living and dining room'

home.add(
  ...room(),
  option('Rug', 'Wool rug', furniture.rug(-1.45, -0.95)),
  option('Rug', 'Bare oak'),
  furniture.sofa(-1.45, north + 0.55),
  furniture.coffeeTable(-1.45, -0.75),
  option('Reading corner', 'Armchair', furniture.armchair(-0.05, -0.55, -Math.PI / 2 - 0.35)),
  option('Reading corner', 'Fiddle leaf fig', furniture.plant(-0.1, -0.6)),
  option('Reading corner', 'Leave it open'),
  furniture.floorLamp(-2.75, north + 0.3),
  furniture.bookshelf(-2.84, 0.85, Math.PI / 2),
  furniture.plant(-2.55, 1.85),
  furniture.diningTable(1.6, 0.55),
  furniture.chair('Chair NW', 1.15, -0.02, 0),
  furniture.chair('Chair NE', 2.05, -0.02, 0),
  furniture.chair('Chair SW', 1.15, 1.12, Math.PI),
  furniture.chair('Chair SE', 2.05, 1.12, Math.PI),
  option('Dining light', 'One pendant', furniture.pendant(1.6, 0.55)),
  option('Dining light', 'Two pendants', furniture.pendant(1.2, 0.55), furniture.pendant(2.0, 0.55)),
  furniture.sideboard(1.55, north + 0.25),
)

export default home
