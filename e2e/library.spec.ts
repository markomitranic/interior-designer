import { expect, test, type Page } from '@playwright/test'
import { openLibrary, openProject, scene, togglePlan } from './folder'

const room = scene(`
import type { About } from 'interior-designer'

const material = new THREE.MeshStandardMaterial()
const piece = (name: string, [width, height, depth]: THREE.Vector3Tuple, about: About) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0), material)
  mesh.name = name
  mesh.userData.about = about
  mesh.userData.heldBy = 'floor'
  return mesh
}

const floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 8).translate(0, -0.05, 0), material)
floor.name = 'Floor'

export default new THREE.Group().add(
  floor,
  piece('Table', [1.2, 0.74, 0.8], {
    kind: 'Tables',
    note: 'Oiled twice a year.',
    facts: { Maker: 'Carl Hansen', Price: '12 400 kr' },
    links: { 'Carl Hansen': 'https://example.com/table', Trick: 'javascript:alert(1)' },
  }),
  piece('Armchair', [0.8, 0.9, 0.8], { kind: 'Seating' }),
)
`)

const layout = JSON.stringify({
  objects: {
    'Table': { at: [0, 0, 0], turn: 0 },
    'Armchair': { stowed: true },
  },
})

async function open(page: Page, name: string) {
  const project = await openProject(page, name, { 'scene.ts': room, 'layout.json': layout })
  await project.rendered()
  await openLibrary(page)

  return {
    ...project,
    async placed() {
      return (await project.layout()).objects
    },
    async stored() {
      return (await project.status())?.storage?.map(({ name }) => name)
    },
  }
}

const middle = { x: 640, y: 400 }

const tile = (page: Page, name: string) => page.getByTestId('library').getByRole('listitem').getByRole('button', { name })

const details = (page: Page) => page.getByTestId('details')

async function drag(page: Page, from: { x: number, y: number }, to: { x: number, y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 12 })
  await page.mouse.up()
}

async function dragOut(page: Page, name: string, to: { x: number, y: number }) {
  const box = (await tile(page, name).boundingBox())!
  await drag(page, { x: box.x + box.width / 2, y: box.y + 20 }, to)
}

test('the selected piece moves in 3D too', async ({ page }) => {
  const project = await open(page, 'Planning in 3D')
  const table = { x: 640, y: 470 }
  const position = async () => (await project.placed()).Table.at

  await togglePlan(page)
  await page.mouse.click(table.x, table.y)
  await expect(page.getByTestId('details')).toContainText('Table')
  await drag(page, table, { x: table.x + 100, y: table.y })
  await expect.poll(async () => Math.hypot(...await position())).toBeGreaterThan(0.3)
  expect((await position())[1]).toBe(0)
})

test('a duplicate can be deleted, but the original can only be stowed and put back where it stood', async ({ page }) => {
  const project = await open(page, 'Duplicates')
  await page.mouse.click(middle.x, middle.y)

  await details(page).getByRole('button', { name: 'Duplicate' }).click()
  await expect.poll(async () => (await project.placed())['Table (2)']?.copyOf).toBe('Table')
  await expect(page.getByTestId('details')).toContainText('Table (2)')

  await details(page).getByRole('button', { name: 'Delete copy' }).click()
  await expect.poll(async () => Object.keys(await project.placed())).toEqual(['Table', 'Armchair'])

  await page.mouse.click(middle.x, middle.y)
  await expect(details(page).getByRole('button', { name: 'Delete' })).toHaveCount(0)
  await page.keyboard.press('Backspace')
  await expect.poll(project.stored).toEqual(['Table', 'Armchair'])
  expect((await project.status())?.objects?.map(({ name }) => name)).toEqual(['Floor'])

  await tile(page, 'Table').click()
  await details(page).getByRole('button', { name: 'Put it back' }).click()
  await expect.poll(project.stored).toEqual(['Armchair'])
  expect((await project.placed()).Table).toEqual({ at: [0, 0, 0], turn: 0 })
})

test('dragging from the library brings out the piece itself, then copies of it, and undo takes them away again', async ({ page }) => {
  const project = await open(page, 'Out of the library')
  await expect.poll(project.stored).toEqual(['Armchair'])

  await dragOut(page, 'Armchair', { x: middle.x - 150, y: middle.y })
  await expect.poll(project.stored).toEqual([])
  const { Armchair } = await project.placed()
  expect(Armchair.stowed).toBeUndefined()
  expect(Armchair.at[0]).toBeLessThan(-0.5)
  expect(Armchair.at[1]).toBe(0)

  await dragOut(page, 'Armchair', { x: middle.x, y: middle.y - 200 })
  await expect.poll(async () => (await project.placed())['Armchair (2)']?.copyOf).toBe('Armchair')
  expect((await project.placed()).Armchair).toEqual(Armchair)

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => Object.keys(await project.placed())).toEqual(['Table', 'Armchair'])
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(project.stored).toEqual(['Armchair'])
})

test('clicking a piece in the model opens its details', async ({ page }) => {
  await open(page, 'Details')
  await page.mouse.click(middle.x, middle.y)

  await expect(tile(page, 'Table')).toHaveAttribute('aria-pressed', 'true')
  await expect(details(page)).toContainText('120 × 80 × 74 cm')
  await expect(details(page)).toContainText('Oiled twice a year.')
  await expect(details(page)).toContainText('12 400 kr')
  await expect(details(page).getByRole('link', { name: 'Carl Hansen' })).toHaveAttribute('href', 'https://example.com/table')
  await expect(details(page).getByRole('link')).toHaveCount(1)
})

test('the sidebar stays closed once it’s closed', async ({ page }) => {
  await open(page, 'Drawer')
  const tab = page.getByRole('button', { name: 'Library', exact: true })
  await expect(tab).toHaveAttribute('aria-expanded', 'true')

  await tab.click()
  await expect(tab).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(tab).toHaveAttribute('aria-expanded', 'false')
})

test('an agent can look at a piece that is not in the model', async ({ page }) => {
  const project = await open(page, 'Looking it up')
  await project.write('.studio/look.json', JSON.stringify([{ object: 'Armchair' }]))

  await expect.poll(() => project.read('.studio/look.json'), { timeout: 20_000 }).toBeNull()
  const { pictures } = JSON.parse((await project.read('.studio/looked.json'))!)
  expect(pictures[0]).toMatchObject({ object: 'Armchair', picture: 'look-1.png' })
  await expect.poll(project.stored).toEqual(['Armchair'])
})

test('a piece dropped on the floor above belongs to that floor', async ({ page }) => {
  const project = await openProject(page, 'Upstairs', {
    'scene.ts': scene(`
const slab = (name: string, level: number, top: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.y = top - 0.1
  mesh.userData.level = level
  return mesh
}

const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.5).translate(0, 0.4, 0), new THREE.MeshStandardMaterial())
chair.name = 'Chair'

export default new THREE.Group().add(slab('Ground floor', 0, 0), slab('First floor', 1, 2.6), chair)
`),
    'layout.json': JSON.stringify({ objects: { Chair: { at: [1, 0, 1], turn: 0 } } }),
  })
  await project.rendered()
  await openLibrary(page)

  await page.getByRole('button', { name: '1st' }).click()
  await dragOut(page, 'Chair', middle)

  await expect.poll(async () => (await project.layout()).objects['Chair (2)'])
    .toMatchObject({ copyOf: 'Chair' })
  const { at } = (await project.layout()).objects['Chair (2)']
  expect(at[1]).toBeCloseTo(2.6, 2)
  await expect.poll(async () => (await project.status())?.objects?.find(({ name }) => name === 'Chair (2)')?.level).toBe(1)
})

test('a copy faces the way layout.json says, also when its original is turned around', async ({ page }) => {
  const project = await openProject(page, 'Turned around', {
    'scene.ts': scene(`
const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.5).translate(0, 0.4, 0.5), new THREE.MeshStandardMaterial())
chair.name = 'Chair'

export default new THREE.Group().add(chair)
`),
    'layout.json': JSON.stringify({
      objects: {
        'Chair': { at: [0, 0, 0], turn: 180 },
        'Chair (2)': { at: [2, 0, 0], turn: 180, copyOf: 'Chair' },
        'Chair (3)': { at: [4, 0, 0], turn: 0, copyOf: 'Chair' },
      },
    }),
  })
  const { objects } = await project.rendered()
  const centre = (name: string) => objects?.find(object => object.name === name)?.centre

  expect(centre('Chair')).toEqual([0, 0.4, -0.5])
  expect(centre('Chair (2)')).toEqual([2, 0.4, -0.5])
  expect(centre('Chair (3)')).toEqual([4, 0.4, 0.5])
})

test('the library keeps every piece in its category, greys what is in the model, and stays put when you drag one out', async ({ page }) => {
  const names = Array.from({ length: 30 }, (_, index) => `Chair ${index + 1}`)
  const project = await openProject(page, 'Browsing', {
    'scene.ts': scene(`
const piece = (name: string, kind: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4).translate(0, 0.2, 0), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.userData.about = { kind }
  return mesh
}

const floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 8).translate(0, -0.05, 0), new THREE.MeshStandardMaterial())
floor.name = 'Floor'
export default new THREE.Group().add(floor, piece('Lamp', 'Lighting'), ...${JSON.stringify(names)}.map(name => piece(name, 'Seating')))
`),
    'layout.json': JSON.stringify({ objects: { Lamp: { at: [2, 0, 2], turn: 0 }, ...Object.fromEntries(names.map(name => [name, { stowed: true }])) } }),
  })
  await project.rendered()
  await openLibrary(page)
  const library = page.getByTestId('library')
  const scrolled = () => library.evaluate(list => list.scrollTop)
  const last = tile(page, 'Chair 27')

  await expect(tile(page, 'Lamp')).toHaveClass(/used/)
  await last.scrollIntoViewIfNeeded()
  await expect(last).not.toHaveClass(/used/)
  const before = await scrolled()
  expect(before).toBeGreaterThan(100)

  await dragOut(page, 'Chair 27', middle)
  await expect(last).toHaveClass(/used/)
  await expect(details(page)).toContainText('Seating · In the model')
  expect(await scrolled()).toBe(before)

  await page.getByRole('button', { name: 'Used', exact: true }).click()
  await expect(library.getByRole('listitem')).toHaveCount(2)
  await page.getByRole('button', { name: 'Unused', exact: true }).click()
  await expect(library.getByRole('listitem')).toHaveCount(29)
  await page.getByLabel('Category').selectOption('Lighting')
  await library.getByRole('button', { name: 'Show everything' }).click()
  await expect(library.getByRole('listitem')).toHaveCount(31)
})

test('a category folds away, and opens again for the piece you click in the model', async ({ page }) => {
  await open(page, 'Folding')
  const tables = page.getByRole('button', { name: /^Tables/ })
  await tables.click()
  await expect(tables).toHaveAttribute('aria-expanded', 'false')
  await expect(tile(page, 'Table')).toBeHidden()

  await page.mouse.click(middle.x, middle.y)
  await expect(tables).toHaveAttribute('aria-expanded', 'true')
  await expect(details(page)).toContainText('Tables · In the model')
  const card = (await details(page).boundingBox())!
  expect(card.x).toBeLessThan(40)
  expect(card.y + card.height).toBeGreaterThan(760)
})
