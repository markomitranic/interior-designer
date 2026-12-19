import { expect, test } from '@playwright/test'
import { folder, openProject, scene } from './folder'

const column = scene(`
const column = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial())
column.name = 'Column 100×100'
column.position.y = 1
export default column
`)

test('a new project in an empty folder gets a starter model and the guide for agents', async ({ page }) => {
  const project = await openProject(page, 'Kitchen')

  await expect(page.getByTestId('get-started')).toContainText('Your project is ready')
  await expect(page.getByText('Kitchen').first()).toBeVisible()

  const status = await project.rendered()
  expect(status.ok).toBe(true)
  expect(status.objects?.map(object => object.name)).toEqual(['Floor 400×300'])
  expect(await project.read('AGENTS.md')).toContain('You are the editor')
  expect(await project.read('CLAUDE.md')).toBe('@AGENTS.md\n')
})

test('opening a folder that already has a model asks for trust first', async ({ page }) => {
  await page.goto('/')
  const project = folder(page, 'From a friend')
  await project.fill({ 'scene.js': column })
  await project.offerToPicker()

  await page.getByRole('button', { name: 'Open project' }).click()
  await expect(page.getByRole('dialog')).toContainText('only open projects that you or your AI made')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Design your home with your AI.' })).toBeVisible()

  await page.getByRole('button', { name: 'Open project' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Open project' }).click()
  expect((await project.rendered()).objects?.[0].name).toBe('Column 100×100')
})

test('a folder with other files keeps them when it becomes a project', async ({ page }) => {
  await page.goto('/')
  const project = folder(page, 'Code')
  await project.fill({ 'README.md': 'Mine', 'AGENTS.md': 'My own rules' })
  await project.offerToPicker()

  await page.getByRole('button', { name: 'New project' }).click()
  await expect(page.getByRole('dialog')).toContainText('won\'t touch anything else')
  await page.getByRole('button', { name: 'Start project' }).click()

  await project.rendered()
  expect(await project.read('AGENTS.md')).toBe('My own rules')
  expect(await project.read('README.md')).toBe('Mine')
  expect(await project.list()).toContain('scene.js')
})

test('the last project opens again after a reload, and switching goes back to the start', async ({ page }) => {
  await openProject(page, 'Bedroom')
  await page.reload()
  await expect(page.getByTestId('status')).toBeVisible()
  await expect(page.getByText('Bedroom').first()).toBeVisible()

  await page.getByRole('button', { name: 'Switch project' }).click()
  await expect(page.getByRole('button', { name: /^Bedroom/ })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Design your home with your AI.' })).toBeVisible()
})

test('the demo room renders without errors', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo room' }).click()

  const status = await folder(page, 'Demo room').rendered()
  expect(status.ok).toBe(true)
  expect(status.logs).toEqual([])
  expect(status.objects?.map(object => object.name)).toContain('Sofa 220×95')
})
