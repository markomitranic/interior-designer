import { expect, test, type Page } from '@playwright/test'
import { middleOfPicture, middleOfScreen, openProject, pickQuality, scene, lookFromAbove, standInside, type Project } from './folder'

const roomWith = (glass: string) => scene(`
const silver = new THREE.MeshStandardMaterial({ color: '#f2f4f4', metalness: 1, roughness: 0 })
silver.userData.mirror = true

const block = (name: string, size: THREE.Vector3Tuple, at: THREE.Vector3Tuple, material: THREE.Material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
  mesh.name = name
  mesh.position.set(...at)
  return mesh
}
const paint = (color: string) => new THREE.MeshBasicMaterial({ color })

const mirror = ${glass}
mirror.name = 'Mirror'
mirror.position.set(0, 1.5, 0)

const wall = block('Wall', [6, 3, 0.1], [0, 1.5, -0.1], paint('#808080'))
wall.userData.type = 'wall'

export default new THREE.Group().add(
  mirror,
  wall,
  block('Red cupboard', [2, 3, 0.4], [2, 1.5, 4], paint('#ff0000')),
  block('Blue cupboard', [2, 3, 0.4], [-2, 1.5, 4], paint('#0000ff')),
  block('Green cupboard', [6, 3, 0.4], [0, 1.5, -2], paint('#00ff00')),
)
`)

const glass = 'new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.004), silver)'

async function middleFrom(page: Page, project: Project, from: number[]) {
  await project.write('.studio/look.json', JSON.stringify([{ from, at: [0, 1.5, 0] }]))
  await expect.poll(() => project.read('.studio/look.json'), { timeout: 20_000 }).toBeNull()
  return middleOfPicture(page, project, 'look-1.png')
}

test('a mirror shows what stands in front of it, on the side a real one would', async ({ page }) => {
  const project = await openProject(page, 'Mirror', { 'scene.ts': roomWith(glass) })
  expect((await project.rendered()).logs).toEqual([])

  const fromTheLeft = await middleFrom(page, project, [-1, 1.5, 2])
  expect(fromTheLeft.red).toBeGreaterThan(150)
  expect(fromTheLeft.blue).toBeLessThan(60)
  expect(fromTheLeft.green).toBeLessThan(60)

  const fromTheRight = await middleFrom(page, project, [1, 1.5, 2])
  expect(fromTheRight.blue).toBeGreaterThan(150)
  expect(fromTheRight.red).toBeLessThan(60)
  expect(fromTheRight.green).toBeLessThan(60)
})

test('the person sees the reflection on screen, still does once the picture settles, while they move at Balanced, and at Minimal', async ({ page }) => {
  const project = await openProject(page, 'Hall mirror', { 'scene.ts': scene(`
const silver = new THREE.MeshStandardMaterial({ color: '#f2f4f4', metalness: 1, roughness: 0 })
silver.userData.mirror = true
const mirror = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.004), silver)
mirror.name = 'Mirror'
mirror.position.y = 2.5

const room = new THREE.Mesh(new THREE.SphereGeometry(200), new THREE.MeshBasicMaterial({ color: '#ff0000', side: THREE.BackSide }))
room.name = 'Red room'
room.userData.type = 'backdrop'
export default new THREE.Group().add(mirror, room)
`) })
  await project.rendered()
  await lookFromAbove(page)
  await page.waitForTimeout(1000)

  const { red, green, blue } = await middleOfScreen(page)
  expect(red).toBeGreaterThan(150)
  expect(Math.max(green, blue)).toBeLessThan(60)

  await pickQuality(page, 2)
  await page.waitForTimeout(1000)
  const { x, y, width, height } = (await page.locator('canvas').first().boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  const brightest = brightestOfNextFrames(page, 30)
  await page.mouse.move(x + width / 2 + 60, y + height / 2, { steps: 20 })
  expect(await brightest).toBeLessThan(60)
  await page.mouse.up()

  await pickQuality(page, 1)
  await page.waitForTimeout(1000)
  expect((await middleOfScreen(page)).green).toBeLessThan(60)
})

const spreadAboveMiddle = (page: Page) => page.evaluate(() => {
  const screen = document.querySelector('canvas')!
  const pen = new OffscreenCanvas(300, 150).getContext('2d')!
  pen.drawImage(screen, 150 - screen.width / 2, 150 - screen.height / 2)
  const { data } = pen.getImageData(0, 0, 300, 150)
  const greens = Array.from({ length: 300 * 150 }, (_, spot) => data[spot * 4 + 1])
  return Math.max(...greens) - Math.min(...greens)
})

const brightestOfNextFrames = (page: Page, frames: number) => page.evaluate(async frames => {
  const screen = document.querySelector('canvas')!
  const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  let brightest = 0
  for (let frame = 0; frame < frames; frame++) {
    await new Promise(requestAnimationFrame)
    pen.drawImage(screen, -screen.width / 2, -screen.height / 2)
    brightest = Math.max(brightest, pen.getImageData(0, 0, 1, 1).data[1])
  }
  return brightest
}, frames)

const wallWithMirror = (depth: number) => scene(`
const silver = new THREE.MeshStandardMaterial({ color: '#f2f4f4', metalness: 1, roughness: 0 })
silver.userData.mirror = true
const mirror = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.004), silver)
mirror.name = 'Mirror'
mirror.position.z = ${depth}

const partition = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.05), new THREE.MeshBasicMaterial({ color: '#0000ff' }))
partition.name = 'Partition'

const room = new THREE.Mesh(new THREE.SphereGeometry(200), new THREE.MeshBasicMaterial({ color: '#ff0000', side: THREE.BackSide }))
room.name = 'Red room'
room.userData.type = 'backdrop'
export default new THREE.Group().add(mirror, partition, room)
`)

test('a mirror without a reflection, as in the floor plan, is an even grey, with no bright lamps in it', async ({ page }) => {
  const project = await openProject(page, 'Dull mirror', { 'scene.ts': scene(`
const silver = new THREE.MeshStandardMaterial({ color: '#f2f4f4', metalness: 1, roughness: 0 })
silver.userData.mirror = true
const mirror = new THREE.Mesh(new THREE.BoxGeometry(4, 0.004, 4), silver)
mirror.name = 'Mirror'
export default new THREE.Group().add(mirror)
`) })
  await project.rendered()
  await page.waitForTimeout(1000)
  expect(await spreadAboveMiddle(page)).toBeLessThan(30)
  expect((await middleOfScreen(page)).green).toBeLessThan(180)
})

test('looking for a mirror behind a wall never draws on the wall, even when the graphics card ignores the colour mask', async ({ page }) => {
  await page.addInitScript(() => { WebGL2RenderingContext.prototype.colorMask = () => {} })
  const project = await openProject(page, 'Hidden mirror', { 'scene.ts': wallWithMirror(-0.1) })
  await project.rendered()
  await lookFromAbove(page)
  await page.keyboard.press('w')
  expect(await brightestOfNextFrames(page, 30)).toBeLessThan(60)
})

test('a mirror on a wall keeps its reflection when you come right up to it', async ({ page }) => {
  const project = await openProject(page, 'Close mirror', { 'scene.ts': wallWithMirror(0.03) })
  await project.rendered()
  await standInside(page)
  await page.keyboard.press('s', { delay: 1500 })
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press('w', { delay: 20 })
    expect(await brightestOfNextFrames(page, 6)).toBeLessThan(60)
  }
})

test('the agent hears about a mirror that isn’t flat', async ({ page }) => {
  const project = await openProject(page, 'Ball', { 'scene.ts': roomWith('new THREE.Mesh(new THREE.SphereGeometry(0.5), silver)') })
  const { logs } = await project.rendered()
  expect(logs).toEqual([{ level: 'warn', text: expect.stringContaining('part of “Mirror” that has it is curved') }])
})
