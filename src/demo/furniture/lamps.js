import * as THREE from 'three'
import { HEIGHT } from '../room.js'
import * as look from '../materials.js'
import { lathe, named, place, rod, swept } from '../shapes.js'

export function ph5(name, x, z, { size = 1, hang = 1.5 } = {}) {
  const bulb = place(new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), look.glow), [0, 0.03, 0])
  bulb.userData.shadow = false

  const bracket = (turn) => {
    const arm = rod(0.2, 0.0018, [Math.cos(turn) * 0.072, -0.07, Math.sin(turn) * 0.072], look.aluminium)
    arm.userData.shadow = false
    return arm
  }

  const shades = new THREE.Group()
  shades.add(
    lathe([[0.03, 0.17], [0.06, 0.165], [0.095, 0.152], [0.123, 0.13], [0.143, 0.104], [0.152, 0.084], [0.155, 0.076]], look.lacquer, 72),
    lathe([[0.04, 0.16], [0.07, 0.15], [0.09, 0.135]], look.enamelRed, 48),
    lathe([[0.098, 0.074], [0.15, 0.064], [0.195, 0.048], [0.228, 0.03], [0.246, 0.012], [0.252, -0.002]], look.lacquer, 96),
    lathe([[0.062, 0.042], [0.074, 0.022], [0.084, 0.004]], look.enamelBlue, 48),
    lathe([[0.062, -0.004], [0.083, -0.016], [0.1, -0.035], [0.114, -0.055], [0.122, -0.074], [0.126, -0.08]], look.lacquer, 72),
    lathe([[0, -0.116], [0.04, -0.113], [0.068, -0.104], [0.076, -0.098], [0.072, -0.094]], look.lacquer, 48),
    bracket(0),
    bracket((Math.PI * 2) / 3),
    bracket((Math.PI * 4) / 3),
    rod(0.03, 0.022, [0, 0.165, 0], look.lacquer),
    bulb,
    place(new THREE.PointLight('#ffd6a0', 2.4, 6, 2), [0, -0.02, 0]),
  )
  shades.scale.setScalar(size)
  shades.position.y = hang

  const cable = rod(HEIGHT - hang - 0.19 * size, 0.003, [0, hang + 0.19 * size, 0], look.iron)
  cable.userData.wall = true

  return named(name, [shades, cable], [x, z])
}

export function arcLamp(x, z, turn) {
  const reach = [[0, 0.04, 0], [0.01, 0.9, 0], [0.08, 1.55, 0], [0.32, 1.95, 0], [0.75, 2.08, 0], [1.15, 1.97, 0], [1.38, 1.8, 0]]

  const shade = new THREE.Group()
  shade.add(
    new THREE.Mesh(new THREE.SphereGeometry(0.17, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), look.brass),
    new THREE.Mesh(new THREE.SphereGeometry(0.165, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), look.lacquer),
    place(new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), look.glow), [0, 0.02, 0]),
    place(new THREE.PointLight('#ffcf94', 1.6, 5, 2), [0, -0.06, 0]),
  )
  shade.children[2].userData.shadow = false

  return named('Arc floor lamp – brass', [
    lathe([[0, 0], [0.17, 0], [0.175, 0.012], [0.17, 0.03], [0.03, 0.04], [0, 0.04]], look.blackened, 64),
    swept(reach, 0.01, look.brass, 160),
    place(shade, [1.42, 1.62, 0], [0, 0, -0.35]),
  ], [x, z], turn)
}

export function mushroom(x, y, z) {
  const lamp = lathe([[0, 0], [0.09, 0], [0.1, 0.008], [0.085, 0.022], [0.045, 0.04], [0.035, 0.2], [0.05, 0.215], [0.14, 0.22], [0.165, 0.245], [0.165, 0.27], [0.145, 0.31], [0.095, 0.34], [0, 0.352]], look.orange, 64)
  const light = place(new THREE.PointLight('#ff9a50', 0.5, 2.5, 2), [0, 0.18, 0])

  const group = named('Mushroom lamp Ø33', [lamp, light], [x, z])
  group.position.y = y
  return group
}
