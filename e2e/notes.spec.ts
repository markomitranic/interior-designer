import { expect, test } from '@playwright/test'
import { openProject, scene } from './folder'

test('a note pinned on the model lands in notes.json, and disappears when the agent removes it', async ({ page }) => {
  const project = await openProject(page, 'Notes', {
    'scene.js': scene(`
const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2, 0.4), new THREE.MeshStandardMaterial())
shelf.name = 'Bookshelf 160×40'
shelf.position.y = 1
export default shelf
`),
  })
  await project.rendered()

  await page.keyboard.press('n')
  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height / 2)
  await page.getByPlaceholder('What should change here?').fill('Make this 180 cm wide')
  await page.getByRole('button', { name: 'Pin note' }).click()

  await expect(page.getByRole('button', { name: /^Note \d+$/ })).toHaveCount(1)
  await expect.poll(async () => JSON.parse(await project.read('notes.json') || '[]')).toEqual([
    expect.objectContaining({ text: 'Make this 180 cm wide', object: 'Bookshelf 160×40', at: expect.any(Array) }),
  ])

  await project.write('notes.json', '[]\n')
  await expect(page.getByRole('button', { name: /^Note \d+$/ })).toHaveCount(0)
})

test('a note can be pinned from the selected object, and deleted by the person', async ({ page }) => {
  const project = await openProject(page, 'More notes', {
    'scene.js': scene(`
const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, 0.5), new THREE.MeshStandardMaterial())
cabinet.name = 'Cabinet 140×50'
cabinet.position.y = 1
export default cabinet
`),
  })
  await project.rendered()

  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height / 2)
  await page.getByRole('button', { name: 'Note here' }).click()
  await page.getByPlaceholder('What should change here?').fill('Walnut instead')
  await page.keyboard.press('Meta+Enter')

  await expect(page.getByRole('button', { name: /^Note \d+$/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Note 1' }).click()
  await page.getByRole('button', { name: 'Delete note' }).click()

  await expect(page.getByRole('button', { name: /^Note \d+$/ })).toHaveCount(0)
  await expect.poll(async () => project.read('notes.json')).toBe('[]\n')
})
