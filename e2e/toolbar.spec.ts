import { expect, test, type Page } from '@playwright/test'
import { clickCentre, note, openProject, scene } from './folder'

const room = {
  'scene.ts': scene(`
const material = new THREE.MeshStandardMaterial()
const floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 8).translate(0, -0.05, 0), material)
floor.name = 'Floor'

const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.74, 0.8).translate(0, 0.37, 0), material)
table.name = 'Table 120×80'

const wall = (name: string, [x, z]: [number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(8, 2.5, 0.1), material)
  mesh.name = name
  mesh.position.set(x, 1.25, z)
  mesh.userData.type = 'wall'
  return mesh
}

export default new THREE.Group().add(floor, table, wall('Wall N', [0, -4]), wall('Wall S', [0, 4]))
`),
  'layout.json': JSON.stringify({ objects: { 'Table 120×80': { at: [0, 0, 0], turn: 0 } }, groups: {} }),
}

const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Tools' })
const tool = (page: Page, name: string) => toolbar(page).getByRole('button', { name, exact: true })

test('the top toolbar sits at the top of the screen and shows tooltips on hover', async ({ page }) => {
  const project = await openProject(page, 'Toolbar', room)
  await project.rendered()

  const bar = (await toolbar(page).boundingBox())!
  expect(bar.y).toBeLessThan(30)
  expect(bar.x + bar.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, -1)

  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
  await expect(tool(page, '2D')).toHaveAttribute('aria-pressed', 'true')
  await expect(tool(page, '3D')).toHaveAttribute('aria-pressed', 'false')

  for (const [name, hint] of [
    ['Select', 'Click to select, drag to move'],
    ['Pan', 'Drag to pan the view'],
    ['Measure', 'Distance between two points'],
    ['Note', 'Pin a to-do on the model'],
    ['3D', 'Perspective view'],
    ['2D', 'Flat floor plan'],
    ['Zoom to fit', 'Show the whole plot'],
    ['Undo', 'Undo last layout change'],
    ['Redo', 'Redo last layout change'],
  ]) {
    await tool(page, name).hover()
    await expect(toolbar(page).getByRole('tooltip').filter({ hasText: hint })).toBeVisible()
  }
})

test('the question mark in each panel says what it is for, and closing it leaves the selection alone', async ({ page }) => {
  const project = await openProject(page, 'Asking', room)
  await project.rendered()
  await page.mouse.click(640, 400)
  await expect(page.getByTestId('details')).toBeVisible()

  for (const [tab, ask, title] of [
    ['Your AI', 'How this works with your AI', 'Tell your own AI what you want'],
    ['Library', 'How the library works', 'All your furniture in one place'],
    ['Walls & floors', 'How painting works', 'Try a colour before you buy it'],
    ['Camera', 'How pictures and photos work', 'From your model to a photo'],
  ]) {
    const button = page.getByTestId('sidebar').getByRole('button', { name: tab, exact: true })
    if (await button.getAttribute('aria-pressed') === 'false') await button.click()
    await page.getByRole('button', { name: ask }).click()
    await expect(page.getByRole('dialog', { name: title })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  await expect(page.getByTestId('details')).toBeVisible()
})

test('Pan drags the view without selecting or moving furniture, and Select or Esc returns to selecting', async ({ page }) => {
  const project = await openProject(page, 'Panning tool', room)
  await project.rendered()
  await project.fill(note('a', 'Corner', { at: [2, 0, 2], object: 'Floor' }))
  const pin = page.getByRole('button', { name: 'To-do 1', exact: true })
  await expect(pin).toBeVisible()

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')
  const before = (await pin.boundingBox())!

  await tool(page, 'Pan').click()
  await expect(tool(page, 'Pan')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.stage')).toHaveCSS('cursor', 'grab')

  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.down()
  await page.mouse.move(width / 2 + 120, height / 2, { steps: 12 })
  await page.mouse.up()

  await expect.poll(async () => (await pin.boundingBox())!.x - before.x).toBeGreaterThan(80)
  expect((await project.layout()).objects['Table 120×80'].at).toEqual([0, 0, 0])

  await page.mouse.click(width / 2 - 200, height / 2)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')

  await page.keyboard.press('Escape')
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.stage')).toHaveCSS('cursor', 'none')
})

test('holding Space temporarily switches to Pan and releasing goes back to Select', async ({ page }) => {
  const project = await openProject(page, 'Space pan', room)
  await project.rendered()

  await page.keyboard.down('Space')
  await expect(tool(page, 'Pan')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.stage')).toHaveCSS('cursor', 'grab')

  await page.keyboard.up('Space')
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.stage')).toHaveCSS('cursor', 'none')
})

test('Measure and Note have their own cursors, also while a model builds, and only Select has the crosshair', async ({ page }) => {
  const project = await openProject(page, 'Tool cursors', room)
  await project.rendered()
  const stage = page.locator('.stage')
  const crosshair = page.locator('.crosshair-x')
  const { width, height } = page.viewportSize()!

  await page.mouse.move(width / 2, height / 2)
  await expect(crosshair).toBeVisible()

  await page.keyboard.press('m')
  await expect(stage).toHaveCSS('cursor', /^url\(.*\) 7 7, crosshair$/)
  await expect(crosshair).toBeHidden()

  await page.keyboard.press('n')
  await expect(stage).toHaveCSS('cursor', /^url\(.*\) 16 31, crosshair$/)
  await expect(crosshair).toBeHidden()

  await project.write('scene.ts', room['scene.ts'].replace(/^import .*$/m, line => `${line}\nawait new Promise(done => setTimeout(done, 1500))`))
  await expect(page.locator('.overlays')).toHaveClass(/building/)
  await expect(stage).toHaveCSS('cursor', /^url\(.*\) 16 31, crosshair$/)

  await page.keyboard.press('Escape')
  await expect(crosshair).toBeVisible()
})

test('Note pins a to-do on the model, and clicking Note again cancels placement', async ({ page }) => {
  const project = await openProject(page, 'Note tool', room)
  await project.rendered()

  await tool(page, 'Note').click()
  await expect(tool(page, 'Note')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Click where the to-do goes')).toBeVisible()

  await tool(page, 'Note').click()
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Click where the to-do goes')).toHaveCount(0)

  await tool(page, 'Note').click()
  await clickCentre(page)
  await expect(page.getByPlaceholder('What should change here?')).toBeVisible()
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
})

test('3D and 2D switch between perspective and floor plan', async ({ page }) => {
  const project = await openProject(page, 'Projection toggle', room)
  await project.rendered()

  await expect(tool(page, '2D')).toHaveAttribute('aria-pressed', 'true')

  await tool(page, '3D').click()
  await expect(tool(page, '3D')).toHaveAttribute('aria-pressed', 'true')
  await expect(tool(page, '2D')).toHaveAttribute('aria-pressed', 'false')

  await tool(page, '2D').click()
  await expect(tool(page, '2D')).toHaveAttribute('aria-pressed', 'true')
  await expect(tool(page, '3D')).toHaveAttribute('aria-pressed', 'false')
})

test('Zoom to fit frames the whole plot', async ({ page }) => {
  const project = await openProject(page, 'Zoom to fit', {
    'scene.ts': scene(`
const material = new THREE.MeshStandardMaterial()
const lawn = new THREE.Mesh(new THREE.BoxGeometry(30, 0.1, 30).translate(0, -0.05, 0), material)
const wall = (name: string, [x, z]: [number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 0.1), material)
  mesh.name = name
  mesh.position.set(x, 1.25, z)
  mesh.userData.type = 'wall'
  return mesh
}

export default new THREE.Group().add(lawn, wall('Wall N', [0, -2]), wall('Wall S', [0, 2]))
`),
  })
  await project.rendered()
  await project.fill({
    ...note('a', 'Left', { at: [-2, 0, 0], object: null }),
    ...note('b', 'Right', { at: [2, 0, 0], object: null }),
  })
  const span = async () => {
    const [left, right] = await Promise.all([1, 2].map(n => page.getByRole('button', { name: `To-do ${n}`, exact: true }).boundingBox()))
    return right!.x - left!.x
  }

  const opened = await span()
  await tool(page, 'Zoom to fit').click()
  await expect.poll(span).toBeLessThan(opened / 2)
})

test('Undo and Redo revert and replay layout changes, and disable when empty', async ({ page }) => {
  const project = await openProject(page, 'Toolbar undo redo', room)
  await project.rendered()

  const undo = tool(page, 'Undo')
  const redo = tool(page, 'Redo')
  await expect(undo).toBeDisabled()
  await expect(redo).toBeDisabled()

  const { width, height } = page.viewportSize()!
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Table 120×80')

  await page.mouse.move(width / 2, height / 2)
  await page.mouse.down()
  await page.mouse.move(width / 2 + 120, height / 2, { steps: 12 })
  await page.mouse.up()

  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at[0]).toBeGreaterThan(0.5)
  const moved = (await project.layout()).objects['Table 120×80'].at
  await expect(undo).toBeEnabled()
  await expect(redo).toBeDisabled()

  await undo.click()
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at).toEqual([0, 0, 0])
  await expect(undo).toBeDisabled()
  await expect(redo).toBeEnabled()

  await redo.click()
  await expect.poll(async () => (await project.layout()).objects['Table 120×80'].at).toEqual(moved)
  await expect(undo).toBeEnabled()
  await expect(redo).toBeDisabled()
})
