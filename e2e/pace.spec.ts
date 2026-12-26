import { expect, test } from '@playwright/test'
import { createPace } from '../src/viewer/pace'
import { middleOfPicture, middleOfScreen, openProject, pickQuality, scene } from './folder'

function walker() {
  const pace = createPace()
  let now = 0

  function walk(seconds: number, rate: number) {
    for (const end = now + seconds * 1000; now < end;) pace.count(now += 1000 / rate, true)
  }

  function freeze(length: number) {
    pace.count(now += length, true)
  }

  function rest(seconds: number) {
    for (const end = now + seconds * 1000; now < end;) pace.count(now += 1000 / 60, false)
  }

  return { walk, freeze, rest, level: () => pace.quality().level }
}

test('quality drops a level only after 10 slow seconds in a row', () => {
  const { walk, level } = walker()
  walk(9, 40)
  expect(level()).toBe(3)
  walk(2, 40)
  expect(level()).toBe(2)
})

test('spikes and shorter slow stretches change nothing', () => {
  const { walk, freeze, level } = walker()
  for (let round = 0; round < 10; round++) {
    walk(8, 20)
    walk(3, 60)
  }
  for (let round = 0; round < 30; round++) {
    walk(2, 60)
    freeze(300)
  }
  expect(level()).toBe(3)
})

test('level 2 holds at 40 frames a second, 10 seconds below 30 reach level 1, and it stays there', () => {
  const { walk, level } = walker()
  walk(60, 40)
  expect(level()).toBe(2)
  walk(12, 20)
  expect(level()).toBe(1)
  walk(60, 120)
  expect(level()).toBe(1)
})

test('stops between slow walks don’t start the count again, but don’t count either', () => {
  const { walk, rest, level } = walker()
  walk(6, 40)
  rest(60)
  expect(level()).toBe(3)
  walk(6, 40)
  expect(level()).toBe(2)
})

test('a level the person picked never changes by itself', () => {
  const pace = createPace()
  pace.choose(3)
  for (let now = 0; now < 60_000; now += 100) pace.count(now, true)
  expect(pace.quality().level).toBe(3)
})

test('long freezes don’t count as slow', () => {
  const { freeze, level } = walker()
  for (let round = 0; round < 60; round++) freeze(2000)
  expect(level()).toBe(3)
})

test('clicking the meter opens the Camera panel, where you pick a level, which shows at once and is remembered', async ({ page }) => {
  const project = await openProject(page, 'Meter', { 'scene.ts': scene(`
const paint = new THREE.MeshStandardMaterial()
const block = (size: THREE.Vector3Tuple, at: THREE.Vector3Tuple) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), paint)
  mesh.position.set(...at)
  return mesh
}
export default new THREE.Group().add(block([4, 0.1, 4], [0, 0, 0]), block([1, 1, 1], [0, 0.5, 0]))
`) })
  await project.rendered()
  const picture = () => page.evaluate(() => document.querySelector('canvas')!.toDataURL())
  const meter = page.locator('.frame-rate')
  await expect(meter).toHaveText(/^\d+ FPS \| lv3$/)
  await page.waitForTimeout(1500)
  const advanced = await picture()

  await meter.click()
  const quality = page.getByRole('region', { name: 'Quality' })
  const slider = quality.getByRole('slider')
  await expect(page.getByRole('button', { name: 'Camera', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await expect(quality).toContainText('Everything on')
  const top = async () => (await slider.boundingBox())!.y
  const before = await top()

  await slider.fill('2')
  await expect(quality).toContainText('Compared with Advanced')
  await slider.fill('1')
  await expect(quality).toContainText('Compared with Balanced')
  expect(await top()).toBe(before)
  await expect(meter).toHaveText(/lv1$/)
  await expect.poll(picture).not.toBe(advanced)

  await meter.click()
  await expect(quality).toBeVisible()
  await page.reload()
  await expect(meter).toHaveText(/lv1$/)

  await meter.click()
  await quality.getByRole('button', { name: 'Choose for me' }).click()
  await expect(meter).toHaveText(/lv3$/)
  await expect.poll(picture).toBe(advanced)
})

test('nothing casts a shadow at Minimal, not even in the agent’s pictures, and the shadows come back with the next level', async ({ page }) => {
  const project = await openProject(page, 'Shade', { 'scene.ts': scene(`
const slab = (y: number, material: THREE.Material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 8), material)
  mesh.position.y = y
  return mesh
}
export default new THREE.Group().add(
  slab(0, new THREE.MeshStandardMaterial({ color: '#808080' })),
  slab(1, new THREE.MeshStandardMaterial({ colorWrite: false, depthWrite: false })),
)
`) })
  await project.rendered()
  await page.waitForTimeout(1000)
  const brightness = async () => (await middleOfScreen(page)).green
  const inTheShade = await brightness()
  const inPicture = async () => {
    await project.write('.studio/look.json', JSON.stringify({ from: [0, 0.9, 0.1], at: [0, 0, 0] }))
    await expect.poll(() => project.read('.studio/look.json')).toBeNull()
    return (await middleOfPicture(page, project, 'look-1.png')).green
  }
  const picturedInTheShade = await inPicture()

  await pickQuality(page, 1)
  await expect.poll(brightness).toBeGreaterThan(inTheShade + 15)
  expect(await inPicture()).toBeGreaterThan(picturedInTheShade + 15)
  await pickQuality(page, 2)
  await expect.poll(async () => Math.abs(await brightness() - inTheShade)).toBeLessThan(5)
})
