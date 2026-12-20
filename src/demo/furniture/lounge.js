import * as THREE from 'three'
import * as look from '../materials.js'
import { lathe, named, padded, place, profile, rod } from '../shapes.js'

const LEAN = 0.52
const PLY = 0.016
const plywood = [look.walnut, look.plywoodEdge]

function star(arms, reach, turn = 0) {
  const base = new THREE.Group()

  for (let arm = 0; arm < arms; arm++) {
    const spoke = new THREE.Group()
    spoke.add(
      place(padded([0.045, 0.028, reach], look.blackened, { radius: 0.011 }), [0, 0.045, reach / 2], [0.06, 0, 0]),
      place(padded([0.02, 0.006, reach * 0.85], look.aluminium, { radius: 0.003 }), [0, 0.06, reach / 2], [0.06, 0, 0]),
      lathe([[0, 0], [0.02, 0], [0.022, 0.012], [0.012, 0.03], [0, 0.03]], look.blackened, 16).translateZ(reach - 0.02),
    )
    spoke.rotation.y = turn + arm * Math.PI * 2 / arms
    base.add(spoke)
  }

  base.add(lathe([[0, 0.03], [0.055, 0.03], [0.06, 0.07], [0.03, 0.085], [0, 0.085]], look.blackened, 32))
  return base
}

function tub({ width, length, bend, wall, cushions }) {
  const part = new THREE.Group()
  part.add(padded([width, PLY, length], look.walnut, { radius: 0.007, bend }))

  for (const side of [-1, 1]) part.add(profile(wall, PLY, plywood).translateX(side * (width / 2 + PLY / 2 - 0.004)))

  for (const { at, size, puff } of cushions) {
    part.add(place(padded(size, look.cognac, { radius: 0.045, puff, bend: bend * 0.6 }), [0, PLY / 2 + size[1] / 2 - 0.004, at]))
  }

  return part
}

const along = distance => [0.33 + distance * Math.cos(LEAN), -0.1 - distance * Math.sin(LEAN)]
const behind = (distance, gap) => {
  const [y, z] = along(distance)
  return [y - gap * Math.sin(LEAN), z - gap * Math.cos(LEAN)]
}

export function eamesLounge(x, z, turn) {
  const seat = tub({
    width: 0.7,
    length: 0.58,
    bend: 0.03,
    wall: [[0.3, 0.07], [0.31, -0.01], [0.18, -0.04], [0, -0.08], [-0.2, -0.13], [-0.29, -0.13], [-0.31, -0.06], [-0.28, 0.08], [-0.1, 0.11], [0.15, 0.1]],
    cushions: [
      { at: 0.1, size: [0.67, 0.11, 0.4], puff: 0.025 },
      { at: -0.205, size: [0.67, 0.11, 0.19], puff: 0.02 },
    ],
  })

  const lumbar = tub({
    width: 0.72,
    length: 0.36,
    bend: 0.06,
    wall: [[-0.19, -0.01], [-0.17, 0.07], [-0.05, 0.12], [0.1, 0.16], [0.2, 0.2], [0.23, 0.1], [0.19, -0.01]],
    cushions: [
      { at: -0.088, size: [0.68, 0.1, 0.175], puff: 0.025 },
      { at: 0.088, size: [0.68, 0.1, 0.175], puff: 0.025 },
    ],
  })

  const headrest = tub({
    width: 0.62,
    length: 0.26,
    bend: 0.06,
    wall: [[-0.14, -0.01], [-0.13, 0.065], [0, 0.085], [0.13, 0.06], [0.14, -0.01]],
    cushions: [{ at: 0, size: [0.58, 0.1, 0.25], puff: 0.03 }],
  })

  const upright = Math.PI / 2 - LEAN
  const [lumbarY, lumbarZ] = along(0.18)
  const [headY, headZ] = along(0.51)
  const [braceY, braceZ] = behind(0.3, 0.03)

  const arm = side => [
    place(padded([0.075, 0.055, 0.44], look.cognac, { radius: 0.025, puff: 0.01 }), [side * 0.405, 0.47, 0.07], [-0.18, 0, 0]),
    place(padded([0.035, 0.03, 0.34], look.blackened, { radius: 0.01 }), [side * 0.405, 0.43, 0.05], [-0.18, 0, 0]),
    place(padded([0.03, 0.12, 0.05], look.blackened, { radius: 0.01 }), [side * 0.39, 0.37, -0.09], [-0.3, 0, 0]),
  ]

  const brace = side => place(padded([0.04, 0.66, 0.022], look.blackened, { radius: 0.008 }), [side * 0.17, braceY, braceZ], [-LEAN, 0, 0])

  const ottoman = new THREE.Group()
  ottoman.add(
    star(4, 0.27, Math.PI / 4),
    rod(0.15, 0.03, [0, 0.08, 0], look.blackened),
    place(tub({
      width: 0.6,
      length: 0.5,
      bend: 0.03,
      wall: [[0.25, 0.05], [0.26, -0.01], [0.1, -0.035], [-0.1, -0.035], [-0.26, -0.01], [-0.25, 0.05]],
      cushions: [{ at: 0, size: [0.58, 0.11, 0.5], puff: 0.03 }],
    }), [0, 0.3, 0], [0.05, 0, 0]),
  )
  ottoman.position.z = 0.82

  return named('Eames lounge chair and ottoman 84×85', [
    star(5, 0.36),
    rod(0.16, 0.032, [0, 0.08, -0.02], look.blackened),
    rod(0.012, 0.036, [0, 0.11, -0.02], look.chrome),
    place(padded([0.3, 0.02, 0.3], look.blackened, { radius: 0.008 }), [0, 0.2, -0.02]),
    place(seat, [0, 0.27, 0.12], [-0.12, 0, 0]),
    place(lumbar, [0, lumbarY, lumbarZ], [upright, 0, 0]),
    place(headrest, [0, headY, headZ], [upright, 0, 0]),
    brace(-1),
    brace(1),
    ...arm(-1),
    ...arm(1),
    ottoman,
  ], [x, z], turn)
}
