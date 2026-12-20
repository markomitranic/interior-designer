import * as THREE from 'three'
import { HEIGHT } from '../room.js'
import * as look from '../materials.js'
import { lathe, named, place, rod } from '../shapes.js'

const RADIUS = 0.245
const DOOR = 0.62

function band(radius, height, y, material, sweep = DOOR) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 48, 1, true, -sweep, sweep * 2), material)
  mesh.position.y = y
  return mesh
}

export function stove(x, z, turn) {
  const window = band(RADIUS + 0.003, 0.26, 0.42, look.ember, DOOR - 0.06)
  window.userData.shadow = false

  const handle = rod(0.16, 0.007, [Math.sin(DOOR - 0.03) * 0.272, 0.34, Math.cos(DOOR - 0.03) * 0.272], look.aluminium)

  const pipe = rod(HEIGHT - 1.04, 0.075, [0, 1.04, -0.05], look.iron)
  pipe.userData.wall = true

  return named('Wood stove Ø50', [
    place(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.006, 64), look.glass), [0, 0.003, 0.12]),
    lathe([[0, 0.02], [0.19, 0.02], [0.19, 0.1], [0.24, 0.1], [RADIUS, 0.11], [RADIUS, 0.96], [0.24, 0.97], [0, 0.97]], look.iron, 72),
    lathe([[0, 0.97], [0.235, 0.97], [0.255, 0.985], [0.255, 1.01], [0.24, 1.02], [0.09, 1.02], [0.085, 1.04], [0, 1.04]], look.blackened, 72),
    band(RADIUS + 0.004, 0.018, 0.56, look.blackened),
    band(RADIUS + 0.004, 0.018, 0.28, look.blackened),
    band(RADIUS + 0.002, 0.012, 0.19, look.blackened, 0.45),
    band(RADIUS + 0.002, 0.006, 0.72, look.blackened, Math.PI),
    window,
    handle,
    pipe,
    place(new THREE.PointLight('#ff8a3a', 0.6, 2.5, 2), [0, 0.42, 0.35]),
  ], [x, z], turn)
}
