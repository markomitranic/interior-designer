import { expect, test, type Page } from '@playwright/test'
import { clickCentre, middleOfScreen, openProject, scene, type Project, type Status } from './folder'

const materials = scene(`
declare global { var made: string[] | undefined }

const paint = (name: string, color: string) => {
  globalThis.made = [...globalThis.made ?? [], name]
  return new THREE.MeshStandardMaterial({ color })
}

export const oak = paint('oak', '#c8a26b')
export const walnut = paint('walnut', '#5a3d2b')
export const cloths = { red: paint('red', '#a33a2c'), blue: paint('blue', '#2c4aa3') }
`)

const layout = (paint: Record<string, string>) => JSON.stringify({
  objects: { 'Rug red': { at: [0, 0, 1], turn: 0 }, 'Rug blue': { at: [0, 0, 1], turn: 0 }, 'Rug red (2)': { at: [0, 0, 3], turn: 90, copyOf: 'Rug red' } },
  props: { Lamp: { height: 1.8 } },
  paint,
})

const files = {
  'scene.ts': scene(`
import { decide } from 'interior-designer'
import { chair } from './furniture/chair.ts'
import table, { lamp as readingLamp } from './furniture/index.ts'
import * as textiles from './furniture/textiles.ts'
import { outside, shelves, walls } from './shell.ts'

const room = new THREE.Group()
room.name = 'Room'
room.userData.finishes = shelves
room.add(
  ...walls(),
  outside(),
  chair('Chair west', -1.6),
  chair('Chair east', 1.6),
  table(1),
  readingLamp(),
  decide('Rug', { Red: () => textiles.rug('red'), Blue: () => textiles.rug('blue') }),
)
export default room
`),
  'materials.ts': materials,
  'shell.ts': scene(`
import { finishes } from 'interior-designer'
import { cloths, oak } from './materials.ts'

export const shelves = await finishes({
  walls: {
    Wallpaper: { Red: { material: cloths.red }, Blue: { material: cloths.blue } },
    Paint: { Green: { color: '#2f7d46' } },
  },
})

const side = (z: number) => ({ z, inside: (by: number) => z - Math.sign(z) * by })
const sides = [side(-2.6), side(4.6)]

export const walls = () => sides.map(({ inside }) => {
  const z = inside(0.1)
  const wall = new THREE.Mesh(new THREE.BoxGeometry(5, 2.5, 0.2), oak)
  wall.name = 'Wall ' + z
  wall.userData = { type: 'wall', solid: true, paintable: true }
  wall.position.set(0, 1.25, z)
  return wall
})

export function outside() {
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#9ab87a' }))
  lawn.name = 'Lawn'
  lawn.userData.type = 'backdrop'
  lawn.position.y = -0.05
  return lawn
}
`),
  'furniture/index.ts': `export { table as default } from './table.ts'\nexport * from './lamp.ts'\n`,
  'furniture/chair.ts': scene(`
import { oak } from '../materials.ts'

const SEAT = { width: 0.5, height: 0.45 }

export function chair(name: string, x: number) {
  globalThis.made = [...globalThis.made ?? [], name]
  const seat = new THREE.Mesh(new THREE.BoxGeometry(SEAT.width, SEAT.height, SEAT.width), oak)
  seat.name = name
  seat.userData.type = 'fixture'
  seat.position.set(x, SEAT.height / 2, 0)
  return seat
}
`),
  'furniture/table.ts': scene(`
import * as look from '../materials.ts'

const top = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), look.walnut)
top.name = 'Table'
top.userData.type = 'fixture'

export const table = (length: number) => {
  globalThis.made = [...globalThis.made ?? [], 'Table']
  top.scale.multiplyScalar(0.7)
  top.geometry.translate(0, 0.5, 0)
  top.scale.x *= length
  return top
}
`),
  'furniture/lamp.ts': scene(`
import { adjustable } from 'interior-designer'
import { cloths } from '../materials.ts'

export const lamp = () => adjustable({ height: { type: 'range', label: 'Height', default: 1.5, min: 1, max: 2 } }, ({ height }) => {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, height), cloths.blue)
  pole.name = 'Lamp'
  pole.userData.paintable = true
  pole.position.set(0, height / 2, -1.5)
  return pole
})
`),
  'furniture/textiles.ts': scene(`
import { cloths } from '../materials.ts'

export const rug = (tone: 'red' | 'blue') => {
  const rug = new THREE.Mesh(new THREE.BoxGeometry(3, 0.02, 2), cloths[tone])
  rug.name = 'Rug ' + tone
  return rug
}
`),
  'layout.json': layout({ 'Wall 4.5': 'Blue' }),
}

const tableInside = scene(`
import { walnut } from '../materials.ts'

export const table = (length: number) => {
  globalThis.made = [...globalThis.made ?? [], 'Table']
  const top = new THREE.Mesh(new THREE.BoxGeometry(2 * length, 0.7, 1), walnut)
  top.name = 'Table'
  return top
}
`)

const styles = {
  'scene.ts': scene(`
import { bench, Color, desk, sofa } from './shapes.ts'
import { nameTag } from './names.ts'
import { chair, chairs } from './chair.ts'
import { addStool, room } from './room.ts'
import { height, setHeight, shelf } from './shelf.ts'
import { halve, lamp } from './lamp.ts'
import { panels } from './panels.ts'
import { sizes } from './sizes.ts'
import { oak, red, blue } from './materials.ts'
import { haze, skyDome } from './atmosphere.ts'
import { copy, door } from './doors.ts'
import { pendant } from './pendant.ts'
import { plant } from './plants.ts'
import { bed, onFloor } from './floors.ts'
import { cabinet } from './cabinet.ts'
import { wardrobe } from './wardrobe.ts'
import { THREE as three } from './library.ts'

oak.color.set('#ff0000')
setHeight(1)
sizes.wall = 2
if (height < 1) throw new Error('A changed value must be seen')

const [panel] = panels()
panel.material = red
panel.geometry.scale(1.1, 1, 1)
const sky = skyDome()
sky.material.color.set('#aa3333')
addStool('Stool west', -4)
addStool('Stool east', 4)
const pendants: THREE.Object3D[] = []
const closet = wardrobe()
closet.children[0].scale.multiplyScalar(0.5)
room.add(copy, door, pendant(pendants), plant('Fern', -3), plant('Palm', -3.5), cabinet(), closet, new three.Group())
onFloor(1, () => room.add(bed('Bed')))
pendants[0].position.y = 2
room.add(desk, bench, sofa(sofa.sizes.wide), chair('oak', 0), chair('okk', 1), shelf(), lamp(), panel, sky, haze)
for (const each of chairs) each.position.z = 3
halve()
Object.assign(room, { background: new Color() })
room.children.at(-3)!.name ||= nameTag('Panel')
export default room
`),
  'materials.ts': scene(`
export const oak = new THREE.MeshStandardMaterial({ color: '#c8a26b' })
export const red = new THREE.MeshStandardMaterial({ color: '#cc2222' })
export const blue = new THREE.MeshStandardMaterial({ color: '#2222cc' })
export const photo = new THREE.TextureLoader().load(new URL('./assets/photo.png', import.meta.url).href)
`),
  'assets/photo.png': 'still arriving when the model is ready',
  'names.ts': `let given = 0\nexport const nameTag = (kind: string) => kind + ' ' + ++given\n`,
  'shapes.ts': scene(`
import { oak } from './materials.ts'
export * from 'three'

const HEIGHT = 0.7
const SIZES = { small: 1.6, wide: 2.2 }

export const box = (name: string, width: number, height: number, depth: number, x = 0, z = 0) => {
  const made = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), oak)
  made.name = name
  made.position.set(x, height / 2, z)
  made.userData.type = 'fixture'
  return made
}

export const desk = new THREE.Group()
desk.name = 'Desk'
const addLeg = (x: number, height: number) => desk.add(box('', 0.05, height, 0.05, x, -1))
for (const x of [-1, 1]) addLeg(x, HEIGHT)

export const bench = new THREE.Group()
bench.name = 'Bench'
function part(x: number) {
  const leg = box('', 0.05, HEIGHT, 0.05, x, -2)
  bench.add(leg)
  return leg
}
const left = part(-1)
const right = part(1)

export const sofa = (width: number) => box('Sofa', width, 0.5, 0.9, 0, 1.5)
sofa.sizes = SIZES
`),
  'chair.ts': scene(`
import { nameTag } from './names.ts'
import { box } from './shapes.ts'
export const chairs: THREE.Object3D[] = []
export function chair(wood: string, x: number) {
  if (wood !== 'oak') console.warn('chair: unknown wood ' + wood)
  const made = box(nameTag('Chair'), 0.5, 0.5, 0.5, x)
  chairs.push(made)
  return made
}
`),
  'room.ts': scene(`
import { box } from './shapes.ts'
export const room = new THREE.Group()
room.name = 'Room'
export const addStool = (name: string, x: number) => { room.add(box(name, 0.4, 0.45, 0.4, x)) }
`),
  'shelf.ts': scene(`
import { box } from './shapes.ts'
export let height = 0.5
export function setHeight(next: number) { height = next }
export const shelf = () => box('Shelf', 1, height, 0.3, -2, -1.5)
`),
  'lamp.ts': scene(`
import { box } from './shapes.ts'
const lit: THREE.Object3D[] = []
export const lamp = () => {
  lit.push(box('Lamp', 0.3, 1.6, 0.3, 2, -1.5))
  return lit.at(-1)!
}
export const halve = () => lit.forEach(each => each.scale.set(1, 0.5, 1))
`),
  'sizes.ts': `export const sizes = { wall: 2.5 }\n`,
  'panels.ts': scene(`
import { box } from './shapes.ts'
import { sizes } from './sizes.ts'
export const panels = () => {
  const panel = box('', 2, sizes.wall, 0.1, 3, 0)
  panel.userData.paintable = true
  return [panel]
}
`),
  'library.ts': `import * as THREE from 'three'\nexport { THREE }\n`,
  'doors.ts': scene(`
import { box } from './shapes.ts'
export const door = box('Door', 0.9, 2, 0.05, -4, 2)
export const copy = door.clone()
copy.name = 'Door before it is cut'
door.scale.y = 0.5
`),
  'pendant.ts': scene(`
import { box } from './shapes.ts'
export function pendant(pendants: THREE.Object3D[]) {
  pendants.push(box('Pendant', 0.3, 0.3, 0.3, -1, 2.5))
  return pendants[0]
}
`),
  'dice.ts': scene(`
export function createDice(seed: number) {
  let state = seed
  return { next: () => (state = state * 16807 % 2147483647) / 2147483647 }
}
export class Dice {
  static rolled = 0
  #dice = createDice(3)
  next() { return this.#dice.next() + ++Dice.rolled / 10 }
}
`),
  'plants.ts': scene(`
import { box } from './shapes.ts'
import { createDice, Dice } from './dice.ts'
const tall = createDice(7)
const wide = new Dice()
export const plant = (name: string, x: number) => box(name, 0.2 + wide.next() / 5, 0.4 + tall.next(), 0.3, x, 3)
`),
  'floors.ts': scene(`
import { box } from './shapes.ts'
let floor = 0
export function onFloor(number: number, build: () => void) {
  floor = number
  build()
  floor = 0
}
export function bed(name: string) {
  const made = box(name, 1.4, 0.5, 2, 4, 2)
  made.position.y += floor * 0.3
  return made
}
`),
  'cabinet.ts': scene(`
import { box } from './shapes.ts'
export function cabinet() {
  const made = box('Cabinet', 0.6, 0.4, 0.4, 2, 3)
  setTimeout(() => made.add(box('Arrived later', 0.5, 0.8, 0.3)), 50)
  return made
}
`),
  'wardrobe.ts': scene(`
import { adjustable } from 'interior-designer'
import { box } from './shapes.ts'
export const wardrobe = () => adjustable({ width: { type: 'range', label: 'Width', default: 1, min: 0.5, max: 2 } }, ({ width }) => new THREE.Group().add(box('Wardrobe', width, 1.8, 0.6, 5, -2)))
`),
  'atmosphere.ts': scene(`
const mist = new THREE.MeshBasicMaterial({ color: '#99aabb' })
const thick = mist.clone()
export const haze = new THREE.Mesh(new THREE.PlaneGeometry(30, 4), thick)
haze.name = 'Haze'
haze.position.set(0, 2, -8)
haze.userData.type = 'backdrop'
export function skyDome() {
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ color: '#88aacc' }))
  sky.name = 'Sky'
  sky.position.set(0, 10, -12)
  sky.userData.type = 'backdrop'
  return sky
}
`),
}

const madeSince = (page: Page) => page.evaluate(() => {
  const global = globalThis as unknown as { made?: string[] }
  const made = global.made ?? []
  global.made = []
  return made
})

const picture = (page: Page) => page.locator('canvas').first().evaluate(async (canvas: HTMLCanvasElement) => {
  await new Promise(resolve => setTimeout(resolve, 1000))
  const paper = new OffscreenCanvas(320, 200).getContext('2d')!
  paper.drawImage(canvas, 0, 0, 320, 200)
  return [...paper.getImageData(0, 0, 320, 200).data]
})

const differing = (one: number[], other: number[]) => one.filter((value, index) => Math.abs(value - other[index]) > 20).length

async function openAgain(page: Page, project: Project, { renderedAt }: Status) {
  await page.reload()
  await page.getByText('Waiting for your AI…').waitFor()
  await expect.poll(async () => (await project.status())!.renderedAt > renderedAt, { timeout: 30_000 }).toBe(true)
  return (await project.status())!
}

const sizeOf = (status: Status, name: string) => status.objects?.find(object => object.name === name)?.size

test('an edit makes only what it touches again', async ({ page }) => {
  const project = await openProject(page, 'Swapping', { ...files, 'furniture/table.ts': tableInside })
  expect((await project.rendered()).alwaysRemade).toEqual([])
  await madeSince(page)

  await project.edit('materials.ts', materials.replace('#5a3d2b', '#6a4d3b'))
  expect(await madeSince(page)).toEqual(['walnut', 'Table'])

  await project.edit('furniture/chair.ts', files['furniture/chair.ts'].replace('width: 0.5', 'width: 0.6'))
  expect(await madeSince(page)).toEqual(['Chair west', 'Chair east'])

  const longer = await project.edit('scene.ts', files['scene.ts'].replace("chair('Chair east', 1.6)", "chair('Chair east', 1.7)"))
  expect(await madeSince(page)).toEqual(['Chair east'])
  expect(longer.objects?.find(({ name }) => name === 'Chair east')?.centre).toEqual([1.7, 0.225, 0])
})

test('a piece with settings and its copy are built again only when their own code or settings change', async ({ page }) => {
  const lamp = files['furniture/lamp.ts'].replace('  const pole', "  globalThis.made = [...globalThis.made ?? [], `Lamp ${height}`]\n  const pole")
  const placed = (height: number) => JSON.stringify({
    objects: { Lamp: { at: [0, 0, 0], turn: 0 }, 'Lamp (2)': { at: [1, 0, 0], turn: 0, copyOf: 'Lamp' } },
    props: { 'Lamp (2)': { height } },
  })
  const project = await openProject(page, 'Lamps', { ...files, 'furniture/lamp.ts': lamp, 'layout.json': placed(1.8) })
  await project.rendered()
  await madeSince(page)

  for (const width of ['0.6', '0.7', '0.8']) {
    await project.edit('furniture/chair.ts', files['furniture/chair.ts'].replace('width: 0.5', `width: ${width}`))
    expect((await madeSince(page)).filter(name => name.startsWith('Lamp'))).toEqual([])
  }

  const lower = await project.edit('layout.json', placed(1.2))
  expect(await madeSince(page)).toEqual(['Lamp 1.2'])
  expect(sizeOf(lower, 'Lamp (2)')?.[1]).toBe(1.2)

  const thicker = await project.edit('furniture/lamp.ts', lamp.replace('0.2, 0.2, height', '0.3, 0.3, height'))
  expect(sizeOf(thicker, 'Lamp')).toEqual([0.6, 1.5, 0.6])
  expect(sizeOf(thicker, 'Lamp (2)')).toEqual([0.6, 1.2, 0.6])
})

test('scene.ts gets a piece as its function makes it, and a copy gets the settings its code offers now', async ({ page }) => {
  const stool = (max: number) => scene(`
import { adjustable } from 'interior-designer'

const build = ({ height }: { height: number }) => {
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, height, 0.4).translate(0, height / 2, 0), new THREE.MeshStandardMaterial())
  seat.name = 'Stool'
  return seat
}

export const stool = () => adjustable({ height: { type: 'range', label: 'Height', default: 0.5, min: 0.4, max: ${max} } }, build)
`)
  const vase = (width: number) => scene(`
export function vase() {
  const vase = new THREE.Mesh(new THREE.BoxGeometry(${width}, 0.3, 0.1).translate(0, 0.15, 0), new THREE.MeshStandardMaterial())
  vase.name = 'Vase'
  return vase
}
`)
  const placed = (height: number) => JSON.stringify({
    objects: { Stool: { at: [0, 0, 0], turn: 0 }, 'Stool (2)': { at: [1, 0, 0], turn: 0, copyOf: 'Stool' } },
    props: { Stool: { height: 0.7 }, 'Stool (2)': { height } },
  })
  const project = await openProject(page, 'Stools', {
    'scene.ts': scene(`
import { stool } from './stool.ts'
import { vase } from './vase.ts'
const seat = stool()
const flowers = vase()
flowers.position.y = new THREE.Box3().setFromObject(seat).max.y
export default new THREE.Group().add(seat, flowers)
`),
    'stool.ts': stool(0.8),
    'vase.ts': vase(0.1),
    'layout.json': placed(0.6),
  })
  const heightOf = ({ objects }: Status) => objects?.find(({ name }) => name === 'Vase')?.centre[1]
  expect(heightOf(await project.rendered())).toBe(0.65)

  for (const width of [0.11, 0.12, 0.13]) {
    const edited = await project.edit('vase.ts', vase(width))
    expect(heightOf(edited)).toBe(0.65)
    expect(sizeOf(edited, 'Stool')?.[1]).toBe(0.7)
    expect(sizeOf(edited, 'Stool (2)')?.[1]).toBe(0.6)
  }

  await project.edit('stool.ts', stool(1.2))
  expect(sizeOf(await project.edit('layout.json', placed(1.1)), 'Stool (2)')?.[1]).toBe(1.1)
})

test('after edits, undos and mistakes the model is the same as after opening it again', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ colorScheme: 'dark' })
  const project = await openProject(page, 'Same as fresh', { ...files, 'layout.json': layout({ 'Wall -2.5': 'Green', 'Wall 4.5': 'Blue', Lamp: 'Red' }) })
  const opened = await project.rendered()
  expect(opened.logs.filter(({ text }) => text.includes('paints'))).toEqual([])
  expect(sizeOf(opened, 'Table')).toEqual([1.4, 0.7, 0.7])

  const longer = await project.edit('scene.ts', files['scene.ts'].replace('table(1)', 'table(1.5)'))
  expect(sizeOf(longer, 'Table')).toEqual([2.1, 0.7, 0.7])

  await project.edit('materials.ts', materials.replace('#5a3d2b', '#ff0000').replace('#c8a26b', '#00ff00'))
  expect((await project.edit('scene.ts', files['scene.ts'].replace('export default', 'oops()\nexport default'))).ok).toBe(false)
  await project.edit('scene.ts', files['scene.ts'].replace("  chair('Chair west', -1.6),\n", ''))
  await project.edit('scene.ts', files['scene.ts'])
  await project.edit('materials.ts', materials)
  const restored = await project.edit('layout.json', files['layout.json'])
  const swapped = await picture(page)

  const fresh = await openAgain(page, project, restored)
  expect(restored.objects).toEqual(fresh.objects)
  expect(restored.logs).toEqual(fresh.logs)
  expect(differing(swapped, await picture(page))).toBe(0)
})

test('however a project is written, an edit shows the same as opening it again', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ colorScheme: 'dark' })
  const project = await openProject(page, 'Any style', styles)
  const opened = await project.rendered()
  expect(opened.errors).toEqual([])
  expect(sizeOf(opened, 'Desk')).toEqual([2.05, 0.7, 0.05])
  expect(sizeOf(opened, 'Bench')).toEqual([2.05, 0.7, 0.05])
  expect(sizeOf(opened, 'Sofa')?.[0]).toBe(2.2)
  expect(sizeOf(opened, 'Shelf')?.[1]).toBe(1)
  expect(sizeOf(opened, 'Door')?.[1]).toBe(1)
  expect(sizeOf(opened, 'Door before it is cut')?.[1]).toBe(2)
  expect(opened.alwaysRemade).toEqual(expect.arrayContaining(['names.ts: given', 'chair.ts: chairs', 'lamp.ts: lit', 'shelf.ts: height', 'sizes.ts: sizes', 'room.ts: room']))

  await project.edit('chair.ts', styles['chair.ts'].replace('0.5, 0.5, 0.5', '0.4, 0.5, 0.5'))
  await project.edit('atmosphere.ts', styles['atmosphere.ts'].replace('PlaneGeometry(30, 4)', 'PlaneGeometry(30, 5)'))
  const edited = await project.edit('scene.ts', styles['scene.ts']
    .replace('setHeight(1)', 'setHeight(1.5)')
    .replace('sizes.wall = 2', 'sizes.wall = 2.2')
    .replace('panel.material = red', 'panel.material = blue')
    .replace("sky.material.color.set('#aa3333')", "sky.material.color.set('#3333aa')")
    .replace("oak.color.set('#ff0000')\n", '')
    .replace("'okk'", "'oak'")
    .replace('pendants[0].position.y = 2', 'pendants[0].position.y = 1.5')
    .replace('onFloor(1', 'onFloor(2'))
  const swapped = await picture(page)
  const fresh = await openAgain(page, project, edited)

  expect(edited.objects).toEqual(fresh.objects)
  expect(edited.logs).toEqual(fresh.logs)
  expect(edited.unused).toEqual([])
  expect(edited.alwaysRemade).toEqual(fresh.alwaysRemade)
  expect(differing(swapped, await picture(page))).toBe(0)
})

test('a mistake halfway through scene.ts leaves the last model whole on the screen', async ({ page }) => {
  const project = await openProject(page, 'Halfway', files)
  await project.rendered()
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Rug red')
  const before = await picture(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('details')).toBeHidden()

  const broken = await project.edit('scene.ts', files['scene.ts'].replace('export default', 'oops()\nexport default'))
  expect(broken.errors[0]).toMatchObject({ message: "Cannot find name 'oops'.", file: 'scene.ts' })

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Rug red')
  expect(differing(before, await picture(page))).toBe(0)
})

test('a mistake leaves the last model on the screen when the whole room comes out of one function', async ({ page }) => {
  const project = await openProject(page, 'One function', {
    'scene.ts': scene(`
import { home } from './home.ts'
const room = home()
export default room
`),
    'home.ts': scene(`
export const home = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: '#884422' })))
`),
  })
  await project.rendered()
  const before = await picture(page)

  const broken = await project.edit('scene.ts', scene(`
import { home } from './home.ts'
const room = home()
oops()
export default room
`))
  expect(broken.errors[0].message).toBe("Cannot find name 'oops'.")
  expect(differing(before, await picture(page))).toBe(0)
})

test('paint on a piece with settings follows layout.json after a visit to an older version', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const painted = layout({ Lamp: 'Green' })
  const project = await openProject(page, 'Older version', { ...files, 'layout.json': painted })
  await project.rendered()
  await project.edit('furniture/chair.ts', files['furniture/chair.ts'].replace('width: 0.5', 'width: 0.6'))
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(2)

  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'History' }).click()
  await page.getByTestId('history').getByRole('listitem').nth(1).click()
  await page.getByRole('button', { name: 'Back to now' }).click()
  await expect(page.getByRole('button', { name: 'Back to now' })).toBeHidden()
  await page.getByRole('button', { name: 'Close history' }).click()

  const green = await picture(page)
  const bare = await project.edit('layout.json', layout({}))
  const swapped = await picture(page)
  expect(differing(green, swapped)).toBeGreaterThan(0)

  await openAgain(page, project, bare)
  expect(differing(swapped, await picture(page))).toBe(0)
})

test.skip('an edit during a render leaves the lamps as bright as they were', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ colorScheme: 'light' })
  const chairs = scene(`
const HEIGHT = 0.5
export const chairs = () => [-2, 2].map(x => {
  const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, HEIGHT, 0.5), new THREE.MeshStandardMaterial())
  chair.position.x = x
  return chair
})
`)
  const project = await openProject(page, 'Lamps', {
    'scene.ts': scene(`
import { chairs } from './chairs.ts'
import { lamp } from './lamp.ts'
export default new THREE.Group().add(lamp(), ...chairs())
`),
    'lamp.ts': scene(`
export function lamp() {
  const light = new THREE.PointLight('#ffffff', 6)
  light.position.set(1, 1, 1)
  return new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshStandardMaterial({ color: '#884422' })).add(light)
}
`),
    'chairs.ts': chairs,
  })
  await project.rendered()
  const before = await middleOfScreen(page)

  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  await page.getByRole('button', { name: 'Render', exact: true }).click()
  await page.waitForTimeout(500)
  await project.edit('chairs.ts', chairs.replace('HEIGHT = 0.5', 'HEIGHT = 0.6'))
  const ready = page.getByRole('dialog', { name: 'Your picture is ready' })
  await expect(ready).toBeHidden()
  await expect(ready).toBeVisible({ timeout: 90_000 })
  await page.keyboard.press('Escape')
  await expect(ready).toBeHidden()

  await page.waitForTimeout(1000)
  expect(await middleOfScreen(page)).toEqual(before)
})

test('a file the code loads reaches the model when it shows up or changes, without an edit to the code', async ({ page }) => {
  const project = await openProject(page, 'Assets', {
    'scene.ts': scene(`
import { shelf } from './shelf.ts'
export default new THREE.Group().add(shelf())
`),
    'shelf.ts': scene(`
const response = await fetch(new URL('./assets/shelf.json', import.meta.url))
if (!response.ok) throw new Error('No measurements yet')
const { width } = await response.json()

export function shelf() {
  const board = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.3), new THREE.MeshStandardMaterial())
  board.name = 'Shelf'
  board.userData.type = 'fixture'
  return board
}
`),
  })
  expect((await project.rendered()).errors[0].message).toBe('No measurements yet')

  expect(sizeOf(await project.edit('assets/shelf.json', '{ "width": 1.2 }'), 'Shelf')?.[0]).toBe(1.2)
  expect(sizeOf(await project.edit('assets/shelf.json', '{ "width": 1.85 }'), 'Shelf')?.[0]).toBe(1.85)
})

test('files that import each other load, and follow an edit', async ({ page }) => {
  const project = await openProject(page, 'Circular', {
    'scene.ts': scene(`
import { shelf } from './shelf.ts'
export default shelf()
`),
    'shelf.ts': scene(`
import { thickness } from './sizes.ts'
export const width = () => 1.2
export function shelf() {
  const board = new THREE.Mesh(new THREE.BoxGeometry(width(), thickness(), 0.3), new THREE.MeshStandardMaterial())
  board.name = 'Shelf'
  board.userData.type = 'fixture'
  return board
}
`),
    'sizes.ts': `import { shelf, width } from './shelf.ts'\nexport const thickness = () => shelf.length + width() / 30\n`,
  })
  const opened = await project.rendered()
  expect(sizeOf(opened, 'Shelf')).toEqual([1.2, 0.04, 0.3])
  expect(opened.alwaysRemade).toEqual(['everything, because sizes.ts and a file it uses import each other'])

  const thicker = await project.edit('sizes.ts', `import { shelf, width } from './shelf.ts'\nexport const thickness = () => shelf.length + width() / 20\n`)
  expect(sizeOf(thicker, 'Shelf')).toEqual([1.2, 0.06, 0.3])
})

test('what a file logged stays in status.json for as long as the file is in the model', async ({ page }) => {
  const noisy = files['furniture/chair.ts'].replace('const SEAT', "console.log('seats are 45 high')\nconst SEAT")
  const project = await openProject(page, 'Logging', { ...files, 'furniture/chair.ts': noisy })
  const said = ({ logs }: Status) => logs.filter(({ level }) => level === 'log').map(({ text }) => text)
  expect(said(await project.rendered())).toEqual(['seats are 45 high'])

  expect(said(await project.edit('materials.ts', materials.replace('#5a3d2b', '#6a4d3b')))).toEqual(['seats are 45 high'])
  expect(said(await project.edit('furniture/chair.ts', files['furniture/chair.ts']))).toEqual([])
})
