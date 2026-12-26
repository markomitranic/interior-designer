import { expect, test } from '@playwright/test'
import { openProject, scene } from './folder'

const tableOf = (width: number) => scene(`
const table = new THREE.Mesh(new THREE.BoxGeometry(${width}, 0.74, 0.9), new THREE.MeshStandardMaterial())
table.name = 'Table'
table.position.y = 0.37
export default table
`)

test('every version that renders is kept, and an older one can be looked at and restored', async ({ page }) => {
  const project = await openProject(page, 'History', { 'scene.ts': tableOf(1.6) })
  await project.rendered()
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(1)

  await project.edit('scene.ts', tableOf(2.4))
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(2)

  await page.getByRole('button', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'History' }).click()
  const versions = page.getByTestId('history').getByRole('listitem')
  await expect(versions).toHaveCount(2)

  await versions.nth(1).click()
  await expect(page.getByRole('status').filter({ hasText: 'Viewing the version from' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore this version' }).click()

  await expect.poll(async () => (await project.status())?.objects?.[0].size[0], { timeout: 30_000 }).toBe(1.6)
  expect(await project.read('scene.ts')).toBe(tableOf(1.6))
  await expect(page.getByRole('button', { name: 'Restore this version' })).toBeHidden()
})

test('a version that renders the same model again is not kept twice', async ({ page }) => {
  const project = await openProject(page, 'Same', { 'scene.ts': tableOf(1.6) })
  await project.rendered()

  await project.edit('assets/colours.txt', 'oak, linen\n')
  expect(await project.list('.studio/history')).toHaveLength(1)

  await project.edit('scene.ts', tableOf(2.4))
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(2)
})
