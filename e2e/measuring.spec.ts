import { expect, test, type Page } from '@playwright/test'
import { folder, note, openProject, scene, lookFromAbove, standInside, type Files } from './folder'

const spots = {
  'scene.ts': scene(`
const block = (name: string, size: THREE.Vector3Tuple, at: THREE.Vector3Tuple) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.set(...at)
  return mesh
}

export default new THREE.Group().add(
  block('Floor', [8, 0.1, 8], [0, -0.05, 0]),
  block('Table', [1, 1, 1], [1, 0.5, -2]),
)
`),
}

const movable = { ...spots, 'layout.json': JSON.stringify({ objects: { Table: { at: [1, 0.5, -2], turn: 0 } }, groups: {} }) }

const ON_THE_FLOOR = 'To-do 1'
const ON_THE_TABLE = 'To-do 2'

async function openSpots(page: Page, name: string, files: Files = spots) {
  const project = await openProject(page, name, files)
  await project.rendered()
  await project.fill(note('a', 'On the floor', { at: [-2, 0, 2], object: 'Floor' }))
  await expect(page.getByRole('button', { name: ON_THE_FLOOR, exact: true })).toBeVisible()
  await project.fill(note('b', 'On the table', { at: [1, 1, -2], object: 'Table' }))
  await expect(page.getByRole('button', { name: ON_THE_TABLE, exact: true })).toBeVisible()
  return project
}

async function pointAt(page: Page, pin: string) {
  const box = (await page.getByRole('button', { name: pin, exact: true }).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height + 13 }
}

async function clickAt(page: Page, pin: string) {
  const { x, y } = await pointAt(page, pin)
  await page.mouse.click(x, y)
}

async function planOf(page: Page) {
  const floor = await pointAt(page, ON_THE_FLOOR)
  const table = await pointAt(page, ON_THE_TABLE)
  const metre = (table.x - floor.x) / 3
  return { metre, at: (x: number, z: number) => ({ x: table.x + (x - 1) * metre, y: table.y + (z + 2) * metre }) }
}

async function clickBeside(page: Page, { x, y }: { x: number, y: number }, right: number, down: number) {
  await page.mouse.click(x + right, y + down)
}

const labels = (page: Page) => page.getByRole('group', { name: /measurement/i }).getByText(/^\d+ cm$/)

const measured = async (page: Page) => (await labels(page).allTextContents()).map(text => parseInt(text))

async function expectLength(page: Page, centimetres: number) {
  await expect.poll(async () => Math.abs((await measured(page))[0] - centimetres)).toBeLessThanOrEqual(3)
}

test('the plan measures across the floor between two clicks, and Shift keeps the line straight', async ({ page }) => {
  await openSpots(page, 'Measuring the plan')

  await page.getByRole('button', { name: 'Measure' }).click()
  await clickAt(page, ON_THE_FLOOR)
  const table = await pointAt(page, ON_THE_TABLE)
  await page.mouse.move(table.x, table.y)
  await expectLength(page, 500)

  await page.keyboard.down('Shift')
  await expectLength(page, 400)
  await page.mouse.click(table.x, table.y)
  await page.keyboard.up('Shift')

  await page.mouse.move(table.x - 60, table.y + 60)
  await expectLength(page, 400)
  await expect(labels(page)).toHaveCount(1)
  await expect(page.getByTestId('details')).toHaveCount(0)
})

test('in 3D the ruler measures heights too', async ({ page }) => {
  await openSpots(page, 'Measuring in 3D')
  await lookFromAbove(page)

  await page.keyboard.press('m')
  await clickAt(page, ON_THE_FLOOR)
  await clickAt(page, ON_THE_TABLE)
  await expectLength(page, 510)
})

test('the ruler catches corners and edges near the pointer, and Ctrl lets go of them', async ({ page }) => {
  await openSpots(page, 'Catching corners')
  const { at } = await planOf(page)

  await page.keyboard.press('m')
  await clickBeside(page, at(0.5, -2.5), -5, -4)
  await clickBeside(page, at(1.5, -2.5), 5, -4)
  await expect(labels(page)).toHaveText(['100 cm'])

  await clickBeside(page, at(0.5, -1.8), -4, 0)
  await page.keyboard.down('Shift')
  await clickBeside(page, at(1.5, -1.8), 4, 0)
  await page.keyboard.up('Shift')
  await expect(labels(page)).toHaveText(['100 cm', '100 cm'])

  await page.keyboard.down('Control')
  await clickBeside(page, at(0.5, -1.5), -5, 5)
  await clickBeside(page, at(1.5, -1.5), 5, 5)
  await page.keyboard.up('Control')
  await expect(labels(page)).toHaveCount(3)
  expect((await measured(page))[2]).toBeGreaterThan(105)
})

test('in 3D the ruler catches the corners of a piece with rounded edges', async ({ page }) => {
  await openSpots(page, 'Catching corners in 3D', {
    'scene.ts': `import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'\n${spots['scene.ts'].replace('THREE.BoxGeometry(...size)', 'RoundedBoxGeometry(...size, 4, 0.01)')}`,
  })
  await page.keyboard.press('m')
  const { at } = await planOf(page)
  await clickBeside(page, at(0.5, -1.5), -4, 4)
  await clickBeside(page, at(1.5, -1.5), 4, 4)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await standInside(page)
  await page.locator('body').press('s', { delay: 1000 })
  await expect(labels(page)).toHaveText(['100 cm'])
  const ends = await page.getByRole('group', { name: 'Measurements' }).locator('line').first().evaluate((line: SVGLineElement) => {
    const { left, top } = line.ownerSVGElement!.getBoundingClientRect()
    return [
      { x: left + line.x1.baseVal.value, y: top + line.y1.baseVal.value },
      { x: left + line.x2.baseVal.value, y: top + line.y2.baseVal.value },
    ]
  })

  await page.keyboard.press('m')
  await clickBeside(page, ends[0], 3, -4)
  await clickBeside(page, ends[1], -3, -4)
  await expect(labels(page)).toHaveText(['100 cm', '100 cm'])
})

test('a tape moves along with the furniture it was placed on', async ({ page }) => {
  const project = await openSpots(page, 'Moving a measured table', movable)
  const { at, metre } = await planOf(page)

  await page.keyboard.press('m')
  await clickAt(page, ON_THE_FLOOR)
  await clickAt(page, ON_THE_TABLE)
  await clickBeside(page, at(0.5, -2.5), -3, -3)
  await clickBeside(page, at(1.5, -2.5), 3, -3)
  await expect(labels(page)).toHaveCount(2)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  const grip = at(1.3, -1.7)
  await page.mouse.click(grip.x, grip.y)
  await page.mouse.move(grip.x, grip.y)
  await page.mouse.down()
  await page.mouse.move(grip.x + metre, grip.y, { steps: 12 })
  await expect.poll(async () => Math.abs((await measured(page))[0] - 566)).toBeLessThanOrEqual(6)
  expect((await measured(page))[1]).toBe(100)
  await page.mouse.up()

  await expect.poll(async () => (await project.layout()).objects.Table.at[0]).toBeGreaterThan(1.9)
  await page.reload()
  await expect.poll(async () => Math.abs((await measured(page))[0] - 566)).toBeLessThanOrEqual(6)
})

test('a straight tape stays straight when its furniture moves sideways', async ({ page }) => {
  await openSpots(page, 'Staying straight', movable)
  const { at, metre } = await planOf(page)

  await page.keyboard.press('m')
  await page.keyboard.down('Shift')
  await clickBeside(page, at(1.2, 1), 0, 0)
  await clickBeside(page, at(1.2, -1.5), 0, 3)
  await page.keyboard.up('Shift')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expectLength(page, 250)
  const before = (await labels(page).boundingBox())!

  const grip = at(0.8, -2.2)
  await page.mouse.click(grip.x, grip.y)
  await page.mouse.move(grip.x, grip.y)
  await page.mouse.down()
  await page.mouse.move(grip.x + metre, grip.y, { steps: 12 })
  await expect.poll(async () => (await labels(page).boundingBox())!.x - before.x).toBeGreaterThan(metre * 0.9)
  await expectLength(page, 250)
  await page.mouse.up()
})

test('a tape stays after the ruler is put away and the project reopens, but not in View', async ({ page }) => {
  const project = await openSpots(page, 'Keeping a tape')

  await page.keyboard.press('m')
  await clickAt(page, ON_THE_FLOOR)
  await clickAt(page, ON_THE_TABLE)
  await clickAt(page, ON_THE_FLOOR)
  const table = await pointAt(page, ON_THE_TABLE)
  await page.mouse.move(table.x, table.y + 60)
  await expect(labels(page)).toHaveCount(2)

  await page.keyboard.press('Escape')
  await expect(labels(page)).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Measure', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expectLength(page, 500)

  await page.keyboard.press('p')
  await expect(labels(page)).toHaveCount(0)
  await page.keyboard.press('p')
  await expect(labels(page)).toHaveCount(1)

  await expect.poll(async () => JSON.parse(await project.read('.studio/measurements.json') || '[]')).toHaveLength(1)
  await page.reload()
  await expectLength(page, 500)
})

test('clicking a tape’s label brings up an X that removes only that one, and Undo puts it back', async ({ page }) => {
  const project = await openSpots(page, 'Removing a tape')
  const table = await pointAt(page, ON_THE_TABLE)
  const remove = page.getByRole('button', { name: 'Remove measurement' })

  await page.keyboard.press('m')
  await clickAt(page, ON_THE_FLOOR)
  await clickAt(page, ON_THE_TABLE)
  await clickAt(page, ON_THE_FLOOR)
  await page.keyboard.down('Shift')
  await page.mouse.click(table.x, table.y)
  await page.keyboard.up('Shift')
  await expect(labels(page)).toHaveCount(2)
  await expect(remove).toHaveCount(0)

  await labels(page).first().click()
  await remove.click()
  await expect(labels(page)).toHaveCount(1)
  await expectLength(page, 400)
  await expect.poll(async () => JSON.parse((await project.read('.studio/measurements.json'))!)).toHaveLength(1)

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(labels(page)).toHaveCount(2)
})

test('a tape shows only on the floor it was placed on', async ({ page }) => {
  await openSpots(page, 'Measuring a floor', {
    'scene.ts': spots['scene.ts'].replace('  mesh.position.set(...at)\n', '  mesh.position.set(...at)\n  mesh.userData.level = name === "Table" ? 1 : 0\n'),
  })

  await page.keyboard.press('m')
  await clickAt(page, ON_THE_FLOOR)
  const start = await pointAt(page, ON_THE_FLOOR)
  await page.mouse.click(start.x + 200, start.y)
  await expect(labels(page)).toHaveCount(1)

  await page.getByRole('button', { name: '1st' }).click()
  await expect(labels(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Ground' }).click()
  await expect(labels(page)).toHaveCount(1)
})

test('adding a to-do puts the ruler away, and the ruler stops adding a to-do', async ({ page }) => {
  await openSpots(page, 'Taking turns')
  const ruler = page.getByRole('button', { name: 'Measure', exact: true })
  const placing = page.getByText('Click where the to-do goes')

  await page.keyboard.press('m')
  await expect(ruler).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('n')
  await expect(ruler).toHaveAttribute('aria-pressed', 'false')
  await expect(placing).toBeVisible()
  await page.keyboard.press('m')
  await expect(ruler).toHaveAttribute('aria-pressed', 'true')
  await expect(placing).toHaveCount(0)
})

test('saving the demo takes its tapes along, and the next demo starts without them', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo room' }).first().click()
  await folder(page, 'Demo room').rendered()
  await page.keyboard.press('m')
  await page.mouse.click(560, 400)
  await page.mouse.click(660, 400)
  await expect(labels(page)).toHaveCount(1)

  const notice = page.getByRole('complementary', { name: 'Save the demo' })
  await expect(notice).toContainText('Your changes are gone when you leave')
  await folder(page, 'My measured room').offerToPicker()
  await notice.getByRole('button', { name: 'Save to your computer' }).click()
  await expect(page.getByRole('banner')).toContainText('My measured room')
  await expect(labels(page)).toHaveCount(1)

  const demo = folder(page, 'Demo room')
  expect(JSON.parse((await demo.read('.studio/measurements.json'))!)).toHaveLength(1)
  await page.getByRole('button', { name: 'Switch project' }).click()
  await page.getByRole('button', { name: 'Try the demo room' }).first().click()
  await expect.poll(async () => JSON.parse((await demo.read('.studio/measurements.json'))!)).toEqual([])
})
