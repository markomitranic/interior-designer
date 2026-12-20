import * as look from '../materials.js'
import { named, padded, place, rod } from '../shapes.js'

const SECTION = 0.93
const ARM = 0.06
const DEPTH = 0.99
const CHAISE = 1.51
const LEGS = 0.14
const SEAT = 0.4
const FRAME = 0.12

export function soderhamn(x, z) {
  const back = -DEPTH / 2
  const width = SECTION * 3 + ARM * 2
  const centres = [-SECTION, 0, SECTION]
  const lean = Math.PI / 2 - 0.26
  const chaiseDepth = CHAISE - FRAME

  const legs = [
    [-width / 2 + 0.06, back + 0.05], [width / 2 - 0.06, back + 0.05], [width / 2 - 0.06, -back - 0.05],
    [SECTION / 2, back + 0.05], [SECTION / 2, -back - 0.05],
    [-SECTION / 2, back + 0.05], [-SECTION / 2, back + CHAISE - 0.06], [-width / 2 + 0.06, back + CHAISE - 0.06],
  ].map(([legX, legZ]) => rod(LEGS, 0.011, [legX, 0, legZ], look.aluminium))

  const base = (centre, depth) => place(padded([SECTION - 0.004, 0.09, depth], look.fabric, { radius: 0.02 }), [centre, LEGS + 0.045, back + depth / 2])
  const seat = (centre, depth) => place(padded([SECTION - 0.012, SEAT - LEGS - 0.09, depth], look.fabric, { radius: 0.05, puff: 0.018 }), [centre, (SEAT + LEGS + 0.09) / 2, back + FRAME + depth / 2])
  const cushion = centre => place(padded([SECTION - 0.07, 0.18, 0.46], look.fabric, { radius: 0.08, puff: 0.05 }), [centre, SEAT + 0.24, back + FRAME + 0.1], [lean, 0, 0])
  const scatter = (centre, turn) => place(padded([0.5, 0.13, 0.36], look.fabric, { radius: 0.06, puff: 0.06 }), [centre, SEAT + 0.17, back + FRAME + 0.29], [lean - 0.15, 0, turn])
  const arm = side => place(padded([ARM, 0.69 - LEGS, DEPTH], look.fabric, { radius: 0.025 }), [side * (width / 2 - ARM / 2), (0.69 + LEGS) / 2, 0])

  return named('Söderhamn 4-seat sofa with chaise 291×151', [
    ...legs,
    base(centres[0], CHAISE),
    base(centres[1], DEPTH),
    base(centres[2], DEPTH),
    seat(centres[0], chaiseDepth + 0.01),
    seat(centres[1], DEPTH - FRAME + 0.01),
    seat(centres[2], DEPTH - FRAME + 0.01),
    place(padded([SECTION * 3, 0.69 - LEGS - 0.09, FRAME], look.fabric, { radius: 0.04 }), [0, (0.69 + LEGS + 0.09) / 2, back + FRAME / 2]),
    arm(-1),
    arm(1),
    ...centres.map(cushion),
    scatter(centres[0], 0.05),
    scatter(centres[1], -0.04),
    scatter(centres[2], 0.06),
  ], [x, z])
}
