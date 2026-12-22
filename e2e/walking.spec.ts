import { expect, test, type Page } from '@playwright/test'
import { middleOfPicture, openProject, scene, type Project } from './folder'

test.use({ channel: 'chromium' })

const room = scene(`
const wall = (name, [width, depth], [x, z], color) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 3, depth), new THREE.MeshBasicMaterial({ color }))
  mesh.name = name
  mesh.position.set(x, 1.5, z)
  mesh.userData.wall = true
  return mesh
}

const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, 10).translate(0, -0.05, 0), new THREE.MeshBasicMaterial({ color: '#808080' }))
floor.name = 'Floor'

export default new THREE.Group().add(
  floor,
  wall('Outer wall N', [10, 0.1], [0, -5], '#0000ff'),
  wall('Outer wall E', [0.1, 10], [5, 0], '#00ff00'),
  wall('Outer wall S', [10, 0.1], [0, 5], '#0000ff'),
  wall('Outer wall W', [0.1, 10], [-5, 0], '#0000ff'),
  wall('Inner wall', [8, 0.1], [0, -2.5], '#ff0000'),
)
`)

const roofed = room.replace('  floor,\n', "  floor,\n  roof,\n").replace('export default', `const roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, 10).translate(0, 3.05, 0), new THREE.MeshBasicMaterial({ color: '#00ff00' }))
roof.name = 'Roof'
roof.userData.roof = true

export default`)

const TO_THE_EAST = 1012
const UP = 650

async function explore(page: Page, name: string, model = room) {
  const project = await openProject(page, name, { 'scene.js': model })
  await project.rendered()
  await page.getByRole('button', { name: 'Explore' }).click()
  await expect(page.getByText('Click to walk around')).toBeVisible()
  return project
}

async function walk(page: Page) {
  await page.mouse.click(120, 700)
  await expect(page.getByTestId('walking')).toBeVisible()
}

const sees = (page: Page, project: Project, colour: 'red' | 'green' | 'blue') => expect(async () => {
  const { [colour]: seen, ...others } = await middleOfPicture(page, project, 'view.png')
  expect(seen).toBeGreaterThan(Math.max(...Object.values<number>(others)) + 60)
}).toPass({ timeout: 8_000 })

test('Explore puts you inside the room with every wall up, and Storage takes you back out', async ({ page }) => {
  const project = await explore(page, 'Stepping in')
  const walls = page.getByRole('group', { name: 'Walls' })

  await sees(page, project, 'red')
  await expect(walls).toBeHidden()

  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  await expect(walls).toBeVisible()
})

test('clicking Explore while the model still loads puts you inside once it is there', async ({ page }) => {
  const project = await openProject(page, 'Impatient', { 'scene.js': `${room}\nawait new Promise(resolve => setTimeout(resolve, 2500))\n` })
  await page.getByRole('button', { name: 'Explore' }).click()
  await project.rendered()

  await expect(page.getByText('Click to walk around')).toBeVisible()
  await walk(page)
})

test('looking up inside shows the ceiling', async ({ page }) => {
  const project = await explore(page, 'Looking up', roofed)
  await sees(page, project, 'red')

  await walk(page)
  await page.mouse.move(120, 700 - UP, { steps: 20 })
  await page.keyboard.press('Escape')
  await sees(page, project, 'green')
})

test('going back to Storage while still stepping inside leaves you outside', async ({ page }) => {
  const project = await openProject(page, 'Changing your mind', { 'scene.js': room })
  await project.rendered()

  await page.getByRole('button', { name: 'Explore' }).click()
  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('group', { name: 'Walls' })).toBeVisible()
})

test('after a click the mouse alone looks around, and Esc gives the cursor back without losing the view', async ({ page }) => {
  const project = await explore(page, 'Looking about')
  await sees(page, project, 'red')

  await page.mouse.move(120 + TO_THE_EAST, 700, { steps: 20 })
  await page.waitForTimeout(1000)
  await sees(page, project, 'red')

  await walk(page)
  await page.mouse.move(120 + TO_THE_EAST, 700, { steps: 20 })
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('walking')).toBeHidden()
  await sees(page, project, 'green')
})

test('N while walking pins a to-do on what you are looking at', async ({ page }) => {
  const project = await explore(page, 'Pointing')
  await walk(page)

  await page.keyboard.press('n')
  await expect(page.getByTestId('walking')).toBeHidden()
  await page.getByPlaceholder('What should change here?').fill('Paint this white')
  await page.getByRole('button', { name: 'Add to-do', exact: true }).click()

  await expect.poll(async () => JSON.parse(await project.read('notes.json') || '[]')).toEqual([expect.objectContaining({ text: 'Paint this white', object: 'Inner wall' })])
})

test('zooming out shows the house from above, and Walk around goes straight back in', async ({ page }) => {
  await explore(page, 'In and out')
  const walls = page.getByRole('group', { name: 'Walls' })

  await page.getByText('Click to walk around').hover({ force: true })
  for (let notch = 0; notch < 6; notch++) await page.mouse.wheel(0, 400)
  await expect(walls).toBeVisible()

  await page.getByRole('button', { name: 'Walk around', exact: true }).click()
  await expect(page.getByTestId('walking')).toBeVisible()
  await expect(walls).toBeHidden()
})
