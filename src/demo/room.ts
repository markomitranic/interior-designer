import { house, type Path } from 'interior-designer'
import * as look from './materials.ts'
import { curtains, radiator } from './fixtures.ts'
import { downpipe, roof } from './roof.ts'

export const WIDTH = 6
export const DEPTH = 4.5
export const HEIGHT = 2.6
const THICK = 0.16

const east = WIDTH / 2 + THICK / 2
const south = DEPTH / 2 + THICK / 2
const outline: Path = [[-east, -south], [east, -south], [east, south], [-east, south]]

export function room() {
  const shell = house({
    name: 'Room',
    height: HEIGHT,
    thickness: THICK,
    walls: [
      { name: 'Living room', path: outline, closed: true, inside: look.plaster, outside: look.brick },
    ],
    doors: [
      { name: 'Door 90×210 – teak', at: [east, -1.4], opens: 'out', frame: look.teak, leaf: look.teak, handle: look.steel, threshold: look.oak },
    ],
    windows: [
      { name: 'Window 240×158 – teak', at: [-0.9, south], width: 2.4, sill: 0.62, height: 1.58, panes: 2, frame: look.teak, glass: look.glass },
    ],
    floors: [
      { name: `Floor – oak planks ${WIDTH * 100}×${DEPTH * 100}`, path: outline, finish: look.oakFloor },
    ],
  })

  const size = { width: WIDTH, depth: DEPTH, height: HEIGHT, thickness: THICK }
  const drain = WIDTH / 2 + THICK - 0.15
  return [
    shell,
    radiator(-0.9, DEPTH / 2, Math.PI),
    curtains(-0.9, DEPTH / 2, Math.PI),
    roof(size, drain),
    downpipe(drain, size, 0),
  ]
}
