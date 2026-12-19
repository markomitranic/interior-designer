import { expect, test } from '@playwright/test'
import { openProject, scene } from './folder'

test('a note pinned on the model lands in notes.json, and disappears when the agent removes it', async ({ page }) => {
  const project = await openProject(page, 'Notes', {
    'scene.js': scene(`
const bed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 2), new THREE.MeshStandardMaterial())
bed.name = 'Bed 160×200'
bed.position.y = 0.25
export default bed
`),
  })
  await project.rendered()

  await page.keyboard.press('n')
  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height / 2)
  await page.getByPlaceholder('What should change here?').fill('Make this a 180 cm bed')
  await page.getByRole('button', { name: 'Pin note' }).click()

  await expect(page.getByTestId('pin')).toHaveCount(1)
  await expect.poll(async () => JSON.parse(await project.read('notes.json') ?? '[]')).toEqual([
    expect.objectContaining({ text: 'Make this a 180 cm bed', object: 'Bed 160×200', at: expect.any(Array) }),
  ])

  await project.write('notes.json', '[]\n')
  await expect(page.getByTestId('pin')).toHaveCount(0)
})

test('a note can be pinned from the selected object, and deleted by the person', async ({ page }) => {
  const project = await openProject(page, 'More notes', {
    'scene.js': scene(`
const desk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.7), new THREE.MeshStandardMaterial())
desk.name = 'Desk 140×70'
desk.position.y = 0.375
export default desk
`),
  })
  await project.rendered()

  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height / 2)
  await page.getByRole('button', { name: 'Note here' }).click()
  await page.getByPlaceholder('What should change here?').fill('Walnut instead')
  await page.keyboard.press('Meta+Enter')

  await expect(page.getByTestId('pin')).toHaveCount(1)
  await page.getByRole('button', { name: 'Note 1' }).click()
  await page.getByRole('button', { name: 'Delete note' }).click()

  await expect(page.getByTestId('pin')).toHaveCount(0)
  await expect.poll(async () => project.read('notes.json')).toBe('[]\n')
})
