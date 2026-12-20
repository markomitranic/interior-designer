import * as look from '../materials.js'
import { named, outline, padded, place, slab, tube } from '../shapes.js'

const RADIUS = 0.0125

export function cesca(name, x, z, turn) {
  const side = sign => [
    [sign * 0.215, 0.8, -0.245],
    [sign * 0.215, 0.43, -0.215],
    [sign * 0.215, 0.42, 0.2],
    [sign * 0.215, RADIUS, 0.25],
    [sign * 0.215, RADIUS, -0.24],
  ]

  const seat = outline(0.47, 0.43, 0.06)
  seat.holes.push(outline(0.37, 0.33, 0.03))

  const back = outline(0.42, 0.2, 0.04)
  back.holes.push(outline(0.34, 0.12, 0.02))
  const upright = Math.PI / 2 - 0.1

  return named(name, [
    tube([...side(-1), ...side(1).reverse()], RADIUS, look.chrome, 0.07),
    place(slab(seat, 0.028, look.beech, 0.006), [0, 0.435, -0.005]),
    place(padded([0.39, 0.004, 0.35], look.caneSeat, { radius: 0.001 }), [0, 0.452, -0.005]),
    place(slab(back, 0.02, look.beech, 0.005), [0, 0.69, -0.238], [upright, 0, 0]),
    place(padded([0.35, 0.004, 0.13], look.caneBack, { radius: 0.001 }), [0, 0.69, -0.228], [upright, 0, 0]),
  ], [x, z], turn)
}
