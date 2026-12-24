import { expect, test, type Page } from '@playwright/test'
import { clickCentre, dismissMovingHint, middleOfPicture, openProject, pickWalls, scene, togglePlan, type Project } from './folder'

const details = (page: Page) => page.getByTestId('details')
const clickAt = (page: Page, down: number) => page.mouse.click(page.viewportSize()!.width / 2, page.viewportSize()!.height * down)

const find = async (project: Project, name: string) => (await project.status())?.objects?.find(object => object.name === name)

const room = scene(`
const box = (name, size, at, type) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.set(...at)
  if (type) mesh.userData.type = type
  return mesh
}

export default new THREE.Group().add(
  box('Floor', [6, 0.1, 6], [0, -0.05, 0]),
  box('Wall', [6, 2.5, 0.1], [0, 1.25, 0], 'wall'),
  box('Curtains', [2, 1.2, 0.05], [0, 1.6, 0.1], 'fixture'),
)
`)

test('walls and floors can’t be selected, but a to-do can still be pinned on them', async ({ page }) => {
  const project = await openProject(page, 'Structure', { 'scene.js': scene(`
const floor = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 6), new THREE.MeshStandardMaterial())
floor.name = 'Oak floor'
export default new THREE.Group().add(floor)
`) })
  await project.rendered()
  expect(await find(project, 'Oak floor')).toMatchObject({ type: 'structure' })

  await clickCentre(page)
  await expect(details(page)).toBeHidden()

  await page.keyboard.press('n')
  await clickCentre(page)
  await expect(page.getByText('On Oak floor')).toBeVisible()
})

test('what hangs on a wall stays whole and can be clicked when the wall is down', async ({ page }) => {
  const project = await openProject(page, 'Curtains', { 'scene.js': room })
  await project.rendered()
  await dismissMovingHint(page)
  await togglePlan(page)
  await pickWalls(page, 'Walls down')
  await clickCentre(page)
  await expect(details(page)).toContainText('Curtains')
})

test('every door and window of the kit opens and closes, except the ones that are fixed', async ({ page }) => {
  const project = await openProject(page, 'Openings', {
    'scene.js': scene(`
import { house } from 'interior-designer'
export default house({
  walls: [{ name: 'Wall', path: [[-4, 0], [4, 0]] }],
  doors: [{ name: 'Door', at: [0, 0], opens: 'out' }],
  windows: [
    { name: 'Window', at: [2.5, 0] },
    { name: 'Fixed window', at: [-2.5, 0], opens: false },
  ],
})
`),
    'layout.json': JSON.stringify({ objects: {}, groups: {}, props: { Window: { open: true } } }),
  })
  const status = await project.rendered()
  expect(status.logs).toEqual([])
  expect(await find(project, 'Wall')).toMatchObject({ type: 'wall' })
  expect(await find(project, 'Fixed window')).toMatchObject({ type: 'fixture' })
  expect((await find(project, 'Fixed window'))?.props).toBeUndefined()
  expect((await find(project, 'Window'))!.size[2]).toBeGreaterThan(1)

  const closed = (await find(project, 'Door'))!
  expect(closed).toMatchObject({ type: 'fixture', props: { open: false } })
  expect(closed.size[2]).toBeLessThan(0.4)

  await dismissMovingHint(page)
  await togglePlan(page)
  await clickAt(page, 0.65)
  await expect(details(page)).toContainText('Door')
  await expect(details(page)).toContainText('Fixed in place')
  await page.getByRole('group', { name: 'Properties' }).getByRole('switch', { name: 'Open' }).click()
  await expect.poll(async () => (await find(project, 'Door'))!.size[2]).toBeGreaterThan(0.8)
  expect((await project.layout()).props).toEqual({ Window: { open: true }, Door: { open: true } })
})

test('a type the app doesn’t know is reported to the agent', async ({ page }) => {
  const project = await openProject(page, 'Mistyped', { 'scene.js': room.replace("'fixture'", "'door'") })
  const { logs } = await project.rendered()
  expect(logs).toEqual([{ level: 'warn', text: 'userData.type is one of \'wall\', \'roof\', \'fixture\', \'backdrop\', but it isn’t on “Curtains”: "door".' }])
})

test('tiles stay on a wall that stands, however far its cladding sticks out', async ({ page }) => {
  const project = await openProject(page, 'Tiles', { 'scene.js': scene(`
import { house } from 'interior-designer'

const slab = (name, color, depth, z) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2.2, depth), new THREE.MeshBasicMaterial({ color }))
  mesh.name = name
  mesh.position.set(0, 1.2, z)
  mesh.userData.type = 'wall'
  return mesh
}

export default new THREE.Group().add(
  house({ name: 'House', thickness: 0.35, walls: [{ name: 'Room', path: [[-3, -2], [3, -2], [3, 2], [-3, 2]], closed: true }] }),
  slab('Cladding', '#222222', 0.1, -2.3),
  slab('Tiles', '#ff0000', 0.01, -1.815),
)
`) })
  await project.rendered()
  await project.write('.studio/look.json', '{ "object": "Tiles" }')
  await expect.poll(() => project.read('.studio/look.json')).toBeNull()

  const { red, green } = await middleOfPicture(page, project, 'look-1.png')
  expect(red - green).toBeGreaterThan(100)
})
