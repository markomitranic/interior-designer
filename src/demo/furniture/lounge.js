import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import * as look from '../materials.js'
import { lathe, named, padded, place, rod, tube } from '../shapes.js'

const PLY = 0.012
const { lerp, smoothstep } = THREE.MathUtils

function rim(width, length, corner) {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
  const spans = [length, width, length, width]

  return corners.flatMap(([x, y], index) => {
    const [fromX, fromY] = corners[(index + 3) % 4]
    const turn = index * Math.PI / 2
    const steps = Math.max(1, Math.ceil((spans[index] - corner * 2) / 0.025))
    const straight = Array.from({ length: steps }, (_, step) => ({ x: lerp(fromX, x, step / steps), y: lerp(fromY, y, step / steps), angle: turn }))
    const round = Array.from({ length: 10 }, (_, step) => ({ x, y, angle: turn + step / 10 * Math.PI / 2 }))
    return [...straight, ...round]
  })
}

function tray({ width, length, corner, cove, walls, bend: [across, along] }) {
  const halfX = width / 2
  const halfY = length / 2
  const middle = Math.min(halfX, halfY)

  const spot = ({ x, y, angle }, inset) => {
    const round = Math.max(corner - inset, 0)
    const reach = Math.max(corner, inset)
    return [x * Math.max(halfX - reach, 0) + round * Math.cos(angle), y * Math.max(halfY - reach, 0) + round * Math.sin(angle)]
  }

  const wall = sample => {
    const [x, y] = spot(sample, 0)
    return walls(x / halfX, y / halfY)
  }

  const lift = (x, y) => across * (x / halfX) ** 2 + along * (y / halfY) ** 2

  return { samples: rim(width, length, corner), spot, wall, lift, cove, middle, halfX, halfY }
}

function surface(samples, rows, point, flip = false) {
  const positions = []
  const uvs = []
  const indices = []
  const count = samples.length

  for (let row = 0; row < rows; row++) {
    for (const sample of samples) {
      const [x, y, z] = point(sample, row / (rows - 1))
      positions.push(x, y, z)
      uvs.push(y / 0.7 + 0.5, (x + z) / 0.7 + 0.5)
    }
  }

  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < count; column++) {
      const a = row * count + column
      const b = row * count + (column + 1) % count
      const c = a + count
      const d = b + count
      if (flip) indices.push(a, c, b, b, c, d)
      else indices.push(a, b, c, b, d, c)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))

  const welded = mergeVertices(geometry, 1e-6)
  welded.computeVertexNormals()
  return welded
}

function shell(form) {
  const { samples, spot, wall, lift, cove, middle } = form

  const profile = (height, t) => {
    if (t >= 0.5) return { inset: lerp(cove, middle, (t - 0.5) / 0.5), rise: 0, facing: new THREE.Vector2(0, 1) }
    const turn = t / 0.5 * Math.PI / 2
    const facing = new THREE.Vector2(height * Math.cos(turn), cove * Math.sin(turn)).normalize()
    return { inset: cove * (1 - Math.cos(turn)), rise: height * (1 - Math.sin(turn)), facing }
  }

  const sheet = (depth, flip) => surface(samples, 22, (sample, t) => {
    const { inset, rise, facing } = profile(wall(sample), t)
    const [x, y] = spot(sample, inset - depth * facing.x)
    return [x, y, rise - depth * facing.y + lift(x, y)]
  }, flip)

  const edge = surface(samples, 2, (sample, t) => {
    const [x, y] = spot(sample, -t * PLY)
    return [x, y, wall(sample) + lift(x, y)]
  }, true)

  const veneer = mergeGeometries([sheet(0, false), sheet(PLY, true)])
  return new THREE.Mesh(mergeGeometries([veneer, edge], true), [look.walnut, look.plywoodEdge])
}

function cushion(form, { thickness, roll, puff, buttons }) {
  const { samples, spot, wall, lift, cove, middle, halfX, halfY } = form

  const dimple = (x, y) => buttons.reduce((sum, [buttonX, buttonY]) => sum + 0.017 * Math.exp(-((x - buttonX) ** 2 + (y - buttonY) ** 2) / 0.004), 0)
  const swell = (x, y) => Math.max(0, 1 - (x / halfX) ** 2) * Math.max(0, 1 - (y / halfY) ** 2)

  const point = (sample, t) => {
    const height = wall(sample)
    const seat = Math.min(height, thickness * 0.5)
    const start = cove * (1 - Math.cos(Math.asin(1 - seat / height))) + 0.002
    const turn = Math.min(t / 0.4, 1) * Math.PI / 2
    const inset = t < 0.4 ? start + roll * (1 - Math.cos(turn)) : lerp(start + roll, middle, (t - 0.4) / 0.6)
    const [x, y] = spot(sample, inset)
    const top = seat + (thickness - seat) * Math.sin(turn)
    return [x, y, top + Math.sin(turn) ** 2 * (puff * swell(x, y) - dimple(x, y)) + lift(x, y)]
  }

  const leather = surface(samples, 26, point)
  const welt = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(samples.map(sample => new THREE.Vector3(...point(sample, 0.27))), true), samples.length, 0.0045, 6, true)
  const studs = buttons.map(([x, y]) => {
    const stud = new THREE.SphereGeometry(0.011, 12, 6)
    stud.scale(1, 1, 0.45)
    stud.translate(x, y, thickness + puff * swell(x, y) - dimple(x, y) + lift(x, y))
    return stud
  })

  return new THREE.Mesh(mergeGeometries([leather, welt, ...studs]), look.cognac)
}

function part(form, padding, at, tilt) {
  const group = new THREE.Group()
  group.add(shell(form), cushion(form, padding))
  return place(group, at, [tilt, 0, 0])
}

function armrest() {
  const pad = padded([0.09, 0.058, 0.43], look.cognac, { radius: 0.027, puff: 0.012 })
  const { position, uv } = pad.geometry.attributes
  for (let index = 0; index < uv.count; index++) uv.setXY(index, position.getZ(index) / 0.7, (position.getX(index) + position.getY(index)) / 0.7)
  return pad
}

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

const SEAT = tray({
  width: 0.7,
  length: 0.56,
  corner: 0.15,
  cove: 0.07,
  bend: [0.02, 0.035],
  walls: (across, rear) => {
    const forward = -rear
    const spread = forward > -0.35 ? 0.65 : 0.35
    const side = 0.045 + 0.155 * Math.exp(-(((forward + 0.35) / spread) ** 2))
    return lerp(rear > 0 ? 0.05 : 0.04, side, smoothstep(Math.abs(across), 0.55, 1))
  },
})

const BACK = tray({
  width: 0.66,
  length: 0.32,
  corner: 0.13,
  cove: 0.07,
  bend: [0.03, 0.01],
  walls: (across, up) => {
    const spread = up > -0.45 ? 0.8 : 0.25
    const side = 0.04 + 0.17 * Math.exp(-(((up + 0.45) / spread) ** 2))
    return lerp(up > 0 ? 0.05 : 0.03, side, smoothstep(Math.abs(across), 0.55, 1))
  },
})

const HEADREST = tray({
  width: 0.62,
  length: 0.3,
  corner: 0.12,
  cove: 0.055,
  bend: [0.035, 0.015],
  walls: across => 0.05 + 0.01 * smoothstep(Math.abs(across), 0.55, 1),
})

const FOOTREST = tray({
  width: 0.66,
  length: 0.53,
  corner: 0.16,
  cove: 0.07,
  bend: [0.02, 0.04],
  walls: across => 0.07 + 0.015 * smoothstep(Math.abs(across), 0.55, 1),
})

export function eamesLounge(x, z, turn) {
  const seat = part(SEAT, { thickness: 0.115, roll: 0.055, puff: 0.035, buttons: [[-0.13, 0.04], [0.13, 0.04]] }, [0, 0.24, 0.14], -Math.PI / 2 - 0.17)
  const back = part(BACK, { thickness: 0.125, roll: 0.05, puff: 0.035, buttons: [[-0.12, 0.02], [0.12, 0.02]] }, [0, 0.37, -0.25], -0.52)
  const headrest = part(HEADREST, { thickness: 0.125, roll: 0.05, puff: 0.035, buttons: [[-0.11, 0.03], [0.11, 0.03]] }, [0, 0.68, -0.4], -0.38)

  const behind = (shell, form, [across, along]) => {
    shell.updateMatrixWorld()
    return shell.localToWorld(new THREE.Vector3(across, along, form.lift(across, along) - PLY - 0.012)).toArray()
  }

  const brace = side => tube([
    behind(back, BACK, [side * 0.1, -0.06]),
    behind(back, BACK, [side * 0.1, 0.15]),
    behind(headrest, HEADREST, [side * 0.1, -0.14]),
    behind(headrest, HEADREST, [side * 0.1, 0.02]),
  ], 0.011, look.blackened, 0.04)

  const pad = armrest()
  const arm = side => [
    place(pad.clone(), [side * 0.385, 0.49, -0.035], [-0.12, 0, 0]),
    place(padded([0.04, 0.02, 0.38], look.blackened, { radius: 0.008 }), [side * 0.375, 0.455, -0.04], [-0.12, 0, 0]),
  ]

  const ottoman = new THREE.Group()
  ottoman.add(
    star(4, 0.27, Math.PI / 4),
    rod(0.2, 0.03, [0, 0.08, 0], look.blackened),
    part(FOOTREST, { thickness: 0.13, roll: 0.055, puff: 0.04, buttons: [[-0.11, 0], [0.11, 0]] }, [0, 0.3, 0], -Math.PI / 2),
  )
  ottoman.position.z = 0.82

  return named('Eames lounge chair and ottoman 84×85', [
    star(5, 0.36),
    rod(0.11, 0.032, [0, 0.08, 0], look.blackened),
    rod(0.012, 0.036, [0, 0.13, 0], look.chrome),
    place(padded([0.2, 0.016, 0.26], look.blackened, { radius: 0.006 }), [0, 0.19, -0.01]),
    seat,
    back,
    headrest,
    brace(-1),
    brace(1),
    ...arm(-1),
    ...arm(1),
    ottoman,
  ], [x, z], turn)
}
