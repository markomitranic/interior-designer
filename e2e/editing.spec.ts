import { expect, test, type Page } from '@playwright/test'
import { openProject, scene } from './folder'

const room = (tables: string) => scene(`
import { table } from './table.js'
const room = new THREE.Group()
room.name = 'Room'
room.add(${tables})
export default room
`)

const table = (names: string) => scene(`
export function table(${names}) {
  const top = new THREE.Mesh(new THREE.BoxGeometry(length, 0.7, 0.8), new THREE.MeshStandardMaterial())
  top.name = name
  top.userData = { type: 'fixture', heldBy: 'floor' }
  return top
}
`)

const before = { 'scene.js': room("table('Desk')"), 'table.js': table('name, length = 1.6') }

const banner = (page: Page) => page.getByRole('status').filter({ hasText: 'Your AI is making edits to the scene' })

test('while the agent is editing, the model waits and a banner says so, and then every edit shows up at once', async ({ page }) => {
  const project = await openProject(page, 'Editing', before)
  const { renderedAt } = await project.rendered()
  await expect(banner(page)).toBeHidden()

  await project.write('.studio/editing', '')
  await expect(banner(page)).toBeVisible()
  await project.write('scene.js', room("table(1.8, 'Desk'), table(2.4, 'Dining table')"))
  await page.waitForTimeout(1500)
  await project.write('table.js', table('length, name'))
  await project.write('layout.json', JSON.stringify({ objects: { Desk: { at: [3, 0, 0], turn: 0 } } }))
  await page.waitForTimeout(1500)
  expect((await project.status())?.renderedAt).toBe(renderedAt)

  const takenDownAt = new Date().toISOString()
  await project.remove('.studio/editing')
  await expect(banner(page)).toBeHidden()
  await expect.poll(async () => (await project.status())!.renderedAt > takenDownAt).toBe(true)
  const { error, objects } = (await project.status())!
  expect(error).toBeUndefined()
  expect(objects?.map(({ name, size }) => [name, size[0]])).toEqual(expect.arrayContaining([['Desk', 1.8], ['Dining table', 2.4]]))
  expect(objects?.find(({ name }) => name === 'Desk')?.centre[0]).toBe(3)
})

test('a project opened while the agent is editing shows the model it finds', async ({ page }) => {
  const project = await openProject(page, 'Opened halfway', { ...before, '.studio/editing': '' })
  expect((await project.rendered()).ok).toBe(true)
  await expect(banner(page)).toBeVisible()
})

test('History can’t swap the files while the agent is editing them', async ({ page }) => {
  const project = await openProject(page, 'History waits', before)
  await project.rendered()
  await project.edit('table.js', table('name, length = 2'))
  await expect.poll(async () => (await project.list('.studio/history')).length).toBe(2)
  await page.keyboard.press('h')
  const older = page.getByTestId('history').getByRole('listitem').nth(1).getByRole('button')
  await older.click()
  await expect(page.getByRole('button', { name: 'Restore this version' })).toBeEnabled()

  await project.write('.studio/editing', '')
  await expect(page.getByRole('button', { name: 'Restore this version' })).toBeDisabled()
  await expect(older).toBeDisabled()
  await expect(page.getByTestId('history')).toContainText('Can’t do this while your AI is making edits to the scene.')

  await project.remove('.studio/editing')
  await expect(page.getByRole('button', { name: 'Restore this version' })).toBeEnabled()
})
