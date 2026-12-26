import { expect, test, type Page } from '@playwright/test'
import { dismissMovingHint, lockPointerInPage, note, openLibrary, openProject, scene } from './folder'

test.beforeEach(({ page }) => lockPointerInPage(page))

const room = scene(`
const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, 10), new THREE.MeshBasicMaterial({ color: '#808080' }))
floor.name = 'Floor'

const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 3, 0.1), new THREE.MeshBasicMaterial({ color: '#0000ff' }))
wall.name = 'Wall'
wall.position.set(0, 1.5, -4)
export default new THREE.Group().add(floor, wall)
`)

const hint = (page: Page) => page.getByRole('complementary', { name: 'How to move around' })

async function open(page: Page, name: string) {
  const project = await openProject(page, name, { 'scene.ts': room })
  await project.rendered()
  await expect(hint(page)).toBeVisible()
}

async function viewAndBack(page: Page) {
  await page.waitForTimeout(500)
  await page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'View' }).click()
  await expect(page.getByTestId('walking')).toBeVisible()
  await expect(hint(page)).toHaveCount(0)
  await page.waitForTimeout(800)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('walking')).toBeHidden()
}

test('the hint leaves once you move or drag, and comes back every time you enter Edit', async ({ page }) => {
  await open(page, 'Learning to move')
  await expect(hint(page)).toContainText('Drag up to stand here')
  await page.keyboard.press('w')
  await expect(hint(page)).toBeHidden()

  await viewAndBack(page)
  await expect(hint(page)).toContainText('Drag to look')
  await page.mouse.move(640, 400)
  await page.mouse.down()
  await page.mouse.move(700, 400, { steps: 4 })
  await page.mouse.up()
  await expect(hint(page)).toBeHidden()
})

test('the X turns the hint off for good', async ({ page }) => {
  await open(page, 'Knows the keys')
  await dismissMovingHint(page)
  await expect(hint(page)).toBeHidden()

  await viewAndBack(page)
  await expect(hint(page)).toBeHidden()

  await page.reload()
  await expect(page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'View' })).toBeEnabled()
  await expect(hint(page)).toBeHidden()
})

test('the hint stays out of the way of a to-do open in the model', async ({ page }) => {
  const project = await openProject(page, 'Writing first', { 'scene.ts': room })
  await project.rendered()
  await project.fill(note('a', 'Paint it green', { object: 'Wall', at: [0, 1.5, -3.95] }))
  await openLibrary(page)
  await expect(hint(page)).toBeVisible()

  await page.getByRole('button', { name: 'To-do 1' }).click()
  await page.getByPlaceholder('Add something…').pressSequentially('wasd')
  await expect(hint(page)).toBeHidden()

  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(hint(page)).toBeVisible()
})
