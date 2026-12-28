import { expect, test } from '@playwright/test'
import { createPace } from '../src/viewer/pace'
import { middleOfPicture, middleOfScreen, openProject, pickQuality, scene, togglePlan } from './folder'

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

  return { walk, freeze, rest, choose: pace.choose, average: pace.average, level: () => pace.quality().level }
}

test('the level is decided once every 20 seconds, by the average of those 20', () => {
  const { walk, level } = walker()
  walk(19, 37)
  expect(level()).toBe(3)
  walk(3, 37)
  expect(level()).toBe(2)
  walk(16, 37)
  expect(level()).toBe(2)
  walk(5, 37)
  expect(level()).toBe(1)
})

test('40 frames a second is smooth enough to stay', () => {
  const { walk, level } = walker()
  walk(120, 40)
  expect(level()).toBe(3)
})

test('each smooth 20 seconds raises a level, on a screen that measures just under 40 a second too', () => {
  for (const smooth of [39.9, 90]) {
    const { walk, level } = walker()
    while (level() > 1) walk(1, 35)
    walk(15, smooth)
    expect(level()).toBe(1)
    walk(7, smooth)
    expect(level()).toBe(2)
    walk(21, smooth)
    expect(level()).toBe(3)
    walk(60, smooth)
    expect(level()).toBe(3)
  }
})

test('a level that turns out too heavy again is tried again later and later', () => {
  const { walk, level } = walker()
  const secondsAtBalanced = () => {
    let seconds = 0
    for (; level() === 2; seconds++) walk(1, 90)
    return seconds
  }
  walk(22, 20)
  expect(secondsAtBalanced()).toBeLessThan(23)
  walk(22, 20)
  expect(level()).toBe(2)
  expect(secondsAtBalanced()).toBeGreaterThan(36)
})

test('short slow stretches and spikes average out', () => {
  const { walk, freeze, level } = walker()
  for (let round = 0; round < 10; round++) {
    walk(12, 15)
    walk(8, 90)
  }
  for (let round = 0; round < 30; round++) {
    walk(2, 90)
    freeze(300)
  }
  expect(level()).toBe(3)
})

test('the average covers the last 20 seconds of moving, and nothing is measured once the person picks a level', () => {
  const { walk, rest, choose, average } = walker()
  expect(average()).toBeNull()
  walk(20, 120)
  walk(22, 80)
  expect(average()).toBe(80)
  rest(60)
  expect(average()).toBe(80)

  choose(3)
  walk(30, 20)
  expect(average()).toBeNull()
})

test('standing still between slow walks doesn’t count', () => {
  const { walk, rest, level } = walker()
  walk(11, 20)
  rest(60)
  expect(level()).toBe(3)
  walk(11, 20)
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

test('clicking the meter opens a popup, where you pick a level, which shows at once and is remembered', async ({ page }) => {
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
  const quality = page.getByRole('dialog', { name: 'Quality' })
  const slider = quality.getByRole('slider')
  await expect(quality).toContainText('Everything on')
  await expect(quality).toContainText('Average of the last 20 seconds')
  const top = async () => (await slider.boundingBox())!.y
  const before = await top()

  await slider.fill('2')
  await expect(quality).toContainText('Compared with Advanced')
  await expect(quality).not.toContainText('Average of the last 20 seconds')
  await slider.fill('1')
  await expect(quality).toContainText('Compared with Balanced')
  expect(await top()).toBe(before)
  await expect(meter).toHaveText(/lv1$/)
  await expect.poll(picture).not.toBe(advanced)

  await page.keyboard.press('Escape')
  await expect(quality).toBeHidden()
  await page.reload()
  await expect(meter).toHaveText(/lv1$/)
  await togglePlan(page)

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
