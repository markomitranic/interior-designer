import { expect, test } from '@playwright/test'
import { clickCentre, openProject, scene } from './folder'

const bedroom = scene(`
import { decide } from 'interior-designer'

const wardrobe = (name, colour) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial({ color: colour }))
  mesh.name = name
  mesh.position.y = 1.05
  return mesh
}

const room = new THREE.Group()
room.add(
  decide('Bedroom storage', {
    Oak: () => wardrobe('Oak wardrobe', '#b48a5a'),
    White: () => wardrobe('White wardrobe', '#f2efe9'),
  }),
  decide('Mirror', {
    'Full height': () => new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.02), new THREE.MeshStandardMaterial()),
    'No mirror': () => new THREE.Group(),
  }),
)
export default room
`)

const decided = scene(`
const wardrobe = (name, colour) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial({ color: colour }))
  mesh.name = name
  mesh.position.y = 1.05
  return mesh
}

const room = new THREE.Group()
room.add(
  wardrobe('White wardrobe', '#f2efe9'),
)
export default room
`)

test('an open decision shows one option at a time and tells the agent what the person picked', async ({ page }) => {
  const project = await openProject(page, 'Deciding', { 'scene.js': bedroom })
  const status = await project.rendered()
  expect(status.decisions).toEqual([
    { name: 'Bedroom storage', options: ['Oak', 'White'] },
    { name: 'Mirror', options: ['Full height', 'No mirror'] },
  ])

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Oak wardrobe')

  await page.getByRole('button', { name: 'Decisions' }).click()
  await page.getByRole('button', { name: 'White' }).click()
  await expect.poll(() => project.read('.studio/decisions.json').then(text => JSON.parse(text || '{}')))
    .toEqual({ 'Bedroom storage': 'White', 'Mirror': 'Full height' })

  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('White wardrobe')
})

test('the project opens with the options the person picked last time', async ({ page }) => {
  const project = await openProject(page, 'Decided', {
    'scene.js': bedroom,
    '.studio/decisions.json': JSON.stringify({ 'Bedroom storage': 'White' }),
  })
  await project.rendered()

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('White wardrobe')
})

test('accepting an option rewrites the code to keep only that option', async ({ page }) => {
  const project = await openProject(page, 'Accepting', { 'scene.js': bedroom })
  await project.rendered()

  await page.getByRole('button', { name: 'Decisions' }).click()
  await page.getByRole('button', { name: 'White' }).click()
  await page.getByRole('button', { name: 'Accept White' }).click()
  await expect(page.getByTestId('sidebar')).not.toContainText('Bedroom storage')

  await page.getByRole('button', { name: 'No mirror' }).click()
  await page.getByRole('button', { name: 'Accept No mirror' }).click()
  await expect(page.getByRole('button', { name: 'Decisions' })).toHaveCount(0)

  expect(await project.read('scene.js')).toBe(decided)
  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('White wardrobe')
})

test('a decision the app can’t find in the code is reported, and the code stays as it was', async ({ page }) => {
  const hidden = bedroom.replace("decide('Mirror'", "decide(['Mir', 'ror'].join('')")
  const project = await openProject(page, 'Hidden decision', { 'scene.js': hidden })
  await project.rendered()

  await page.getByRole('button', { name: 'Decisions' }).click()
  await page.getByText('MirrorFull height').click()
  await page.getByRole('button', { name: 'Accept Full height' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Couldn’t find “Mirror” in the code' })).toBeVisible()
  expect(await project.read('scene.js')).toBe(hidden)
})
