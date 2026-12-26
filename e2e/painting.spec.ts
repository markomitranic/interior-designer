import { expect, test, type Page } from '@playwright/test'
import { dismissMovingHint, middleOfPicture, openProject, scene, lookFromAbove } from './folder'

const twoRooms = scene(`
import { finishes, house, type Path } from 'interior-designer'

const outline: Path = [[-3, -2], [3, -2], [3, 2], [-3, 2]]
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
home.userData.finishes = await finishes({
  walls: { Paint: { 'Borneo': { color: '#586a5e', gloss: 7 }, 'Dune': { color: '#cdc1b3' } } },
  floors: { Linoleum: { 'Signal red': { color: '#ff0000' } } },
})
export default home
`)

const inTheWestRoom = { x: 500, y: 215 }
const onTheFloor = { x: 560, y: 420 }

async function open(page: Page, name: string, layout?: object) {
  const project = await openProject(page, name, { 'scene.ts': twoRooms, ...(layout && { 'layout.json': JSON.stringify(layout) }) })
  const status = await project.rendered()
  const painted = async () => JSON.parse(await project.read('layout.json') || '{}').paint ?? {}
  return { ...project, opened: status, painted }
}

async function pick(page: Page, name: string) {
  await dismissMovingHint(page)
  await lookFromAbove(page)
  await page.getByTestId('sidebar').getByRole('button', { name: 'Walls & floors', exact: true }).click()
  await page.getByTestId('finishes').getByRole('button', { name }).click()
}

test('a click paints the wall in one room, and Original takes the paint off again', async ({ page }) => {
  const project = await open(page, 'Painting a wall')
  await pick(page, 'Borneo')

  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await expect.poll(project.painted).toEqual({ 'House – wall N – inside 1': 'Borneo' })

  await page.getByTestId('finishes').getByRole('button', { name: 'Original' }).click()
  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await expect.poll(project.painted).toEqual({})

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(project.painted).toEqual({ 'House – wall N – inside 1': 'Borneo' })
})

test('Shift paints every wall of the room and none of the room next door', async ({ page }) => {
  const project = await open(page, 'Painting a room')
  await pick(page, 'Borneo')

  await page.keyboard.down('Shift')
  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await page.keyboard.up('Shift')
  await expect.poll(project.painted).toEqual({
    'House – wall N – inside 1': 'Borneo',
    'House – wall W – inside': 'Borneo',
    'House – wall S – inside 2': 'Borneo',
    'Partition – inside': 'Borneo',
  })
})

test('a floor finish goes on the floor and never on a wall', async ({ page }) => {
  const project = await open(page, 'Laying a floor')
  await pick(page, 'Borneo')
  await page.getByRole('button', { name: 'Floors', exact: true }).click()
  await page.getByTestId('finishes').getByRole('button', { name: 'Signal red' }).click()

  await page.mouse.click(inTheWestRoom.x, inTheWestRoom.y)
  await page.mouse.click(onTheFloor.x, onTheFloor.y)
  await expect.poll(project.painted).toEqual({ Floor: 'Signal red' })
})

test('the agent paints through layout.json, and hears about names that do not exist', async ({ page }) => {
  const project = await open(page, 'Painted by the agent', { objects: {}, groups: {}, paint: { Floor: 'Signal red', 'Arch – east': 'Dune', Attic: 'Dune', 'House – wall N – inside': 'Beige', 'House – wall S – inside': 'Signal red' } })

  const { red, green, blue } = await middleOfPicture(page, project, 'top.png')
  expect(red).toBeGreaterThan(green + blue)

  const { logs } = project.opened
  expect(logs.filter(({ text }) => text.includes('“Attic”'))).toHaveLength(1)
  expect(logs.filter(({ text }) => text.includes('“Arch'))).toHaveLength(0)
  expect(logs.filter(({ text }) => text.includes('“Beige”'))).toHaveLength(1)
  expect(logs.filter(({ text }) => text.includes('“Signal red”'))).toHaveLength(1)
})
