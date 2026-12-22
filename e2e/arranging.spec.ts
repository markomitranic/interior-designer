import { expect, test, type Locator, type Page } from '@playwright/test'
import { openProject, scene, togglePlan } from './folder'

const room = scene(`
globalThis.builds = (globalThis.builds ?? 0) + 1

const material = new THREE.MeshStandardMaterial()
const piece = (name, [width, height, depth]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0), material)
  mesh.name = name
  return mesh
}

const wall = (name, [width, depth], [x, z]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 2.5, depth), material)
  mesh.name = name
  mesh.position.set(x, 1.25, z)
  mesh.userData.wall = true
  mesh.userData.solid = true
  return mesh
}

const room = new THREE.Group()
room.add(
  wall('Wall N', [4.2, 0.1], [0, -2.05]),
  wall('Wall S', [4.2, 0.1], [0, 2.05]),
  wall('Wall W', [0.1, 4], [-2.05, 0]),
  wall('Wall E', [0.1, 4], [2.05, 0]),
  piece('Table 120×80', [1.2, 0.74, 0.8]),
  piece('Stool 40×40', [0.4, 0.45, 0.4]),
)
export default room
`)

const layoutOf = (stool: [number, number, number] = [1.2, 0, 1.2]) => `{
  "objects": {
    "Table 120×80": { "at": [0, 0, 0], "turn": 0 },
    "Stool 40×40": { "at": [${stool.join(', ')}], "turn": 0 }
  },
  "groups": {}
}
`

async function centre(page: Page) {
  const { width, height } = page.viewportSize()!
  return { x: width / 2, y: height / 2 }
}

async function drag(page: Page, from: { x: number, y: number }, by: { x: number, y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down({ button })
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 12 })
  await page.mouse.up({ button })
}

async function open(page: Page, name: string) {
  const project = await openProject(page, name, { 'scene.js': room, 'layout.json': layoutOf() })
  await project.rendered()
  return project
}

test('a piece the agent placed in layout.json stands there, and an entry that matches nothing is reported', async ({ page }) => {
  const project = await openProject(page, 'Placing', {
    'scene.js': room,
    'layout.json': JSON.stringify({
      objects: {
        'Table 120×80': { at: [0, 0, 0], turn: 0 },
        'Stool 40×40': { at: [1.2, 0, 1.2], turn: 90 },
        'Sideboard': { at: [1, 0, 1], turn: 0 },
      },
    }),
  })
  const status = await project.rendered()

  expect(status.objects?.find(({ name }) => name === 'Stool 40×40')?.centre).toEqual([1.2, 0.225, 1.2])
  expect(status.logs).toEqual([{ level: 'warn', text: 'layout.json places “Sideboard”, but nothing in the model has that name.' }])
})

test('dragging the selected piece in the plan moves it, and layout.json says where it went', async ({ page }) => {
  const project = await open(page, 'Moving')
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')
  await drag(page, middle, { x: 120, y: 0 })

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  const { objects } = await project.layout()
  expect(objects['Table 120×80'].at[2]).toBeCloseTo(0, 2)
  expect(objects['Table 120×80'].turn).toBe(0)
  expect(objects['Stool 40×40']).toEqual({ at: [1.2, 0, 1.2], turn: 0 })
  expect(await project.read('scene.js')).toBe(room)
})

test('a piece can be selected and moved from the To-dos tab too', async ({ page }) => {
  const project = await open(page, 'Moving from To-dos')
  const middle = await centre(page)
  await page.getByRole('button', { name: 'To-dos' }).click()

  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('sidebar')).toContainText('On Table 120×80')
  await drag(page, middle, { x: 120, y: 0 })

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
})

test('dragging something that isn’t selected pans the plan and moves nothing', async ({ page }) => {
  const project = await open(page, 'Panning')

  await drag(page, await centre(page), { x: 120, y: 0 })
  await page.waitForTimeout(800)

  expect(await project.read('layout.json')).toBe(layoutOf())
})

test('right-dragging the selected piece turns it where it stands', async ({ page }) => {
  const project = await open(page, 'Turning')
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await page.mouse.move(middle.x + 60, middle.y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(middle.x + 60, middle.y - 60, { steps: 6 })
  await page.mouse.move(middle.x, middle.y - 60, { steps: 6 })
  await page.mouse.up({ button: 'right' })

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].turn).toBeCloseTo(90, -1)
  const { at } = (await project.layout()).objects['Table 120×80']
  expect(at[0]).toBeCloseTo(0, 2)
  expect(at[2]).toBeCloseTo(0, 2)
})

test('turning snaps a crooked piece to 15° directions, and holding Ctrl frees it', async ({ page }) => {
  const project = await openProject(page, 'Snapping', { 'scene.js': room, 'layout.json': layoutOf().replace('"turn": 0', '"turn": 7') })
  await project.rendered()
  const middle = await centre(page)
  const label = page.locator('.reading')

  await page.mouse.click(middle.x, middle.y)
  await page.mouse.move(middle.x + 60, middle.y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(middle.x + 60, middle.y - 50, { steps: 6 })
  await expect(label).toHaveText('45°')

  await page.keyboard.down('Control')
  await expect(label).toHaveText('+40°')
  await page.keyboard.up('Control')
  await expect(label).toHaveText('45°')

  await page.mouse.move(middle.x + 5, middle.y - 60, { steps: 6 })
  await expect(label).toHaveText('90°')
  await page.mouse.up({ button: 'right' })

  await expect.poll(async () => (await project.layout()).objects['Table 120×80']).toEqual({ at: [0, 0, 0], turn: 90 })
})

async function middleOf(handle: Locator) {
  const { x, y, width, height } = (await handle.boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}

test('the two handles on the selected piece move it and turn it', async ({ page }) => {
  const project = await open(page, 'Handles')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)

  const move = page.getByRole('button', { name: 'Move', exact: true })
  await move.hover()
  await drag(page, await middleOf(move), { x: 120, y: 0 })
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  expect((await project.layout()).objects['Table 120×80'].turn).toBe(0)
  const { at } = (await project.layout()).objects['Table 120×80']

  const turn = page.getByRole('button', { name: 'Turn', exact: true })
  await turn.hover()
  await drag(page, await middleOf(turn), { x: -44, y: -90 })
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].turn).toBe(90)
  expect((await project.layout()).objects['Table 120×80'].at).toEqual(at)
})

test('clicking a handle picks the piece up until the next click, and Esc puts it back', async ({ page }) => {
  const project = await open(page, 'Picking up')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)
  const move = page.getByRole('button', { name: 'Move', exact: true })

  await move.click()
  await page.mouse.move(middle.x - 120, middle.y, { steps: 6 })
  await page.keyboard.press('Escape')
  await expect(move).toBeVisible()
  expect(await project.read('layout.json')).toBe(layoutOf())

  await move.click()
  await page.mouse.move(middle.x + 120, middle.y, { steps: 6 })
  await page.mouse.click(middle.x + 120, middle.y)
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')

  const { at } = (await project.layout()).objects['Table 120×80']
  await page.mouse.move(middle.x - 120, middle.y, { steps: 6 })
  await page.waitForTimeout(500)
  expect((await project.layout()).objects['Table 120×80'].at).toEqual(at)
})

test('in 3D a piece moves sideways and up or down with separate handles, and lands on what is under it', async ({ page }) => {
  const project = await openProject(page, 'Planes', {
    'scene.js': room.replace("  piece('Table", "  piece('Print 100×70', [1, 0.7, 0.03]),\n  piece('Vase Ø10', [0.1, 0.3, 0.1]),\n  piece('Table"),
    'layout.json': JSON.stringify({ objects: {
      'Table 120×80': { at: [0, 0, 0], turn: 0 },
      'Stool 40×40': { at: [1.2, 0, 1.2], turn: 0 },
      'Print 100×70': { at: [0, 1.2, -1.98], turn: 0 },
      'Vase Ø10': { at: [0, 1.1, 0], turn: 0 },
    }, groups: {} }),
  })
  await project.rendered()
  await togglePlan(page)
  const at = async (name: string) => (await project.layout()).objects[name].at
  const pick = async (name: string) => {
    await page.getByTestId('library').getByRole('button', { name }).click()
    await expect(page.getByTestId('details')).toContainText(name)
    await page.waitForTimeout(300)
  }
  const dragHandle = async (name: string, by: { x: number, y: number }) => {
    const handle = page.getByRole('button', { name, exact: true })
    await handle.hover()
    await drag(page, await middleOf(handle), by)
  }

  await pick('Print 100×70')
  await dragHandle('Raise or lower', { x: 40, y: -40 })
  await expect.poll(async () => (await at('Print 100×70'))[1]).toBeGreaterThan(1.3)
  const raised = await at('Print 100×70')
  expect([raised[0], raised[2]]).toEqual([0, -1.98])

  await dragHandle('Move sideways along the wall', { x: 40, y: -40 })
  await expect.poll(async () => (await at('Print 100×70'))[0]).toBeGreaterThan(0.1)
  expect((await at('Print 100×70'))[1]).toBe(raised[1])

  await pick('Table 120×80')
  await dragHandle('Move across the floor', { x: 0, y: -5 })
  await expect.poll(async () => at('Table 120×80')).not.toEqual([0, 0, 0])
  expect((await at('Table 120×80'))[1]).toBe(0)

  await dragHandle('Raise or lower', { x: 0, y: 200 })
  await page.waitForTimeout(500)
  expect((await at('Table 120×80'))[1]).toBe(0)

  await pick('Vase Ø10')
  await dragHandle('Raise or lower', { x: 0, y: 10 })
  await expect.poll(async () => (await at('Vase Ø10'))[1]).toBeLessThan(1.1)
  const lowered = (await at('Vase Ø10'))[1]
  const justAboveTheTable = Math.round((lowered - 0.76) / (1.1 - lowered) * 10)
  await dragHandle('Raise or lower', { x: 0, y: justAboveTheTable })
  await expect.poll(async () => (await at('Vase Ø10'))[1]).toBeCloseTo(0.74, 3)
})

test('⌘Z puts a move back, and ⇧⌘Z does it again', async ({ page }) => {
  const project = await open(page, 'Undoing')
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await drag(page, middle, { x: 120, y: 0 })
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  const moved = (await project.layout()).objects['Table 120×80'].at

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at).toEqual([0, 0, 0])

  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at).toEqual(moved)
})

test('when the agent changes only layout.json, the pieces move without the model being built again', async ({ page }) => {
  const project = await open(page, 'Agent moves')

  const status = await project.edit('layout.json', layoutOf([-1, 0, -1]))

  expect(status.objects?.find(({ name }) => name === 'Stool 40×40')?.centre).toEqual([-1, 0.225, -1])
  expect(await page.evaluate(() => (globalThis as { builds?: number }).builds)).toBe(1)
})

test('a run of moves is kept as one version in History', async ({ page }) => {
  const project = await open(page, 'Arranging history')
  const middle = await centre(page)
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(1)

  await page.mouse.click(middle.x, middle.y)
  await drag(page, middle, { x: 100, y: 0 })
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(2)

  await drag(page, { x: middle.x + 100, y: middle.y }, { x: 0, y: 80 })
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[2]).toBeGreaterThan(0.3)
  await page.waitForTimeout(1500)
  expect(await project.list('.studio/history')).toHaveLength(2)

  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(1)

  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(2)
})

test('shift-click selects more pieces, and grouped pieces are selected and moved together', async ({ page }) => {
  const project = await open(page, 'Grouping')
  const middle = await centre(page)
  const stool = await stoolOnScreen(page)

  await page.mouse.click(middle.x, middle.y)
  await page.keyboard.down('Shift')
  await page.mouse.click(stool.x, stool.y)
  await page.keyboard.up('Shift')
  await expect(page.getByTestId('details')).toContainText('2 objects')

  await page.getByRole('button', { name: 'Group' }).click()
  await expect.poll(async () => (await project.layout()).groups).toEqual({ 'Group 1': ['Table 120×80', 'Stool 40×40'] })

  await page.keyboard.press('Escape')
  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Group 1')

  await drag(page, middle, { x: -100, y: 0 })
  await expect.poll(async () => (await project.layout()).objects['Stool 40×40'].at[0]).toBeLessThan(1)
  expect((await project.layout()).objects['Table 120×80'].at[0]).toBeLessThan(-0.3)

  await page.getByRole('button', { name: 'Ungroup' }).click()
  await expect.poll(async () => (await project.layout()).groups).toEqual({})
})

test('double-clicking a piece of a group in the plan selects that piece alone', async ({ page }) => {
  const project = await openProject(page, 'Into a group', {
    'scene.js': room,
    'layout.json': layoutOf().replace('"groups": {}', '"groups": { "Corner": ["Table 120×80", "Stool 40×40"] }'),
  })
  await project.rendered()
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Corner')

  await page.mouse.dblclick(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')
  await expect(page.getByTestId('details')).toContainText('120 × 80 × 74 cm')
})

test('accepting an option takes the pieces of the other options out of layout.json', async ({ page }) => {
  const project = await openProject(page, 'Accepting a piece', {
    'scene.js': scene(`
import { decide } from 'interior-designer'

const piece = (name, width) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.45, 0.4), new THREE.MeshStandardMaterial())
  mesh.name = name
  return mesh
}

export default decide('Seat', {
  Stool: () => piece('Stool 40×40', 0.4),
  Bench: () => piece('Bench 120×40', 1.2),
})
`),
    'layout.json': JSON.stringify({ objects: { 'Stool 40×40': { at: [0, 0, 0], turn: 0 }, 'Bench 120×40': { at: [0, 0, 1], turn: 0 } }, groups: {} }),
  })
  await project.rendered()

  await page.getByRole('button', { name: 'Decisions' }).click()
  await page.getByRole('button', { name: 'B Bench' }).click()
  await page.getByRole('button', { name: 'Accept Bench' }).click()

  await expect.poll(async () => Object.keys((await project.layout()).objects)).toEqual(['Bench 120×40'])
})

test('a layout.json that can’t be read shows its error, and the arrangement comes back once it is fixed', async ({ page }) => {
  const project = await open(page, 'Broken layout')

  await project.write('layout.json', '{ "objects": { "Table 120×80": { "at": [0, 0, 0] }, } }')
  await expect(page.getByTestId('error')).toContainText('layout.json')

  await project.edit('layout.json', layoutOf([-1, 0, 1]))
  await expect(page.getByTestId('error')).toBeHidden()
  expect((await project.status())?.objects?.find(({ name }) => name === 'Stool 40×40')?.centre).toEqual([-1, 0.225, 1])
})

async function stoolOnScreen(page: Page) {
  const middle = await centre(page)
  const { height } = page.viewportSize()!
  const perMetre = height / 2 / 2.1 / 1.22
  return { x: middle.x + 1.2 * perMetre, y: middle.y + 1.2 * perMetre }
}

test('the page draws the whole crosshair, and the system takes over before a build can freeze it', async ({ page }) => {
  const project = await open(page, 'Crosshair')
  const stage = page.locator('.stage')
  const lines = page.locator('.crosshair-line.west')
  const { x, y } = await centre(page)

  await page.mouse.move(x, y)
  await expect(stage).toHaveCSS('cursor', 'none')
  await expect(lines).toBeVisible()

  await project.write('scene.js', `await new Promise(done => setTimeout(done, 1500))\n${room.replace(/^(import .*\n)/, '')}`.replace(/^/, "import * as THREE from 'three'\n"))
  await expect(stage).toHaveCSS('cursor', /^url\(.*\) 16 16, crosshair$/)
  await expect(lines).toBeHidden()

  await expect(stage).toHaveCSS('cursor', 'none')
  await expect(lines).toBeVisible()
})
