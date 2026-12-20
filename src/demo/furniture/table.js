import * as THREE from 'three'
import * as look from '../materials.js'
import { lathe, named, outline, place, slab, swept } from '../shapes.js'

export function lisabo(x, z) {
  const leg = (sideX, sideZ) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.71, 24), look.ashSolid)
    return place(mesh, [sideX * 0.6, 0.355, sideZ * 0.305], [-sideZ * 0.045, 0, sideX * 0.055])
  }

  const vase = lathe([[0, 0], [0.045, 0], [0.06, 0.04], [0.062, 0.1], [0.04, 0.17], [0.028, 0.22], [0.034, 0.24], [0.028, 0.245]], look.stoneware)
  const branches = [
    [[0, 0.2, 0], [0.02, 0.4, 0.01], [-0.03, 0.62, 0.03], [-0.09, 0.78, 0.02]],
    [[0, 0.2, 0], [-0.03, 0.42, -0.02], [0.04, 0.6, -0.05], [0.12, 0.72, -0.04]],
    [[0, 0.2, 0], [0.01, 0.38, 0.03], [0.06, 0.5, 0.08], [0.05, 0.64, 0.14]],
  ].map(points => swept(points, 0.003, look.stem, 32))

  const bowl = lathe([[0, 0], [0.05, 0], [0.1, 0.03], [0.12, 0.06], [0.115, 0.062], [0.095, 0.032], [0.045, 0.008], [0, 0.008]], look.ceramics[2])

  const sprig = new THREE.Group()
  sprig.add(vase, ...branches)

  return named('Lisabo table 140×78', [
    place(slab(outline(1.4, 0.78, 0.03), 0.03, look.ash, 0.004), [0, 0.71, 0]),
    leg(-1, -1), leg(1, -1), leg(-1, 1), leg(1, 1),
    place(sprig, [0.18, 0.74, -0.08]),
    place(bowl, [-0.3, 0.74, 0.06]),
  ], [x, z])
}
