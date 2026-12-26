import * as THREE from 'three'
import { adjustable, keysOf } from 'interior-designer'
import { brightness, dimmed } from '../light.ts'
import { HEIGHT } from '../room.ts'
import * as look from '../materials.ts'
import { about, lathe, named, place, rod, swept, type Pair } from '../shapes.ts'

const offset = (points: Pair[], thickness: number) => points.map(([radius, y], index): Pair => {
  const [beforeRadius, beforeY] = points[Math.max(index - 1, 0)]
  const [afterRadius, afterY] = points[Math.min(index + 1, points.length - 1)]
  const length = Math.hypot(afterRadius - beforeRadius, afterY - beforeY)
  return [radius - ((afterY - beforeY) / length) * thickness, y + ((afterRadius - beforeRadius) / length) * thickness]
})

const shell = (points: Pair[], top: THREE.Material, under: THREE.Material, segments = 96) => {
  const back = offset(points, -0.0012)
  const surface = lathe([back[0], ...points, back[back.length - 1]], top, segments)
  surface.userData.shadow = false
  return [surface, lathe(back, under, segments)]
}

const strut = (turn: number) => {
  const path: Pair[] = [[0.0855, 0.1765], [0.0955, 0.172], [0.1015, 0.163], [0.1035, 0.15], [0.1025, 0.125], [0.0965, 0.0915], [0.0795, 0.0765]]
  return swept(path.map(([radius, y]) => [Math.cos(turn) * radius, y, Math.sin(turn) * radius]), 0.0019, look.plum, 40)
}

export const ph5 = (name: string, shape: { size?: number; hang?: number } = {}) => adjustable({ brightness }, ({ brightness }) => pendant(name, brightness, shape))

function pendant(name: string, brightness: number, { size = 1, hang = 1.5 } = {}) {
  const lit = dimmed(look.lacquerLit, brightness)
  const soft = dimmed(look.lacquerGlow, brightness)
  const red = dimmed(look.enamelRed, brightness)
  const blue = dimmed(look.enamelBlue, brightness)
  const glow = dimmed(look.glow, brightness)

  const cap = lathe([
    [0, 0.267], [0.027, 0.267], [0.0325, 0.2658], [0.0348, 0.2625], [0.0352, 0.25], [0.036, 0.2135],
    [0.021, 0.212], [0.021, 0.192], [0.014, 0.186], [0, 0.185],
  ], look.lacquer, 48)

  const topShade = shell([
    [0.0595, 0.149], [0.0625, 0.153], [0.066, 0.1575], [0.07, 0.162], [0.0745, 0.1665], [0.08, 0.1712],
    [0.086, 0.1755], [0.093, 0.1792], [0.101, 0.1822], [0.11, 0.1846], [0.12, 0.1866], [0.13, 0.1884],
    [0.139, 0.1902], [0.1455, 0.1918], [0.149, 0.1934],
  ], look.lacquer, lit)

  const topCover = shell([
    [0.0355, 0.2128], [0.05, 0.2114], [0.07, 0.2092], [0.087, 0.2074], [0.1, 0.2058], [0.112, 0.204],
    [0.123, 0.2019], [0.132, 0.1998], [0.139, 0.1978], [0.1445, 0.1959], [0.149, 0.1942],
  ], look.lacquer, red)

  const middleShade = shell([
    [0.0905, 0.1465], [0.101, 0.1448], [0.112, 0.1432], [0.124, 0.1412], [0.136, 0.1386], [0.148, 0.1352],
    [0.16, 0.131], [0.172, 0.1262], [0.184, 0.1208], [0.196, 0.115], [0.208, 0.1088], [0.22, 0.1022],
    [0.23, 0.0962], [0.238, 0.091], [0.2445, 0.0866], [0.2485, 0.0836], [0.2502, 0.082],
  ], look.lacquer, soft, 128)

  const antiGlare = shell([
    [0.048, 0.0842], [0.062, 0.0858], [0.078, 0.0882], [0.09, 0.0902], [0.097, 0.0912],
  ], look.lacquer, blue, 64)

  const lowerShade = shell([
    [0.058, 0.0795], [0.066, 0.0791], [0.074, 0.0779], [0.0805, 0.0752], [0.0855, 0.0712], [0.0898, 0.0658],
    [0.0935, 0.0592], [0.0968, 0.0522], [0.0996, 0.0452], [0.1019, 0.0386], [0.1038, 0.0324], [0.1052, 0.0272],
    [0.106, 0.0246],
  ], look.lacquer, soft)

  const bottomBowl = shell([
    [0.0612, 0.042], [0.0604, 0.033], [0.0596, 0.0245], [0.0584, 0.016], [0.0568, 0.007], [0.0553, 0],
  ], look.lacquer, soft, 72)

  const diffuser = place(new THREE.Mesh(new THREE.CircleGeometry(0.058, 48), glow), [0, 0.036, 0], [Math.PI / 2, 0, 0])
  const bulb = place(new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), glow), [0, 0.157, 0])
  diffuser.userData.shadow = false
  bulb.userData.shadow = false

  const shades = new THREE.Group()
  shades.add(
    cap,
    ...topShade,
    ...topCover,
    ...middleShade,
    ...antiGlare,
    ...lowerShade,
    ...bottomBowl,
    strut(Math.PI / 2),
    strut(Math.PI / 2 + (Math.PI * 2) / 3),
    strut(Math.PI / 2 + (Math.PI * 4) / 3),
    diffuser,
    bulb,
    place(new THREE.PointLight('#ffe0bc', 5 * brightness / 100, 6, 2), [0, 0.135, 0]),
  )
  shades.scale.setScalar(size)
  shades.position.y = hang

  const top = hang + 0.267 * size

  return about(named(name, [
    shades,
    rod(HEIGHT - top, 0.0028, [0, top, 0], look.lacquer),
    rod(0.022, 0.055, [0, HEIGHT - 0.022, 0], look.lacquer),
  ]), {
    heldBy: 'ceiling',
    kind: 'Lighting',
    facts: { Maker: 'Louis Poulsen', Designer: 'Poul Henningsen, 1958' },
    links: { 'Louis Poulsen': 'https://www.louispoulsen.com/en/c/indoor-lighting/pendants/ph-5' },
  })
}

const bulbs = { '2200 K': '#ffb978', '2700 K': '#ffcf94', '4000 K': '#ffe9d2' }

export const arcLamp = () => adjustable({
  brightness,
  bulb: { type: 'select', label: 'Bulb', default: '2700 K', options: keysOf(bulbs) },
}, ({ brightness, bulb }) => arc(brightness, bulbs[bulb]))

function arc(brightness: number, color: string) {
  const glow = dimmed(look.glow, brightness)
  glow.emissive.set(color)
  const reach: THREE.Vector3Tuple[] = [[0, 0.04, 0], [0.01, 0.9, 0], [0.08, 1.55, 0], [0.32, 1.95, 0], [0.75, 2.08, 0], [1.15, 1.97, 0], [1.38, 1.8, 0]]

  const shade = new THREE.Group()
  shade.add(
    new THREE.Mesh(new THREE.SphereGeometry(0.17, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), look.steel),
    new THREE.Mesh(new THREE.SphereGeometry(0.165, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), look.lacquer),
    place(new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), glow), [0, 0.02, 0]),
    place(new THREE.PointLight(color, 1.6 * brightness / 100, 5, 2), [0, -0.06, 0]),
  )
  shade.children[2].userData.shadow = false

  return about(named('Arc floor lamp – brushed steel', [
    lathe([[0, 0], [0.17, 0], [0.175, 0.012], [0.17, 0.03], [0.03, 0.04], [0, 0.04]], look.blackened, 64),
    swept(reach, 0.01, look.steel, 160),
    place(shade, [1.42, 1.62, 0], [0, 0, -0.35]),
  ]), { heldBy: 'floor', kind: 'Lighting' })
}
