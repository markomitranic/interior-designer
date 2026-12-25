import { expect, test, type Page } from '@playwright/test'
import { clickCentre, middleOfPicture, openProject, scene, type Files, type Project } from './folder'

const cabinet = scene(`
import { adjustable } from 'interior-designer'

const box = (size, color) => new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }))

const floor = box([10, 0.1, 10], '#ffffff')
floor.name = 'Floor'
floor.position.y = -0.05

const cabinet = adjustable({
  width: { type: 'range', label: 'Width', default: 100, min: 100, max: 300, step: 10, unit: 'cm' },
  open: { type: 'toggle', label: 'Doors open', default: false },
  finish: { type: 'select', label: 'Finish', default: 'Low', options: ['Low', 'Tall'] },
  paint: { type: 'color', label: 'Paint', default: '#ff0000' },
  sign: { type: 'text', label: 'Sign', default: 'Tools' },
}, ({ width, open, finish, paint, sign }) => {
  const cabinet = new THREE.Group()
  const body = box([width / 100, finish === 'Tall' ? 2 : 1, open ? 1.5 : 1], paint)
  body.position.y = finish === 'Tall' ? 1 : 0.5
  cabinet.add(body)
  cabinet.name = 'Cabinet'
  cabinet.userData.heldBy = 'floor'
  if (sign === 'Broken') throw new Error('No such sign')
  return cabinet
})

export default new THREE.Group().add(floor, cabinet)
`)

const placed = (props?: object) => JSON.stringify({ objects: { Cabinet: { at: [0, 0, 0], turn: 0 } }, groups: {}, ...props })

const open = async (page: Page, name: string, files: Files = {}) => {
  const project = await openProject(page, name, { 'scene.js': cabinet, 'layout.json': placed(), ...files })
  await project.rendered()
  return project
}

const properties = (page: Page) => page.getByRole('group', { name: 'Properties' })
const propsIn = async (project: Project) => (await project.layout()).props
const sizeOf = async (project: Project, name: string) => (await project.status())?.objects?.find(object => object.name === name)?.size

test('an agent’s fields become a form that rebuilds the object, and only what differs from the defaults is kept', async ({ page }) => {
  const project = await open(page, 'Form')
  await clickCentre(page)
  const form = properties(page)

  await expect(form).toContainText('100 cm')
  await form.getByRole('slider', { name: 'Width' }).fill('200')
  await form.getByRole('switch', { name: 'Doors open' }).click()
  await form.getByRole('button', { name: 'Tall' }).click()
  await form.getByLabel('Paint').fill('#00ff00')
  await form.getByRole('textbox', { name: 'Sign' }).fill('Paint')
  await form.getByRole('textbox', { name: 'Sign' }).press('Enter')

  await expect.poll(() => propsIn(project)).toEqual({ Cabinet: { width: 200, open: true, finish: 'Tall', paint: '#00ff00', sign: 'Paint' } })
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([2, 2, 1.5])

  await form.getByRole('slider', { name: 'Width' }).fill('100')
  await expect.poll(() => propsIn(project)).toEqual({ Cabinet: { open: true, finish: 'Tall', paint: '#00ff00', sign: 'Paint' } })
})

test('text that is still being typed is kept when you click away', async ({ page }) => {
  const project = await open(page, 'Typing')
  await clickCentre(page)
  await properties(page).getByRole('textbox', { name: 'Sign' }).press('End')
  await page.keyboard.type(' and nails')
  await page.mouse.click(640, 700)

  await expect.poll(() => propsIn(project)).toEqual({ Cabinet: { sign: 'Tools and nails' } })
})

test('undo and redo bring a property back', async ({ page }) => {
  const project = await open(page, 'Undoing')
  await clickCentre(page)
  const toggle = properties(page).getByRole('switch', { name: 'Doors open' })
  await toggle.click()
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([1, 1, 1.5])

  await page.keyboard.press('ControlOrMeta+z')
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => propsIn(project)).toBeUndefined()
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([1, 1, 1])

  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([1, 1, 1.5])
})

test('a copy starts with the values of what you copied, and then has its own', async ({ page }) => {
  const project = await open(page, 'Copies', { 'layout.json': placed({ props: { Cabinet: { open: true } } }) })
  await clickCentre(page)
  await page.getByTestId('details').getByRole('button', { name: 'Duplicate' }).click()
  await expect(page.getByTestId('details')).toContainText('Cabinet (2)')
  await properties(page).getByRole('slider', { name: 'Width' }).fill('200')

  await expect.poll(() => propsIn(project)).toEqual({ 'Cabinet': { open: true }, 'Cabinet (2)': { open: true, width: 200 } })
  await expect.poll(() => sizeOf(project, 'Cabinet (2)')).toEqual([2, 1, 1.5])
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([1, 1, 1.5])
})

test('values an agent writes in layout.json show right away, and the ones that don’t fit are reported', async ({ page }) => {
  const project = await open(page, 'Written')
  await clickCentre(page)
  const status = await project.edit('layout.json', placed({ props: { Cabinet: { width: 200, finish: 'Round', colour: 'red' }, Shelf: { open: true } } }))

  await expect(properties(page)).toContainText('200 cm')
  expect(status.objects?.find(({ name }) => name === 'Cabinet')).toMatchObject({ size: [2, 1, 1], props: { width: 200, finish: 'Low' } })
  const warnings = status.logs.map(({ text }) => text).join('\n')
  expect(warnings).toContain('“finish”')
  expect(warnings).toContain('“colour”')
  expect(warnings).toContain('“Shelf”')
})

test('a value the agent writes and one the person picks at the same moment are both kept', async ({ page }) => {
  const project = await open(page, 'Together')
  await clickCentre(page)
  const doors = properties(page).getByRole('switch', { name: 'Doors open' })
  await expect(doors).toBeVisible()

  await project.write('layout.json', placed({ props: { Cabinet: { width: 200 } } }))
  await doors.click()

  await expect.poll(() => propsIn(project)).toEqual({ Cabinet: { width: 200, open: true } })
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([2, 1, 1.5])
})

test('a value the agent’s code fails on leaves the object as it was and tells you', async ({ page }) => {
  const project = await open(page, 'Failing')
  await clickCentre(page)
  await properties(page).getByRole('slider', { name: 'Width' }).fill('200')
  await properties(page).getByRole('textbox', { name: 'Sign' }).fill('Broken')

  await expect(page.getByRole('status').filter({ hasText: 'Sign' })).toBeVisible()
  await expect(properties(page).getByRole('textbox', { name: 'Sign' })).toHaveValue('Tools')
  await expect.poll(() => sizeOf(project, 'Cabinet')).toEqual([2, 1, 1])
})

test('a field that makes no sense stops the model and names the field', async ({ page }) => {
  const project = await open(page, 'Misdefined')
  const status = await project.edit('scene.js', cabinet.replace('default: 100, min: 100', 'default: 50, min: 100'))

  expect(status.ok).toBe(false)
  expect(status.error).toMatchObject({ file: 'scene.js', message: expect.stringContaining('“width”') })
})

test('a close-up can try other values without changing the person’s', async ({ page }) => {
  const project = await open(page, 'Trying on')
  const look = async (props?: object) => {
    await project.write('.studio/look.json', JSON.stringify({ object: 'Cabinet', from: 'front', props }))
    await expect.poll(() => project.read('.studio/look.json')).toBeNull()
    return middleOfPicture(page, project, 'look-1.png')
  }

  const red = await look()
  const green = await look({ paint: '#00ff00' })
  const after = await look()

  expect(red.red).toBeGreaterThan(red.green)
  expect(green.green).toBeGreaterThan(green.red)
  expect(after.red).toBeGreaterThan(after.green)
  expect(await propsIn(project)).toBeUndefined()
})

test('something fixed in place has properties too, and stays where it is', async ({ page }) => {
  const project = await open(page, 'Fixed', {
    'scene.js': cabinet.replace('export default', 'cabinet.position.set(0.2, 0, 0.1)\nexport default'),
    'layout.json': '{ "objects": {}, "groups": {} }',
  })
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Fixed in place')
  await properties(page).getByRole('slider', { name: 'Width' }).fill('200')

  await expect.poll(async () => (await project.status())?.objects?.find(({ name }) => name === 'Cabinet')).toMatchObject({ centre: [0.2, 0.5, 0.1], size: [2, 1, 1] })
})

test('an object without fields has no form', async ({ page }) => {
  const project = await openProject(page, 'Plain', { 'scene.js': scene(`
const block = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), new THREE.MeshStandardMaterial())
block.name = 'Block'
block.userData.type = 'fixture'
export default new THREE.Group().add(block, new THREE.PointLight())
`) })
  await project.rendered()
  await clickCentre(page)

  await expect(page.getByTestId('details')).toContainText('Block')
  await expect(properties(page)).toHaveCount(0)
})

test('how far a lamp was dimmed before properties existed becomes its brightness', async ({ page }) => {
  const lamp = cabinet.replace("width: { type: 'range', label: 'Width', default: 100, min: 100, max: 300, step: 10, unit: 'cm' }", "brightness: { type: 'range', label: 'Brightness', default: 100, min: 0, max: 100, unit: '%' }").replace('width / 100', '1')
  await open(page, 'Older', { 'scene.js': lamp.replace('({ width,', '({ brightness,'), 'layout.json': placed({ lights: { Cabinet: 0.35 } }) })
  await clickCentre(page)

  await expect(properties(page).getByRole('slider', { name: 'Brightness' })).toHaveValue('35')
})
test('a door’s own fill can have properties, and the door keeps its name and place', async ({ page }) => {
  const project = await openProject(page, 'Door', { 'scene.js': scene(`
import { adjustable, house } from 'interior-designer'

const swinging = () => adjustable({
  open: { type: 'range', label: 'Open', default: 0, min: 0, max: 90, unit: '°' },
}, ({ open }) => {
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.2).translate(0.4, 0.5, 0), new THREE.MeshStandardMaterial())
  const hinge = new THREE.Group().add(leaf)
  hinge.position.x = -0.4
  hinge.rotation.y = THREE.MathUtils.degToRad(open)
  return new THREE.Group().add(hinge)
})

export default house({
  walls: [{ name: 'Wall', path: [[-3, 0], [3, 0]] }],
  doors: [{ name: 'Back door', at: [0, 0], fill: swinging }],
})
`) })
  await project.rendered()
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Back door')
  await properties(page).getByRole('slider', { name: 'Open' }).fill('90')

  await expect.poll(async () => (await project.status())?.objects?.find(({ name }) => name === 'Back door')).toMatchObject({ centre: [-0.4, 0.5, -0.4], props: { open: 90 } })
  expect((await project.status())?.logs).toEqual([])
})

test('the example in the agents’ guide works as written', async ({ page }) => {
  await page.goto('/')
  const guide = await page.evaluate(() => fetch('/llms.txt').then(response => response.text()))
  const example = guide.split('## Making an object')[1].match(/```js\n([\s\S]*?)```/)![1]
  const project = await openProject(page, 'Guide', {
    'furniture/side-table.js': example,
    'scene.js': scene(`import { sideTable } from './furniture/side-table.js'\nexport default new THREE.Group().add(sideTable())`),
    'layout.json': JSON.stringify({ objects: { 'Side table Ø55': { at: [0, 0, 0], turn: 0 } }, groups: {}, props: { 'Side table Ø55': { height: 64 } } }),
  })
  const status = await project.rendered()

  expect(status.logs).toEqual([])
  expect(status.objects).toMatchObject([{ name: 'Side table Ø55', size: [0.55, 0.64, 0.55] }])
})
