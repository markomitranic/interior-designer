import { expect, test, type Page } from '@playwright/test'
import { dismissMovingHint, middleOfPicture, openLibrary, openProject, scene, togglePlan } from './folder'

const twoRooms = scene(`
import { house } from 'interior-designer'

const outline = [[-3, -2], [3, -2], [3, 2], [-3, 2]]
const home = new THREE.Group().add(house({
  height: 2.6,
  walls: [
    { name: 'House', path: outline, closed: true },
    { name: 'Partition', path: [[1, -2], [1, 2]], thickness: 0.1 },
  ],
  floors: [{ name: 'Floor', path: outline }],
}))
const arch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), Array.from({ length: 6 }, () => new THREE.MeshStandardMaterial()))
arch.position.set(2, 0.2, 1)
arch.userData.paintable = ['Arch – east', 'Arch – west']
home.add(arch)
home.userData.finishes = {
  'Hague Blue': new THREE.MeshStandardMaterial({ color: '#3f4d57' }),
  'Signal red': new THREE.MeshStandardMaterial({ color: '#ff0000' }),
}
export default home
`)

const inTheWestRoom = { x: 500, y: 215 }

async function open(page: Page, name: string, layout?: object) {
  const project = await openProject(page, name, { 'scene.js': twoRooms, ...(layout && { 'layout.json': JSON.stringify(layout) }) })
  const status = await project.rendered()
  const painted = async () => JSON.parse(await project.read('layout.json') || '{}').paint ?? {}
  return { ...project, opened: status, painted }
}

async function pickPaint(page: Page, name: string) {
  await dismissMovingHint(page)
  await togglePlan(page)
  await openLibrary(page)
  await page.getByRole('button', { name: 'Paint', exact: true }).click()
  await page.getByTestId('paints').getByRole('button', { name }).click()
}

test('a click paints the wall in one room, and Original takes the paint off again', async ({ page }) => {
  const project = await open(page, 'Painting a wall')
  await pickPaint(page, 'Hague Blue')

  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await expect.poll(project.painted).toEqual({ 'House – wall N – inside 1': 'Hague Blue' })

  await page.getByTestId('paints').getByRole('button', { name: 'Original' }).click()
  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await expect.poll(project.painted).toEqual({})

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(project.painted).toEqual({ 'House – wall N – inside 1': 'Hague Blue' })
})

test('Shift paints every wall of the room and none of the room next door', async ({ page }) => {
  const project = await open(page, 'Painting a room')
  await pickPaint(page, 'Hague Blue')

  await page.keyboard.down('Shift')
  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await page.keyboard.up('Shift')
  await expect.poll(project.painted).toEqual({
    'House – wall N – inside 1': 'Hague Blue',
    'House – wall W – inside': 'Hague Blue',
    'House – wall S – inside 2': 'Hague Blue',
    'Partition – inside': 'Hague Blue',
  })
})

test('the agent paints through layout.json, and hears about names that do not exist', async ({ page }) => {
  const project = await open(page, 'Painted by the agent', { objects: {}, groups: {}, paint: { Floor: 'Signal red', 'Arch – east': 'Signal red', Attic: 'Signal red', 'House – wall N – inside': 'Beige' } })

  const { red, green, blue } = await middleOfPicture(page, project, 'top.png')
  expect(red).toBeGreaterThan(green + blue)

  const { logs } = project.opened
  expect(logs.filter(({ text }) => text.includes('“Attic”'))).toHaveLength(1)
  expect(logs.filter(({ text }) => text.includes('“Arch'))).toHaveLength(0)
  expect(logs.filter(({ text }) => text.includes('“Beige”'))).toHaveLength(1)
})
