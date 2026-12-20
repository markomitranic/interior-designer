import { expect, test } from '@playwright/test'
import { clickCentre, openProject, scene } from './folder'

const storage = scene(`
const wardrobe = (name, option, colour) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial({ color: colour }))
  mesh.name = name
  mesh.position.y = 1.05
  mesh.userData.decision = 'Bedroom storage'
  mesh.userData.option = option
  return mesh
}

const room = new THREE.Group()
room.add(wardrobe('Oak wardrobe', 'Oak', '#b48a5a'), wardrobe('White wardrobe', 'White', '#f2efe9'))
export default room
`)

test('an open decision shows one option at a time and tells the agent what the person picked', async ({ page }) => {
  const project = await openProject(page, 'Deciding', { 'scene.js': storage })
  const status = await project.rendered()
  expect(status.decisions).toEqual([{ name: 'Bedroom storage', options: ['Oak', 'White'] }])

  await clickCentre(page)
  await expect(page.getByTestId('selection')).toContainText('Oak wardrobe')

  await page.getByRole('button', { name: 'Bedroom storage' }).hover()
  await page.getByRole('button', { name: 'White' }).click()
  await expect.poll(() => project.read('.studio/decisions.json').then(text => JSON.parse(text ?? '{}')))
    .toEqual({ 'Bedroom storage': 'White' })

  await clickCentre(page)
  await expect(page.getByTestId('selection')).toContainText('White wardrobe')
})

test('the project opens with the options the person picked last time', async ({ page }) => {
  const project = await openProject(page, 'Decided', {
    'scene.js': storage,
    '.studio/decisions.json': JSON.stringify({ 'Bedroom storage': 'White' }),
  })
  await project.rendered()

  await clickCentre(page)
  await expect(page.getByTestId('selection')).toContainText('White wardrobe')
})
