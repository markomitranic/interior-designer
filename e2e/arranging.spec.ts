import { expect, test, type Locator, type Page } from '@playwright/test'
import { openLibrary, openProject, scene, lookFromAbove } from './folder'

const room = scene(`
import type { HeldBy } from 'interior-designer'

declare global { var builds: number | undefined }
globalThis.builds = (globalThis.builds ?? 0) + 1

const material = new THREE.MeshStandardMaterial()
const piece = (name: string, [width, height, depth]: THREE.Vector3Tuple, heldBy: HeldBy = 'floor') => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0), material)
  mesh.name = name
  mesh.userData.heldBy = heldBy
  return mesh
}

const wall = (name: string, [width, depth]: [number, number], [x, z]: [number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 2.5, depth), material)
  mesh.name = name
  mesh.position.set(x, 1.25, z)
  mesh.userData.type = 'wall'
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
  const project = await openProject(page, name, { 'scene.ts': room, 'layout.json': layoutOf() })
  await project.rendered()
  return project
}

test('a piece the agent placed in layout.json stands there, and an entry that matches nothing is reported', async ({ page }) => {
  const project = await openProject(page, 'Placing', {
    'scene.ts': room,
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
  expect(await project.read('scene.ts')).toBe(room)
})

test('a piece the agent moves while the person drags another one keeps its new place', async ({ page }) => {
  const project = await open(page, 'Moving together')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')

  await page.mouse.down()
  await page.mouse.move(middle.x + 120, middle.y, { steps: 12 })
  await project.write('layout.json', layoutOf([-1.2, 0, 1.2]))
  await page.mouse.up()

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  expect((await project.layout()).objects['Stool 40×40'].at).toEqual([-1.2, 0, 1.2])
  await expect.poll(async () => (await project.status())?.objects?.find(({ name }) => name === 'Stool 40×40')?.centre).toEqual([-1.2, 0.225, 1.2])
})

test('selecting a piece points the message box at it, and it still moves', async ({ page }) => {
  const project = await open(page, 'Pointing and moving')
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByRole('list', { name: 'Attached objects' })).toHaveText('Table 120×80')
  await drag(page, middle, { x: 120, y: 0 })

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
})

test('dragging something that isn’t selected pans the plan and moves nothing', async ({ page }) => {
  const project = await open(page, 'Panning')

  await drag(page, await centre(page), { x: 120, y: 0 })
  await page.waitForTimeout(800)

  expect(await project.read('layout.json')).toBe(layoutOf())
})

test('dragging the selected piece with Alt turns it where it stands', async ({ page }) => {
  const project = await open(page, 'Turning')
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await page.mouse.move(middle.x + 60, middle.y)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  await page.mouse.move(middle.x + 60, middle.y - 60, { steps: 6 })
  await page.mouse.move(middle.x, middle.y - 60, { steps: 6 })
  await page.mouse.up()
  await page.keyboard.up('Alt')

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].turn).toBeCloseTo(90, -1)
  const { at } = (await project.layout()).objects['Table 120×80']
  expect(at[0]).toBeCloseTo(0, 2)
  expect(at[2]).toBeCloseTo(0, 2)
})

test('turning snaps a crooked piece to 15° directions, and holding Ctrl frees it', async ({ page }) => {
  const project = await openProject(page, 'Snapping', { 'scene.ts': room, 'layout.json': layoutOf().replace('"turn": 0', '"turn": 7') })
  await project.rendered()
  const middle = await centre(page)
  const label = page.locator('.reading')

  await page.mouse.click(middle.x, middle.y)
  await page.mouse.move(middle.x + 60, middle.y)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  await page.mouse.move(middle.x + 60, middle.y - 50, { steps: 6 })
  await expect(label).toHaveText('45°')

  await page.keyboard.down('Control')
  await expect(label).toHaveText('+40°')
  await page.keyboard.up('Control')
  await expect(label).toHaveText('45°')

  await page.mouse.move(middle.x + 5, middle.y - 60, { steps: 6 })
  await expect(label).toHaveText('90°')
  await page.mouse.up()
  await page.keyboard.up('Alt')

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

test('in 3D too, a piece turns the way the mouse circles around it', async ({ page }) => {
  const project = await open(page, 'Circling')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)
  await lookFromAbove(page)
  const turn = page.getByRole('button', { name: 'Turn', exact: true })
  const reading = page.locator('.reading')

  const circleTo = async (x: number, y: number, label: RegExp) => {
    await turn.hover()
    const from = await middleOf(turn)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + x, from.y + y, { steps: 12 })
    await expect(reading).toHaveText(label)
    await page.keyboard.press('Escape')
    await page.mouse.up()
  }

  await circleTo(-149, -42, /^-(75|90|105)°$/)
  await circleTo(57, -110, /^(75|90|105)°$/)
  expect(await project.read('layout.json')).toBe(layoutOf())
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

test('in 3D a picture moves along its wall and up or down, a table only across the floor, and a vase onto what is under it', async ({ page }) => {
  const project = await openProject(page, 'Planes', {
    'scene.ts': room.replace("  piece('Table", "  piece('Print 100×70', [1, 0.7, 0.03], 'wall'),\n  piece('Vase Ø10', [0.1, 0.3, 0.1], 'surface'),\n  piece('Table"),
    'layout.json': JSON.stringify({ objects: {
      'Table 120×80': { at: [0, 0, 0], turn: 0 },
      'Stool 40×40': { at: [1.2, 0, 1.2], turn: 0 },
      'Print 100×70': { at: [0, 1.2, -1.98], turn: 0 },
      'Vase Ø10': { at: [0, 0.74, 0], turn: 0 },
    }, groups: {} }),
  })
  await project.rendered()
  await openLibrary(page)
  await lookFromAbove(page)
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

  await expect(page.getByRole('button', { name: 'Raise or lower' })).toHaveCount(0)

  await pick('Vase Ø10')
  await expect(page.getByRole('button', { name: 'Raise or lower' })).toHaveCount(0)
  await dragHandle('Move across the floor', { x: 200, y: 0 })
  await expect.poll(async () => (await at('Vase Ø10'))[0]).toBeGreaterThan(0.6)
  expect((await at('Vase Ø10'))[1]).toBe(0)

  await dragHandle('Move across the floor', { x: -200, y: 0 })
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

test('undo takes back the person’s own moves only, also after the agent changed layout.json', async ({ page }) => {
  const project = await open(page, 'Undoing beside the agent')
  const middle = await centre(page)
  const placed = async (name: string) => (await project.layout()).objects[name].at
  const table = () => placed('Table 120×80')

  await page.mouse.click(middle.x, middle.y)
  await drag(page, middle, { x: 100, y: 0 })
  await expect.poll(async () => (await table())[0]).toBeGreaterThan(0.4)
  const once = await table()
  await drag(page, { x: middle.x + 100, y: middle.y }, { x: 0, y: 80 })
  await expect.poll(async () => (await table())[2]).toBeGreaterThan(0.3)
  const twice = await table()

  const { objects, groups } = await project.layout()
  const agents = { 'Stool 40×40': { at: [-1, 0, -1], turn: 0 }, 'Table 120×80': objects['Table 120×80'], 'Stool 40×40 (2)': { at: [-1, 0, 1], turn: 0, copyOf: 'Stool 40×40' } }
  await project.edit('layout.json', JSON.stringify({ objects: agents, groups }))

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(table).toEqual(once)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(table).toEqual([0, 0, 0])
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  expect(await placed('Stool 40×40')).toEqual([-1, 0, -1])
  expect(await placed('Stool 40×40 (2)')).toEqual([-1, 0, 1])

  await project.edit('layout.json', JSON.stringify({ objects: { ...(await project.layout()).objects, 'Stool 40×40': { at: [-1.2, 0, -1], turn: 0 } }, groups }))
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(table).toEqual(twice)
  await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled()
  expect(await placed('Stool 40×40')).toEqual([-1.2, 0, -1])
})

test('undo skips a move the agent has replaced', async ({ page }) => {
  const project = await open(page, 'Undoing what is gone')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)
  await drag(page, middle, { x: 100, y: 0 })
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.4)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()

  await project.edit('layout.json', layoutOf().replace('[0, 0, 0]', '[-0.5, 0, 0]'))
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('a run of moves keeps one older copy of layout.json, from before the first', async ({ page }) => {
  const project = await open(page, 'Arranging')
  const middle = await centre(page)

  await page.mouse.click(middle.x, middle.y)
  await drag(page, middle, { x: 100, y: 0 })
  await expect.poll(async () => (await project.list('.studio/replaced')).length).toBe(1)

  await drag(page, { x: middle.x + 100, y: middle.y }, { x: 0, y: 80 })
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[2]).toBeGreaterThan(0.3)
  await page.waitForTimeout(1500)
  const [save, ...others] = await project.list('.studio/replaced')
  expect(others).toEqual([])
  expect(await project.read(`.studio/replaced/${save}/layout.json`)).toBe(layoutOf())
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
    'scene.ts': room,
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

test('keeping an option takes the pieces of the other options out of layout.json, and Undo puts them back', async ({ page }) => {
  const project = await openProject(page, 'Accepting a piece', {
    'scene.ts': scene(`
import { decide } from 'interior-designer'

const piece = (name: string, width: number) => {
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

  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'Bench', exact: true }).click()
  await page.getByRole('button', { name: 'Keep Bench' }).click()

  await expect.poll(async () => Object.keys((await project.layout()).objects)).toEqual(['Bench 120×40'])

  await page.waitForTimeout(1500)
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => Object.keys((await project.layout()).objects)).toEqual(['Stool 40×40', 'Bench 120×40'])
  await page.getByRole('button', { name: 'Choose' }).click()
  await expect(page.getByRole('button', { name: 'Keep Bench' })).toBeVisible()
})

test('a layout.json that can’t be read shows its error, and the arrangement comes back once it is fixed', async ({ page }) => {
  const project = await open(page, 'Broken layout')

  await project.write('layout.json', '{ "objects": { "Table 120×80": { "at": [0, 0, 0] }, } }')
  await expect(page.getByTestId('error')).toContainText('layout.json')

  await project.edit('layout.json', layoutOf([-1, 0, 1]))
  await expect(page.getByTestId('error')).toBeHidden()
  expect((await project.status())?.objects?.find(({ name }) => name === 'Stool 40×40')?.centre).toEqual([-1, 0.225, 1])
})

test('a mistake in layout.json is left for the agent to fix, and what the person moved meanwhile is saved after it', async ({ page }) => {
  const project = await open(page, 'Moving past a mistake')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')

  const mistaken = layoutOf([-1.2, 0, 1.2]).replace('"groups": {}', '"groups": {},')
  await project.write('layout.json', mistaken)
  await drag(page, middle, { x: 120, y: 0 })
  await expect(page.getByTestId('error')).toContainText('layout.json')
  expect(await project.read('layout.json')).toBe(mistaken)

  await project.write('layout.json', layoutOf([-1.2, 0, 1.2]))
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  expect((await project.layout()).objects['Stool 40×40'].at).toEqual([-1.2, 0, 1.2])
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
  const lines = page.locator('.crosshair-x')
  const { x, y } = await centre(page)

  await page.mouse.move(x, y)
  await expect(stage).toHaveCSS('cursor', 'none')
  await expect(lines).toBeVisible()

  await project.write('scene.ts', `await new Promise(done => setTimeout(done, 1500))\n${room.replace(/^(import .*\n)/, '')}`.replace(/^/, "import * as THREE from 'three'\n"))
  await expect(stage).toHaveCSS('cursor', /^url\(.*\) 16 16, crosshair$/)
  await expect(lines).toBeHidden()

  await expect(stage).toHaveCSS('cursor', 'none')
  await expect(lines).toBeVisible()
})

test('a wall holds a piece until it is pushed on through, and what it then runs into is named only while it is selected', async ({ page }) => {
  const project = await open(page, 'Wall holds')
  const stool = await stoolOnScreen(page)
  const x = async () => (await project.layout()).objects['Stool 40×40'].at[0]
  const clash = page.locator('.clash')
  await page.mouse.click(stool.x, stool.y)

  await drag(page, stool, { x: 105, y: 0 })
  await expect.poll(x).toBeCloseTo(1.796, 3)
  await expect(clash).toHaveCount(0)

  const held = { x: stool.x + 93, y: stool.y }
  await drag(page, held, { x: -8, y: 0 })
  await expect.poll(x).toBeLessThan(1.77)
  expect(await x()).toBeGreaterThan(1.71)

  await drag(page, held, { x: 55, y: 0 })
  await expect.poll(x).toBeGreaterThan(2)
  await expect(clash).toHaveText('Wall')

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('details')).toBeHidden()
  await expect(clash).toHaveCount(0)
})

test('a piece pushed through a wall is not grabbed again until it is clear of it', async ({ page }) => {
  const project = await open(page, 'Halfway through')
  const middle = await centre(page)
  await page.mouse.click(middle.x, middle.y)
  const { y } = await stoolOnScreen(page)
  const toTheWall = (y - middle.y) / 1.2 * 1.6

  await page.mouse.move(middle.x, middle.y)
  await page.mouse.down()
  await page.mouse.move(middle.x, middle.y - toTheWall - 45, { steps: 20 })
  await page.mouse.move(middle.x, middle.y - toTheWall - 15, { steps: 10 })
  await page.mouse.up()

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[2]).toBeLessThan(-1.65)
  await expect(page.locator('.clash')).toHaveText('Wall')
})

test('holding Ctrl moves a piece into a wall without being held', async ({ page }) => {
  const project = await open(page, 'Wall ignored')
  const stool = await stoolOnScreen(page)
  await page.mouse.click(stool.x, stool.y)

  await page.mouse.move(stool.x, stool.y)
  await page.mouse.down()
  await page.keyboard.down('Control')
  await page.mouse.move(stool.x + 105, stool.y, { steps: 12 })
  await page.mouse.up()
  await page.keyboard.up('Control')

  await expect.poll(async () => (await project.layout()).objects['Stool 40×40'].at[0]).toBeGreaterThan(1.83)
})

test('a chair under a table is only a collision where the two really touch', async ({ page }) => {
  const project = await openProject(page, 'Under the table', {
    'scene.ts': room.replace("  piece('Table 120×80', [1.2, 0.74, 0.8]),", "  desk(),").replace('const room = new', `const desk = () => {
  const group = new THREE.Group()
  group.name = 'Table 120×80'
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.8), material)
  top.position.y = 0.72
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), material)
  leg.position.set(-0.55, 0.35, 0)
  group.add(top, leg)
  return group
}

const room = new`),
    'layout.json': layoutOf([-0.5, 0, 0]),
  })
  await project.rendered()
  await openLibrary(page)
  const clash = page.locator('.clash')
  await page.getByTestId('library').getByRole('button', { name: 'Stool 40×40' }).click()
  await expect(clash).toHaveText('Table 120×80')

  await project.edit('layout.json', layoutOf([0.2, 0, 0]))
  await expect(clash).toHaveCount(0)
})

test('what stands on a shelf is no collision, whichever of the two is selected', async ({ page }) => {
  const shelves = (at: number[]) => JSON.stringify({ objects: { 'Bookcase 100×200': { at: [0, 0, 0], turn: 0 }, 'Vase Ø12': { at, turn: 0 } }, groups: {} })
  const project = await openProject(page, 'On a shelf', {
    'scene.ts': scene(`
const material = new THREE.MeshStandardMaterial()
const box = ([width, height, depth]: THREE.Vector3Tuple, [x, y, z]: THREE.Vector3Tuple) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material)
  mesh.position.set(x, y, z)
  return mesh
}

const bookcase = new THREE.Group()
bookcase.name = 'Bookcase 100×200'
bookcase.add(box([0.02, 2, 0.4], [-0.5, 1, 0]), box([0.02, 2, 0.4], [0.5, 1, 0]), box([1, 0.02, 0.4], [0, 0.09, 0]), box([1, 0.02, 0.4], [0, 1.99, 0]))
const vase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12).translate(0, 0.15, 0), material)
vase.name = 'Vase Ø12'
export default new THREE.Group().add(bookcase, vase)
`),
    'layout.json': shelves([0.48, 0.1, 0]),
  })
  await project.rendered()
  await openLibrary(page)
  const clash = page.locator('.clash')
  const library = page.getByTestId('library')

  await library.getByRole('button', { name: 'Bookcase 100×200' }).click()
  await expect(clash).toHaveText('Vase Ø12')
  await project.edit('layout.json', shelves([0, 0.1, 0]))
  await expect(clash).toHaveCount(0)

  await library.getByRole('button', { name: 'Vase Ø12' }).click()
  await expect(page.getByTestId('details')).toContainText('Vase Ø12')
  await expect(clash).toHaveCount(0)
})

test('a cable that hangs clear behind a cabinet is no collision, and one that runs through it is', async ({ page }) => {
  const lampAt = (z: number) => JSON.stringify({ objects: { 'Cabinet 100×40': { at: [0, 0, 0], turn: 0 }, 'Lamp Ø20': { at: [0, 0.6, z], turn: 0 } }, groups: {} })
  const project = await openProject(page, 'A cable', {
    'scene.ts': scene(`
const material = new THREE.MeshStandardMaterial()
const box = ([width, height, depth]: THREE.Vector3Tuple, [x, y, z]: THREE.Vector3Tuple) => new THREE.Mesh(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), material)

const cabinet = box([1, 0.6, 0.4], [0, 0.3, 0])
cabinet.name = 'Cabinet 100×40'
const lamp = new THREE.Group()
lamp.name = 'Lamp Ø20'
lamp.add(box([0.2, 0.3, 0.2], [0, 0.15, 0]), box([0.005, 0.5, 0.005], [0, -0.2, -0.207]))
export default new THREE.Group().add(cabinet, lamp)
`),
    'layout.json': lampAt(0.03),
  })
  await project.rendered()
  await openLibrary(page)
  const clash = page.locator('.clash')

  await page.getByTestId('library').getByRole('button', { name: 'Lamp Ø20' }).click()
  await expect(clash).toHaveText('Cabinet 100×40')
  await project.edit('layout.json', lampAt(0))
  await expect(clash).toHaveCount(0)
})

test('fixtures never report a collision: only furniture does', async ({ page }) => {
  const project = await openProject(page, 'Fixtures', {
    'scene.ts': room.replace("const room = new", `const counter = piece('Kitchen counter', [1, 0.9, 0.6])
counter.position.set(1.6, 0, 0)
counter.userData.type = 'fixture'
const room = new`).replace("  piece('Table", "  counter,\n  piece('Table"),
    'layout.json': layoutOf(),
  })
  await project.rendered()
  const middle = await centre(page)
  const { x } = await stoolOnScreen(page)

  await page.mouse.click(x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Kitchen counter')
  await page.evaluate(() => new Promise(drawn => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(drawn)))))
  await expect(page.locator('.clash')).toHaveCount(0)
})

test('a thin piece pushed into a wall stays where it is put', async ({ page }) => {
  const project = await openProject(page, 'Thin piece', {
    'scene.ts': room.replaceAll(', 0.1], [0, -2.05]', ', 0.6], [0, -2.3]').replace("  piece('Table 120×80', [1.2, 0.74, 0.8]),", "  piece('Table 120×80', [1.2, 0.74, 0.8]),\n  piece('Board 60×4', [0.6, 0.8, 0.04]),"),
    'layout.json': JSON.stringify({ objects: {
      'Table 120×80': { at: [0, 0, 1], turn: 0 },
      'Stool 40×40': { at: [1.2, 0, 1.2], turn: 0 },
      'Board 60×4': { at: [-1, 0, -1.9], turn: 0 },
    }, groups: {} }),
  })
  await project.rendered()
  await openLibrary(page)
  await page.getByTestId('library').getByRole('button', { name: 'Board 60×4' }).click()
  const from = await middleOf(page.getByRole('button', { name: 'Move', exact: true }))

  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y - 85, { steps: 40 })
  await page.mouse.up()

  await expect.poll(async () => (await project.layout()).objects['Board 60×4'].at[2]).toBeLessThan(-2.4)
  expect((await project.layout()).objects['Board 60×4'].at[2]).toBeGreaterThan(-2.55)
})

test('in the plan a picture stays flat on the wall it is dragged along, and turns onto the next one', async ({ page }) => {
  const project = await openProject(page, 'Picture in the plan', {
    'scene.ts': room.replace("  piece('Table", "  piece('Print 100×70', [1, 0.7, 0.03], 'wall'),\n  piece('Table"),
    'layout.json': JSON.stringify({ objects: {
      'Table 120×80': { at: [0, 0, 0], turn: 0 },
      'Stool 40×40': { at: [1.2, 0, 1.2], turn: 0 },
      'Print 100×70': { at: [0, 1.2, -1.981], turn: 0 },
    }, groups: {} }),
  })
  await project.rendered()
  await openLibrary(page)
  const print = async () => (await project.layout()).objects['Print 100×70']
  await page.getByTestId('library').getByRole('button', { name: 'Print 100×70' }).click()
  await page.waitForTimeout(300)

  const move = page.getByRole('button', { name: 'Move', exact: true })
  await move.hover()
  await drag(page, await middleOf(move), { x: -80, y: 12 })
  await expect.poll(async () => (await print()).at[0]).toBeLessThan(-0.4)
  expect(await print()).toMatchObject({ at: [expect.any(Number), 1.2, -1.981], turn: 0 })

  await move.hover()
  await drag(page, await middleOf(move), { x: -225, y: 150 })
  await expect.poll(async () => (await print()).turn).toBe(90)
  expect((await print()).at[0]).toBeCloseTo(-1.981, 3)
})

test('in the plan a picture stops at the corner instead of running into the next wall', async ({ page }) => {
  const project = await openProject(page, 'Picture in the corner', {
    'scene.ts': room.replace("  piece('Table", "  piece('Print 100×70', [1, 0.7, 0.03], 'wall'),\n  piece('Table"),
    'layout.json': JSON.stringify({ objects: {
      'Table 120×80': { at: [0, 0, 0], turn: 0 },
      'Stool 40×40': { at: [1.2, 0, 1.2], turn: 0 },
      'Print 100×70': { at: [-1.3, 1.2, -1.981], turn: 0 },
    }, groups: {} }),
  })
  await project.rendered()
  await openLibrary(page)
  await page.getByTestId('library').getByRole('button', { name: 'Print 100×70' }).click()
  const from = await middleOf(page.getByRole('button', { name: 'Move', exact: true }))

  await drag(page, from, { x: -60, y: 0 })

  await expect.poll(async () => (await project.layout()).objects['Print 100×70']).toEqual({ at: [-1.496, 1.2, -1.981], turn: 0 })
  await expect(page.locator('.clash')).toHaveCount(0)
})

test('a piece dropped from the library onto a wall lands clear of it', async ({ page }) => {
  const project = await openProject(page, 'Dropped on a wall', {
    'scene.ts': room,
    'layout.json': layoutOf().replace('"at": [1.2, 0, 1.2], "turn": 0', '"stowed": true'),
  })
  await project.rendered()
  await openLibrary(page)
  const middle = await centre(page)
  const perMetre = page.viewportSize()!.height / 2 / 2.1 / 1.22
  const item = page.getByTestId('library').getByRole('button', { name: 'Stool 40×40' })
  const from = await middleOf(item)
  const wall = { x: middle.x - 2.04 * perMetre, y: middle.y + 1.2 * perMetre }

  await drag(page, from, { x: wall.x - from.x, y: wall.y - from.y })

  await expect.poll(async () => (await project.layout()).objects['Stool 40×40'].at?.[0]).toBeCloseTo(-1.796, 3)
  await expect(page.locator('.clash')).toHaveCount(0)
})
