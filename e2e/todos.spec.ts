import { expect, test, type Page } from '@playwright/test'
import { clickCentre, openProject, scene } from './folder'

test('a to-do pinned on the model lands in notes.json, and disappears when the agent removes it', async ({ page }) => {
  const project = await openProject(page, 'To-dos', {
    'scene.js': scene(`
const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2, 0.4), new THREE.MeshStandardMaterial())
shelf.name = 'Bookshelf 160×40'
shelf.position.y = 1
export default shelf
`),
  })
  await project.rendered()

  await page.keyboard.press('n')
  await clickCentre(page)
  await page.getByPlaceholder('What should change here?').fill('Make this 180 cm wide')
  await page.getByRole('button', { name: 'Add to-do', exact: true }).click()

  await expect(page.getByRole('button', { name: /^To-do \d+$/ })).toHaveCount(1)
  await expect.poll(async () => JSON.parse(await project.read('notes.json') || '[]')).toEqual([
    expect.objectContaining({ text: 'Make this 180 cm wide', object: 'Bookshelf 160×40', at: expect.any(Array) }),
  ])

  await project.write('notes.json', '[]\n')
  await expect(page.getByRole('button', { name: /^To-do \d+$/ })).toHaveCount(0)
})

test('a to-do can be pinned from the selected object, marked as done, and brought back', async ({ page }) => {
  const project = await openProject(page, 'More to-dos', {
    'scene.js': scene(`
const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, 0.5), new THREE.MeshStandardMaterial())
cabinet.name = 'Cabinet 140×50'
cabinet.position.y = 1
export default cabinet
`),
  })
  await project.rendered()

  await clickCentre(page)
  await page.getByRole('button', { name: 'Add a to-do here' }).click()
  await page.getByPlaceholder('What should change here?').fill('Walnut instead')
  await page.keyboard.press('Meta+Enter')

  await expect(page.getByRole('button', { name: /^To-do \d+$/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'To-do 1' }).click()
  await page.getByRole('button', { name: 'Mark as done' }).click()

  await expect(page.getByRole('button', { name: /^To-do \d+$/ })).toHaveCount(0)
  await expect.poll(async () => project.read('notes.json')).toBe('[]\n')

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => JSON.parse((await project.read('notes.json'))!)).toEqual([expect.objectContaining({ text: 'Walnut instead' })])
})

const twoFloors = {
  'scene.js': scene(`
const box = (name, level, bottom) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6).translate(0, 0.4, 0), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.y = bottom
  mesh.userData.level = level
  return mesh
}

const slab = new THREE.Mesh(new THREE.BoxGeometry(20, 0.1, 20).translate(0, -0.05, 0), new THREE.MeshStandardMaterial())
slab.name = 'Ground'
export default new THREE.Group().add(slab, box('Chair', 0, 0), box('Desk', 1, 2.6))
`),
  'layout.json': JSON.stringify({ objects: { Chair: { at: [7, 0, -7], turn: 0 }, Desk: { at: [-7, 2.6, 7], turn: 0 } } }),
  'notes.json': JSON.stringify([
    { id: 'a', text: 'Paint it green', at: [7, 0.8, -7], object: 'Chair', offset: [0, 0.8, 0], createdAt: '2026-01-01T10:00:00Z' },
    { id: 'b', text: 'Raise it 3 cm', at: [-7, 3.4, 7], object: 'Desk', offset: [0, 0.8, 0], createdAt: '2026-01-02T10:00:00Z' },
  ]),
}

const fromMiddle = async (page: Page, pin: string) => {
  const box = (await page.getByRole('button', { name: pin, exact: true }).boundingBox())!
  const { width, height } = page.viewportSize()!
  return Math.hypot(box.x - width / 2, box.y + box.height - height / 2)
}

for (const view of ['2D', '3D'] as const) {
  test(`clicking a to-do in the list flies to its object in ${view}, on the floor it stands on`, async ({ page }) => {
    const project = await openProject(page, `Flying in ${view}`, twoFloors)
    await project.rendered()
    await page.getByRole('button', { name: view }).click()
    await page.getByRole('button', { name: 'To-dos' }).click()
    await page.waitForTimeout(800)

    const list = page.getByRole('list', { name: 'To-dos' })
    await expect(list.getByRole('listitem')).toHaveText([/Paint it green.*Chair/, /Raise it 3 cm.*Desk/])
    expect(await fromMiddle(page, 'To-do 2')).toBeGreaterThan(150)

    await list.getByRole('button', { name: /Raise it/ }).click()
    await expect(page.getByRole('button', { name: '1st' })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => fromMiddle(page, 'To-do 2')).toBeLessThan(150)

    await list.getByRole('button', { name: /Paint it/ }).click()
    await expect(page.getByRole('button', { name: 'Ground' })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => fromMiddle(page, 'To-do 1')).toBeLessThan(150)
  })
}

test('a to-do stays on its piece when the piece moves', async ({ page }) => {
  const project = await openProject(page, 'Following', twoFloors)
  await project.rendered()
  const pin = page.getByRole('button', { name: 'To-do 1', exact: true })
  const before = (await pin.boundingBox())!

  await project.edit('layout.json', twoFloors['layout.json'].replace('[7,0,-7]', '[-7,0,-7]'))

  await expect.poll(async () => (await pin.boundingBox())!.x).toBeLessThan(before.x - 200)
  expect((await pin.boundingBox())!.y).toBeCloseTo(before.y, 0)
})

test('marking a to-do as done in the list takes only that one off', async ({ page }) => {
  const project = await openProject(page, 'Finishing', twoFloors)
  await project.rendered()
  await page.getByRole('button', { name: 'To-dos' }).click()

  await page.getByRole('button', { name: 'Mark to-do 1 as done' }).click()
  await expect(page.getByRole('list', { name: 'To-dos' }).getByRole('listitem')).toHaveText([/Raise it 3 cm/])
  await expect.poll(async () => JSON.parse((await project.read('notes.json'))!).map(({ id }: { id: string }) => id)).toEqual(['b'])
})

const roofedRoom = {
  'scene.js': scene(`
const block = (name, size, at, userData = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.set(...at)
  Object.assign(mesh.userData, userData)
  return mesh
}

export default new THREE.Group().add(
  block('Lawn', [40, 0.1, 40], [0, -0.05, 0]),
  block('Wall N', [4, 2.5, 0.1], [0, 1.25, -2], { wall: true }),
  block('Wall W', [0.1, 2.5, 4], [-2, 1.25, 0], { wall: true }),
  block('Wall E', [0.1, 2.5, 4], [2, 1.25, 0], { wall: true }),
  block('Roof', [4.4, 0.1, 4.4], [0, 2.6, 0], { roof: true }),
  block('Chair', [0.5, 0.8, 0.5], [0, 0.4, 0]),
  block('Bench', [0.5, 0.5, 0.5], [2.6, 0.25, 0]),
)
`),
  'notes.json': JSON.stringify([
    { id: 'a', text: 'Paint it green', at: [0, 0.8, 0], object: 'Chair', createdAt: '2026-12-22T10:00:00.000Z' },
    { id: 'b', text: 'Sand it', at: [2.6, 0.5, 0], object: 'Bench', createdAt: '2026-12-22T10:00:00.000Z' },
  ]),
}

test('with the roof on, only the to-dos outside keep their pins', async ({ page }) => {
  const project = await openProject(page, 'Roofed', roofedRoom)
  await project.rendered()
  const pins = page.getByRole('button', { name: /^To-do \d+$/ })

  await page.getByRole('button', { name: '3D' }).click()
  await expect(pins).toHaveText(['1', '2'])

  await page.getByRole('button', { name: 'Outside, with the roof on' }).click()
  await expect(pins).toHaveText(['2'])

  await page.getByRole('button', { name: 'Walls up' }).click()
  await expect(pins).toHaveText(['1', '2'])
})

test('a project opens on the house, and Show everything takes in the whole plot', async ({ page }) => {
  const project = await openProject(page, 'Opening', roofedRoom)
  await project.rendered()
  const between = async () => {
    const [chair, bench] = await Promise.all([1, 2].map(number => page.getByRole('button', { name: `To-do ${number}`, exact: true }).boundingBox()))
    return bench!.x - chair!.x
  }

  const opened = await between()
  await page.keyboard.press('f')
  await expect.poll(between).toBeLessThan(opened / 3)
  await page.keyboard.press('r')
  await expect.poll(between).toBeCloseTo(opened, 0)
})

test('an open to-do closes when you go to another tab', async ({ page }) => {
  const project = await openProject(page, 'Leaving', roofedRoom)
  await project.rendered()
  const row = page.getByRole('list', { name: 'To-dos' }).getByRole('button', { name: /Paint it/ })

  await page.getByRole('button', { name: 'To-dos' }).click()
  await row.click()
  await expect(row).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  await page.getByRole('button', { name: 'To-dos' }).click()
  await expect(row).toHaveAttribute('aria-pressed', 'false')
})
