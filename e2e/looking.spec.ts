import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { clickCentre, dismissMovingHint, inPerspective, lockPointerInPage, middleOfPicture, middleOfScreen, note, openProject, pickWalls, pickedWalls, scene, lookFromAbove, togglePlan, standInside, zoomTo, type Project } from './folder'

const room = scene(`
const plaster = new THREE.MeshStandardMaterial()
const wall = (name: string, [width, depth]: [number, number], [x, z]: [number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 4, depth), plaster)
  mesh.name = name
  mesh.position.set(x, 2, z)
  mesh.userData.type = 'wall'
  return mesh
}

const column = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 1), plaster)
column.name = 'Column'
column.position.y = 1.5
column.userData.type = 'fixture'

const room = new THREE.Group()
room.add(
  column,
  wall('Wall N', [4.2, 0.1], [0, -2.05]),
  wall('Wall S', [4.2, 0.1], [0, 2.05]),
  wall('Wall W', [0.1, 4], [-2.05, 0]),
  wall('Wall E', [0.1, 4], [2.05, 0]),
)
export default room
`)

const house = scene(`
const block = (name: string, level: number, bottom: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 4), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.y = bottom + 0.6
  mesh.userData.level = level
  mesh.userData.type = 'fixture'
  return mesh
}

const house = new THREE.Group()
house.add(block('Ground block', 0, 0), block('Upper block', 1, 1.2))
export default house
`)

test('clicking an object shows its size and tells the agent what was clicked', async ({ page }) => {
  const project = await openProject(page, 'Clicking', {
    'scene.ts': scene(`
const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial())
wardrobe.name = 'Wardrobe 220×60'
wardrobe.position.y = 1.05
wardrobe.userData.type = 'fixture'
export default wardrobe
`),
  })
  await project.rendered()

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Wardrobe 220×60')
  await expect(page.getByTestId('details')).toContainText('220 × 60 × 210 cm')

  await expect.poll(async () => JSON.parse(await project.read('.studio/selection.json') || '{}').name).toBe('Wardrobe 220×60')
  const selection = JSON.parse((await project.read('.studio/selection.json'))!)
  expect(selection.size).toEqual([2.2, 2.1, 0.6])
  expect(selection.point).toHaveLength(3)

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('details')).toBeHidden()
})

test('clicking beside the selected object only lets go of it, and the next click selects', async ({ page }) => {
  const project = await openProject(page, 'Letting go', {
    'scene.ts': scene(`
const box = (name: string, x: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.position.x = x
  mesh.userData.type = 'fixture'
  return mesh
}

export default new THREE.Group().add(box('Left box', -1), box('Right box', 1))
`),
  })
  await project.rendered()
  const { width, height } = page.viewportSize()!
  const left = () => page.mouse.click(width / 2 - 60, height / 2)
  const right = () => page.mouse.click(width / 2 + 60, height / 2)
  const details = page.getByTestId('details')

  await left()
  await expect(details).toContainText('Left box')
  await right()
  await expect(details).toBeHidden()
  await right()
  await expect(details).toContainText('Right box')
})

test('walls can be put up, cut away on the camera side, or taken down', async ({ page }) => {
  const project = await openProject(page, 'Walls', { 'scene.ts': room })
  await project.rendered()

  await standInside(page)
  await page.locator('body').press('s', { delay: 2200 })
  await pickWalls(page, 'Walls up')
  await clickCentre(page)
  await expect(page.getByTestId('details')).toBeHidden()

  await pickWalls(page, 'Dollhouse')
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Column')

  await page.keyboard.press('Escape')
  await pickWalls(page, 'Walls up')
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  await expect(pickedWalls(page)).toHaveAccessibleName('Walls down')
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Column')
})

test('a model with levels gets a floor switcher that hides the floors above', async ({ page }) => {
  const project = await openProject(page, 'Levels', { 'scene.ts': house })
  await project.rendered()

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Ground block')
  await page.keyboard.press('Escape')

  await page.keyboard.press('PageUp')
  await expect(page.getByRole('button', { name: '1st' })).toHaveAttribute('aria-pressed', 'true')
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Upper block')
})

test('Full puts the roof on the whole house, and picking a floor leaves it on', async ({ page }) => {
  const project = await openProject(page, 'Roofed', {
    'scene.ts': house.replace("export default house", `const roof = block('Roof', 1, 2.4)
roof.userData.type = 'roof'
house.add(roof)
export default house`),
  })
  await project.rendered()
  await lookFromAbove(page)

  await pickWalls(page, 'Full')
  await clickCentre(page)
  await expect(page.getByTestId('details')).toBeHidden()

  for (const floor of ['1st', 'Ground']) {
    await page.getByRole('button', { name: floor }).click()
    await expect(page.getByRole('button', { name: floor })).toHaveAttribute('aria-pressed', 'true')
    await expect(pickedWalls(page)).toHaveAccessibleName('Full')
    await clickCentre(page)
    await expect(page.getByTestId('details')).toBeHidden()
  }

  await pickWalls(page, 'Dollhouse')
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Ground block')
})

test('a house with one floor has no floor switcher', async ({ page }) => {
  const project = await openProject(page, 'Flat', { 'scene.ts': house.replace(/mesh.userData.level = level\n/, '') })
  await project.rendered()

  await expect(page.getByRole('group', { name: 'Mode' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Floor' })).toHaveCount(0)
})

test('floors use the names the model gives them', async ({ page }) => {
  const project = await openProject(page, 'Named levels', {
    'scene.ts': house.replace("block('Upper block', 1, 1.2))", "block('Upper block', 1, 1.2))\nhouse.children[1].userData.levelName = 'Attic'"),
  })
  await project.rendered()

  await expect(page.getByRole('navigation', { name: 'View' }).getByRole('button', { name: 'Attic' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ground' })).toBeVisible()
})

const place = (page: Page, name: 'Inside' | 'Dollhouse') => page.getByRole('group', { name: 'Where you are' }).getByRole('button', { name })

test('a project always opens on the ground floor, editing in 3D from above, with the light following the system', async ({ page }) => {
  const project = await openProject(page, 'Opening', { 'scene.ts': house }, '3D')
  await project.rendered()

  const opensAsNew = async () => {
    await expect(page.getByRole('button', { name: 'Ground' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Edit' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Your AI', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await inPerspective(page, true)
    await expect(place(page, 'Dollhouse')).toHaveAttribute('aria-pressed', 'true')
    await expect(pickedWalls(page)).toHaveAccessibleName('Dollhouse')
    await page.getByRole('button', { name: 'Camera', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true')
  }

  await opensAsNew()

  await page.getByRole('button', { name: '1st' }).click()
  await page.getByRole('button', { name: 'Evening' }).click()
  await page.reload()
  await project.rendered()

  await opensAsNew()
})

test('the light cycles from auto through the day', async ({ page }) => {
  const project = await openProject(page, 'Light', { 'scene.ts': house })
  await project.rendered()

  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  for (const name of ['Dawn', 'Day', 'Dusk', 'Evening', 'Auto']) {
    await page.keyboard.press('l')
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
  }
})

test('the plan view looks straight down and keeps working with clicks', async ({ page }) => {
  const project = await openProject(page, 'Plan', { 'scene.ts': house })
  await project.rendered()

  await page.getByRole('button', { name: '1st' }).click()
  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Upper block')

  await page.keyboard.press('v')
  await expect(pickedWalls(page)).toHaveCount(1)
})

test('an agent can ask for close-ups of named objects and gets a picture of each', async ({ page }) => {
  const project = await openProject(page, 'Close-ups', {
    'scene.ts': scene(`
const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial())
wardrobe.name = 'Wardrobe 220×60'
wardrobe.position.y = 1.05
export default wardrobe
`),
  })
  await project.rendered()

  await project.write('.studio/look.json', JSON.stringify([
    { object: 'Wardrobe 220×60', from: 'left', alone: true },
    { object: 'Sofa' },
    { object: 'Wardrobe 220×60', traced: true },
    { object: 'Wardrobe 220×60', light: 'night' },
  ]))

  await expect.poll(() => project.read('.studio/look.json'), { timeout: 20_000 }).toBeNull()
  const { pictures } = JSON.parse((await project.read('.studio/looked.json'))!)

  expect(pictures[0]).toMatchObject({ object: 'Wardrobe 220×60', picture: 'look-1.png' })
  expect(pictures[1]).toMatchObject({ object: 'Sofa', error: 'There is no object named “Sofa”.' })
  expect(pictures[2].error).toContain('There are no traced pictures anymore')
  expect(pictures[3].error).toBe('light is dawn, day, dusk, evening or a time like "14:30".')
  expect((await project.read('.studio/look-1.png'))?.length).toBeGreaterThan(1000)
})

test('a close-up never shows on the person’s screen', async ({ page }) => {
  const project = await openProject(page, 'Behind the scenes', {
    'scene.ts': scene(`
import { adjustable } from 'interior-designer'

const wall = adjustable({ paint: { type: 'color', label: 'Paint', default: '#00ff00' } }, ({ paint }) =>
  new THREE.Mesh(new THREE.BoxGeometry(6, 6, 6), new THREE.MeshStandardMaterial({ color: paint })))
wall.name = 'Wall'

const cup = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial())
cup.name = 'Cup'
cup.position.set(0, 0, 5)
export default new THREE.Group().add(wall, cup)
`),
  })
  await project.rendered()
  await page.waitForTimeout(1500)

  await page.evaluate(() => {
    const screen = document.querySelector('canvas')!
    const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
    const seen = new Set<string>()
    Object.assign(window, { seen })
    const look = () => {
      pen.drawImage(screen, -screen.width / 2, -screen.height / 2)
      const [red, green] = pen.getImageData(0, 0, 1, 1).data
      seen.add(green > red + 40 ? 'green' : red > green + 40 ? 'red' : 'neither')
      requestAnimationFrame(look)
    }
    look()
  })

  await project.write('.studio/look.json', JSON.stringify([
    { object: 'Wall', props: { paint: '#ff0000' } },
    { object: 'Cup', alone: true },
    { object: 'Wall', light: 'evening' },
  ]))
  await expect.poll(() => project.read('.studio/look.json'), { timeout: 20_000 }).toBeNull()
  await page.waitForTimeout(500)
  expect(JSON.parse((await project.read('.studio/looked.json'))!).pictures).toMatchObject([{ picture: 'look-1.png' }, { picture: 'look-2.png' }, { picture: 'look-3.png' }])
  expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual(['green'])
})

const outside = scene(`
const plot = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), new THREE.MeshStandardMaterial({ color: '#00ff00' }))
plot.name = 'Plot'

const sky = new THREE.Mesh(new THREE.SphereGeometry(200), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.BackSide }))
const tree = new THREE.Mesh(new THREE.SphereGeometry(3), new THREE.MeshStandardMaterial({ color: '#ff0000' }))
tree.position.set(0, 4, 9)
tree.userData.aside = true

const backdrop = new THREE.Group().add(sky, tree)
backdrop.userData.type = 'backdrop'
export default new THREE.Group().add(plot, backdrop)
`)

async function middleOf(page: Page, project: Project, look: { from: number[], at: number[], light?: string, season?: string, weather?: string }) {
  await project.write('.studio/look.json', JSON.stringify([look]))
  await expect.poll(() => project.read('.studio/look.json'), { timeout: 20_000 }).toBeNull()

  return middleOfPicture(page, project, 'look-1.png')
}

test('a wall cut low shows its side, and never covers what stands in front of it', async ({ page }) => {
  const project = await openProject(page, 'Cut low', {
    'scene.ts': scene(`
const box = (size: THREE.Vector3Tuple, at: THREE.Vector3Tuple, color: string, isWall: boolean) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }))
  mesh.position.set(...at)
  if (isWall) Object.assign(mesh.userData, { type: 'wall', solid: true })
  return mesh
}

export default new THREE.Group().add(
  box([6, 0.1, 6], [0, -0.05, 0], '#00ff00', false),
  box([6, 2.6, 0.2], [0, 1.3, -3], '#0000ff', true),
  box([6, 2.6, 0.2], [0, 1.3, 0], '#0000ff', true),
  box([6, 2.6, 0.2], [0, 1.3, 3], '#0000ff', true),
  box([0.1, 0.6, 0.1], [0, 0.3, 0.2], '#ff0000', false),
)
`),
  })
  await project.rendered()

  const leg = await middleOf(page, project, { from: [0, 1, 2.4], at: [0, 0.1, 0.1] })
  const side = await middleOf(page, project, { from: [1, 1, 2.4], at: [1, 0.1, 0.1] })
  const top = { from: [1, 3, 1], at: [1, 0.2, 0] }
  const day = await middleOf(page, project, top)
  const evening = await middleOf(page, project, { ...top, light: 'evening' })

  expect(leg.red).toBeGreaterThan(leg.blue + 60)
  expect(side.blue).toBeGreaterThan(side.red + 60)
  expect(Math.min(day.red, day.green)).toBeGreaterThan(day.blue - 30)
  expect(Math.min(evening.red, evening.green)).toBeGreaterThan(evening.blue - 30)
  expect(evening.red).toBeLessThan(day.red - 40)
})

test('Show all and Reset keep you on the floor, 175 cm tall, however deep the foundations go', async ({ page }) => {
  const project = await openProject(page, 'Eye height', {
    'scene.ts': scene(`
const foundations = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 12).translate(0, -1.5, 0), new THREE.MeshStandardMaterial())
foundations.name = 'Foundations'
export default foundations
`),
  })
  await project.rendered()
  const height = page.locator('.height .wheel-value')

  await standInside(page)
  await expect(height).toHaveText('175 cm')
  await page.getByRole('slider', { name: 'Your height' }).fill('30')
  await page.keyboard.press('r')
  await page.waitForTimeout(800)
  await zoomTo(page, 0)
  await expect(height).toHaveText('175 cm')
})

test('the field of view names its best known settings', async ({ page }) => {
  const project = await openProject(page, 'Lenses', { 'scene.ts': house })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  await lookFromAbove(page)
  const slider = page.getByRole('slider', { name: 'Field of view' })

  await expect(page.getByText('Best', { exact: true })).toBeVisible()
  await slider.fill('50')
  await expect(page.getByText('Nifty 50', { exact: true })).toBeVisible()
  await slider.fill('70')
  await expect(page.getByText('Nifty 50', { exact: true })).toBeHidden()
})

test('an agent’s picture is lit by day unless it asks for the evening, whatever light the person has on', async ({ page }) => {
  const project = await openProject(page, 'Dusk', { 'scene.ts': outside })
  await project.rendered()
  const up = { from: [0, 2, 0], at: [0, 50, -50] }
  await page.getByRole('button', { name: 'Camera', exact: true }).click()

  await page.getByRole('button', { name: 'Day', exact: true }).click()
  await page.waitForTimeout(1000)
  const screenByDay = await middleOfScreen(page)
  const evening = await middleOf(page, project, { ...up, light: 'evening' })
  await page.waitForTimeout(1000)
  expect(await middleOfScreen(page)).toEqual(screenByDay)

  await page.getByRole('button', { name: 'Evening' }).click()
  await expect.poll(async () => (await middleOfScreen(page)).green).toBeLessThan(screenByDay.green - 20)
  const day = await middleOf(page, project, up)

  expect(day.red).toBeGreaterThan(220)
  expect(evening.red).toBeLessThan(170)
})

test('a neighbour’s lamplit window follows the time: dark by day, glowing after sunset', async ({ page }) => {
  const street = scene(`
const plot = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), new THREE.MeshStandardMaterial())
const glass = new THREE.MeshBasicMaterial({ color: '#202428' })
const pane = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.2), glass)
pane.position.set(0, 4, -20)
pane.userData.time = ({ dark }) => glass.color.set(dark ? '#ffc070' : '#202428')

const backdrop = new THREE.Group().add(pane)
backdrop.userData.type = 'backdrop'
export default new THREE.Group().add(plot, backdrop)
`)
  const project = await openProject(page, 'Lamplight', { 'scene.ts': street })
  await project.rendered()
  const across = { from: [0, 4, 0], at: [0, 4, -20] }
  const evening = await middleOf(page, project, { ...across, light: 'evening' })
  const day = await middleOf(page, project, { ...across, light: 'day' })
  const winterAfternoon = await middleOf(page, project, { ...across, light: '16:30', season: 'winter' })

  expect(evening.red).toBeGreaterThan(200)
  expect(evening.red).toBeGreaterThan(evening.blue + 60)
  expect(day.red).toBeLessThan(70)
  expect(winterAfternoon.red).toBeGreaterThan(200)
})

test('the presets follow the sun of the season, and the slider sets any time', async ({ page }) => {
  const project = await openProject(page, 'Seasons', { 'scene.ts': house })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  const time = page.locator('.time-of-day .slider-value')

  await page.getByRole('button', { name: 'Winter' }).click()
  await page.getByRole('button', { name: 'Evening' }).click()
  await expect(time).toHaveText('16:45')
  await expect(page.getByText(/Sunrise 08:3\d/)).toBeVisible()
  await page.getByRole('button', { name: 'Summer' }).click()
  await expect(time).toHaveText('23:00')
  await page.getByRole('button', { name: 'Dawn' }).click()
  await expect(time).toHaveText('04:57')
  await page.getByRole('button', { name: 'Dusk' }).click()
  await expect(time).toHaveText('21:29')
  await page.getByRole('button', { name: 'Day', exact: true }).click()
  await expect(time).toHaveText('11:00')

  await page.getByRole('slider', { name: 'Time' }).fill('14.5')
  await expect(time).toHaveText('14:30')
  await expect(page.getByRole('group', { name: 'Light' }).locator('[aria-pressed="true"]')).toHaveCount(0)
})

test('a project hears the season and the time, at its own place', async ({ page }) => {
  const project = await openProject(page, 'Snow', {
    'scene.ts': scene(`
const lawn = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), new THREE.MeshStandardMaterial({ color: '#00ff00' }))
const snow = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), new THREE.MeshStandardMaterial({ color: '#ffffff' }))
snow.position.y = 0.2
snow.userData.time = ({ season }, object) => { object.visible = season === 'winter' }
const home = new THREE.Group().add(lawn, snow)
home.userData.place = { latitude: 69.65, longitude: 18.96, north: 0, timeZone: 'Europe/Oslo' }
export default home
`),
  })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  await page.getByRole('button', { name: 'Summer' }).click()
  await expect(page.getByText('The sun doesn’t set or rise that day')).toBeVisible()

  const above = { from: [0.5, 4, 0.5], at: [0, 0, 0] }
  const summer = await middleOf(page, project, { ...above, season: 'summer' })
  const winter = await middleOf(page, project, { ...above, season: 'winter' })

  expect(summer.green).toBeGreaterThan(summer.blue + 60)
  expect(winter.blue).toBeGreaterThan(winter.green - 30)
})

test('at dusk the sky glows where the sun went down, and stays blue overhead', async ({ page }) => {
  const project = await openProject(page, 'Dusk', {
    'scene.ts': scene(`
const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4), new THREE.MeshStandardMaterial({ color: '#ffffff' }))
const tree = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff' }))
tree.position.set(0, -20, 0)
const backdrop = new THREE.Group().add(tree)
backdrop.userData.type = 'backdrop'
export default new THREE.Group().add(floor, backdrop)
`),
  })
  await project.rendered()

  const west = { from: [0, 2, 0], at: [-10, 2.4, 0], season: 'spring' }
  const glow = await middleOf(page, project, { ...west, light: 'dusk' })
  const overhead = await middleOf(page, project, { from: [0, 2, 0], at: [0.1, 12, 0], season: 'spring', light: '18:40' })

  expect(glow.red).toBeGreaterThan(glow.blue + 40)
  expect(overhead.blue).toBeGreaterThan(overhead.red + 10)
})

test('cloudy weather greys the sky, and a project hears it', async ({ page }) => {
  const project = await openProject(page, 'Weather', {
    'scene.ts': scene(`
const plot = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), new THREE.MeshStandardMaterial())
const flag = new THREE.MeshBasicMaterial()
const sign = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.2), flag)
sign.position.set(0, 2, -4)
sign.userData.time = ({ weather }) => flag.color.set(weather === 'cloudy' ? '#ff0000' : '#0000ff')

const hill = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 4), new THREE.MeshStandardMaterial())
hill.position.set(0, 0.5, 60)
const backdrop = new THREE.Group().add(hill)
backdrop.userData.type = 'backdrop'
export default new THREE.Group().add(plot, sign, backdrop)
`),
  })
  await project.rendered()
  const sky = { from: [0, 1.7, 0], at: [0, 60, -30] }
  const sign = { from: [0, 2, 0], at: [0, 2, -4] }

  const sunnySky = await middleOf(page, project, { ...sky, weather: 'sunny' })
  const cloudySky = await middleOf(page, project, { ...sky, weather: 'cloudy' })
  const cloudySign = await middleOf(page, project, { ...sign, weather: 'cloudy' })

  expect(sunnySky.blue).toBeGreaterThan(sunnySky.red + 60)
  expect(Math.abs(cloudySky.blue - cloudySky.red)).toBeLessThan(25)
  expect(cloudySky.green).toBeGreaterThan(150)
  expect(cloudySign.red).toBeGreaterThan(cloudySign.blue + 100)
})

test('a tree outside the plot steps aside when you look down past it, and stays at eye level', async ({ page }) => {
  const project = await openProject(page, 'Aside', { 'scene.ts': outside })
  await project.rendered()

  const fromAbove = await middleOf(page, project, { from: [0, 8, 18], at: [0, 0, 0] })
  const fromTheStreet = await middleOf(page, project, { from: [0, 1.7, 18], at: [0, 4, 9] })

  expect(fromAbove.green).toBeGreaterThan(fromAbove.red)
  expect(fromTheStreet.red).toBeGreaterThan(fromTheStreet.green)
})

test('Normal Quality downloads the view as it is, without rendering', async ({ page }) => {
  const project = await openProject(page, 'Snap', { 'scene.ts': house })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Normal Quality' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^Snap .*\.jpg$/)
  await expect(page.getByRole('status')).toContainText('Picture saved')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const picture = (await readFile(await download.path())).toString('base64')
  const size = await page.evaluate(async source => {
    const image = await createImageBitmap(await (await fetch(source)).blob())
    return [image.width, image.height]
  }, `data:image/jpeg;base64,${picture}`)
  expect(size).toEqual([1280, 800])
})

test('a finished render can be copied or downloaded, and shows how to turn it into a photo', async ({ page, context }) => {
  test.slow()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const project = await openProject(page, 'Photo', { 'scene.ts': house })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()

  const downloads: string[] = []
  page.on('download', download => downloads.push(download.suggestedFilename()))
  await page.getByRole('button', { name: 'High Quality' }).click()
  const ready = page.getByRole('dialog', { name: 'Your picture is ready' })
  await expect(ready).toBeVisible({ timeout: 90_000 })
  await page.mouse.click(5, 400)
  await page.waitForTimeout(1000)
  expect(downloads).toEqual([])

  await ready.getByRole('button', { name: 'Copy picture' }).click()
  await expect(page.getByRole('status')).toContainText('Picture copied')
  const copied = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    const { width, height } = await createImageBitmap(await item.getType('image/png'))
    return [width, height]
  })
  expect(copied).toEqual([1280, 800])

  await ready.getByRole('button', { name: 'Download' }).click()
  await expect.poll(() => downloads).toEqual([expect.stringMatching(/^Photo .*\.jpg$/)])

  await ready.getByRole('button', { name: 'Copy this message' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Make this shot photorealistic')
  await expect(ready.getByRole('link', { name: 'Open Gemini' })).toBeVisible()
  await expect(ready.getByRole('link', { name: 'Open ChatGPT' })).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(ready).toBeHidden()
})

test('scrolling zooms the floor plan at the cursor, and keeps it for next time, also on another floor', async ({ page }) => {
  const project = await openProject(page, 'Scrolling', { 'scene.ts': house })
  await project.rendered()
  await dismissMovingHint(page)
  await project.fill(note('a', 'Corner', { at: [1, 1, -1.5], object: null }))
  await project.fill(note('b', 'Other corner', { at: [-1, 1, -1.5], object: null }))
  const pin = async (number: number) => (await page.getByRole('button', { name: `To-do ${number}`, exact: true }).boundingBox())!
  const apart = async () => (await pin(1)).x - (await pin(2)).x
  await expect.poll(apart).toBeGreaterThan(10)

  const whole = await apart()
  const corner = await pin(1)
  await page.mouse.move(corner.x + corner.width / 2 + 40, corner.y + corner.height / 2)
  await page.mouse.wheel(0, -300)
  await expect.poll(apart).toBeGreaterThan(whole * 1.8)
  expect((await pin(1)).x).toBeGreaterThan(corner.x - 60)
  expect(Math.abs((await pin(1)).y - corner.y)).toBeLessThan(40)
  const zoomed = await apart()

  await togglePlan(page)
  await inPerspective(page, true)
  await page.getByRole('button', { name: '1st' }).click()
  await togglePlan(page)
  await inPerspective(page, false)
  expect(Math.abs(await apart() - zoomed)).toBeLessThan(3)
})

test('from above the house, a tap down leaves the floor you picked', async ({ page }) => {
  const project = await openProject(page, 'Hovering', { 'scene.ts': house })
  await project.rendered()
  await lookFromAbove(page)
  await page.locator('body').press('ArrowDown', { delay: 60 })
  await page.waitForTimeout(300)
  await expect(page.getByRole('button', { name: 'Ground', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

const zoomOf = async (page: Page) => Number(await page.getByRole('slider', { name: 'Zoom' }).inputValue())

async function drag(page: Page, x: number, y: number) {
  await page.mouse.move(300, 400)
  await page.mouse.down()
  await page.mouse.move(300 + x, 400 + y, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(900)
}

test('dragging the floor plan up by more than 10° tilts it into 3D from as far away, and dragging back over the top lays it flat, a bit further out', async ({ page }) => {
  await lockPointerInPage(page)
  const project = await openProject(page, 'Tilting', { 'scene.ts': house })
  await project.rendered()
  await dismissMovingHint(page)
  await drag(page, 120, 0)
  await inPerspective(page, false)
  const flat = await zoomOf(page)

  await drag(page, 0, -30)
  await inPerspective(page, false)

  await drag(page, 0, -60)
  await inPerspective(page, true)
  expect(await zoomOf(page)).toBeCloseTo(flat, 1)

  await drag(page, 0, 60)
  await inPerspective(page, true)
  await drag(page, 0, 200)
  await inPerspective(page, false)
  expect(await zoomOf(page)).toBeGreaterThan(flat)
  expect(await zoomOf(page)).toBeLessThan(flat + 0.15)
})

test('looking straight down at your feet lays the floor plan out around you, but never in View', async ({ page }) => {
  await lockPointerInPage(page)
  const project = await openProject(page, 'Feet', { 'scene.ts': house })
  await project.rendered()
  await standInside(page)
  await drag(page, 0, 390)
  await inPerspective(page, false)

  await page.keyboard.press('v')
  await page.waitForTimeout(900)
  await page.mouse.move(300, 100)
  await page.keyboard.press('p')
  await expect(page.getByTestId('walking')).toBeVisible()
  await page.waitForTimeout(900)
  for (const y of [240, 380, 520, 660, 790]) await page.mouse.move(300, y)
  await page.waitForTimeout(900)
  await expect(page.getByTestId('walking')).toBeVisible()
  await inPerspective(page, true)
})

test('one scroll in 3D steps inside, and one steps back out to 4.5 m, whatever the distance was before', async ({ page }) => {
  const project = await openProject(page, 'Stepping out', { 'scene.ts': house }, '3D')
  await project.rendered()
  await dismissMovingHint(page)
  const height = page.getByRole('slider', { name: 'Your height' })
  const isInside = async () => {
    await expect(place(page, 'Inside')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('First Person')).toBeVisible()
    await expect(height).toHaveValue('175')
    await page.waitForTimeout(300)
  }
  const isOut = async () => {
    await expect(page.getByText('4.5 m', { exact: true })).toBeVisible()
    await expect(place(page, 'Dollhouse')).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(300)
  }

  await isOut()
  await page.mouse.move(400, 400)
  await page.mouse.wheel(0, -100)
  await isInside()
  await page.mouse.wheel(0, 100)
  await isOut()

  await zoomTo(page, 0.6)
  await expect(page.getByText('4.5 m', { exact: true })).toBeHidden()
  await page.mouse.wheel(0, -100)
  await isInside()
  await page.mouse.wheel(0, 100)
  await isOut()

  await zoomTo(page, 0.3)
  await expect(place(page, 'Dollhouse')).toHaveAttribute('aria-pressed', 'false')
  await page.mouse.wheel(0, 100)
  await isOut()

  await place(page, 'Inside').click()
  await isInside()
  await place(page, 'Dollhouse').click()
  await isOut()

  await page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'View' }).click()
  await expect(page.getByTestId('walking')).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveCount(0)
  await expect(place(page, 'Inside')).toHaveCount(0)
})

test('the wheel on the left is your height in first person and the distance otherwise, and never swaps while you hold it', async ({ page }) => {
  await lockPointerInPage(page)
  const project = await openProject(page, 'One wheel', { 'scene.ts': house }, '3D')
  await project.rendered()
  await dismissMovingHint(page)
  const zoom = page.getByRole('slider', { name: 'Zoom' })
  const height = page.getByRole('slider', { name: 'Your height' })
  const only = async (shown: typeof zoom, hidden: typeof zoom) => {
    await expect(shown).toHaveCount(1)
    await expect(hidden).toHaveCount(0)
  }

  await only(zoom, height)
  const ring = (await page.locator('.wheel-ring').boundingBox())!
  await page.mouse.move(ring.x + 20, 400)
  await page.mouse.down()
  await page.mouse.move(ring.x + 20, 100, { steps: 20 })
  await expect(page.getByText('0 m', { exact: true })).toBeVisible()
  await only(zoom, height)
  await page.mouse.up()
  await only(height, zoom)
  const tall = page.locator('.height .wheel-value')
  await page.locator('body').press('ArrowUp', { delay: 300 })
  await expect(tall).not.toHaveText('175 cm')

  await place(page, 'Dollhouse').click()
  await only(zoom, height)
  await page.waitForTimeout(800)
  await page.locator('body').press('ArrowUp', { delay: 600 })
  await zoomTo(page, 0)
  await expect(tall).toHaveText('175 cm')
  await place(page, 'Dollhouse').click()
  await only(zoom, height)
  await togglePlan(page)
  await only(zoom, height)
})

test('the label on the wheel switches between first person and the dollhouse, with a click or a scroll', async ({ page }) => {
  const project = await openProject(page, 'Switching', { 'scene.ts': house }, '3D')
  await project.rendered()
  await dismissMovingHint(page)
  const distance = page.getByRole('button', { name: 'Camera Distance' })
  const person = page.getByRole('button', { name: 'First Person' })
  const ring = (await page.locator('.wheel-ring').boundingBox())!

  await page.waitForTimeout(2000)
  await page.mouse.move(ring.x + 20, ring.y + ring.height / 2)
  await page.waitForTimeout(400)
  const label = (await distance.boundingBox())!
  await page.mouse.move(label.x + 40, label.y + label.height / 2, { steps: 15 })
  await page.mouse.down()
  await page.mouse.up()
  await expect(person).toBeVisible()
  await page.waitForTimeout(300)
  await page.mouse.down()
  await page.mouse.up()
  await expect(distance).toBeVisible()
  await expect(page.getByText('4.5 m', { exact: true })).toBeVisible()

  await page.waitForTimeout(300)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(800)
  await expect(distance).toBeVisible()
  await page.mouse.wheel(0, -100)
  await expect(person).toBeVisible()
  await page.waitForTimeout(300)
  await page.mouse.wheel(0, 100)
  await expect(distance).toBeVisible()

  await page.waitForTimeout(800)
  await togglePlan(page)
  await expect(page.getByText('Camera Distance')).toHaveCount(1)
  await expect(distance).toHaveCount(0)
})

test('scrolling over a to-do pin moves the model all the same', async ({ page }) => {
  const project = await openProject(page, 'Scrolling on a pin', { 'scene.ts': house })
  await project.rendered()
  await dismissMovingHint(page)
  await project.fill(note('a', 'Corner', { at: [1, 1, -1.5], object: null }))
  const pin = page.getByRole('button', { name: 'To-do 1', exact: true })

  await pin.hover()
  const plan = await zoomOf(page)
  await page.mouse.wheel(0, -300)
  await expect.poll(() => zoomOf(page)).toBeLessThan(plan)

  await togglePlan(page)
  await inPerspective(page, true)
  await place(page, 'Dollhouse').click()
  await expect(page.getByText('4.5 m', { exact: true })).toBeVisible()
  await page.waitForTimeout(300)
  await pin.hover()
  await page.mouse.wheel(0, -100)
  await expect(place(page, 'Inside')).toHaveAttribute('aria-pressed', 'true')
})

test('the wheel wakes when it turns or swaps, and turning your head or walking leaves it asleep', async ({ page }) => {
  await lockPointerInPage(page)
  const project = await openProject(page, 'Waking up', { 'scene.ts': house }, '3D')
  await project.rendered()
  await dismissMovingHint(page)
  const shows = (part: string) => page.locator(part).evaluate(element => Number(getComputedStyle(element).opacity) > 0.5)
  const awake = async () => await shows('.wheel-engraved') && await shows('.wheel-name')
  await expect.poll(awake).toBe(false)

  await page.mouse.move(300, 400)
  await page.mouse.down()
  await page.mouse.move(420, 400, { steps: 12 })
  await page.mouse.up()
  await page.keyboard.press('w', { delay: 200 })
  await page.waitForTimeout(400)
  expect(await awake()).toBe(false)

  await zoomTo(page, 0.5)
  await expect.poll(awake).toBe(true)
  await page.getByRole('slider', { name: 'Zoom' }).blur()
  await expect.poll(awake).toBe(false)

  await page.mouse.wheel(0, -100)
  await expect(page.getByRole('slider', { name: 'Your height' })).toHaveCount(1)
  await expect.poll(awake).toBe(true)
  await expect.poll(awake).toBe(false)
})

test('zoomed all the way in, a drag turns your head and leaves you where you stand', async ({ page }) => {
  const project = await openProject(page, 'Turning', { 'scene.ts': house })
  await project.rendered()
  await dismissMovingHint(page)
  await project.fill({ ...note('a', 'Near', { at: [0, 1.6, -2], object: null }), ...note('b', 'Far', { at: [0, 1.6, -40], object: null }) })
  const pin = async (number: number) => (await page.getByRole('button', { name: `To-do ${number}`, exact: true }).boundingBox())!
  const apart = async () => Math.abs((await pin(1)).x - (await pin(2)).x)
  await standInside(page)
  const before = await pin(1)
  expect(await apart()).toBeLessThan(2)

  await page.mouse.move(300, 700)
  await page.mouse.down()
  await page.mouse.move(400, 700, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  expect((await pin(1)).x).toBeLessThan(before.x - 100)
  expect(await apart()).toBeLessThan(20)
})

test('changing the walls never moves the camera, inside or above, and waits for 3D in the floor plan', async ({ page }) => {
  const project = await openProject(page, 'Wall modes', { 'scene.ts': room })
  await project.rendered()
  await project.fill(note('a', 'Corner', { at: [1, 1, -1.5], object: null }))
  const pin = async () => (await page.getByRole('button', { name: 'To-do 1', exact: true }).boundingBox())!
  const dollhouse = page.getByRole('button', { name: 'Dollhouse' })

  await expect(pickedWalls(page)).toHaveAccessibleName('Dollhouse')
  await expect(dollhouse).toBeDisabled()
  await page.locator('.wall-mode').first().hover()
  await expect(page.getByRole('tooltip', { name: 'Walls down' })).toContainText('Shows in 3D')

  await togglePlan(page)
  for (const from of ['inside', 'above']) {
    if (from === 'above') await page.keyboard.press('f')
    await page.waitForTimeout(1000)
    const before = await pin()

    for (const name of ['Walls down', 'Walls up', 'Full', 'Dollhouse']) {
      await pickWalls(page, name)
      await expect(pickedWalls(page)).toHaveAccessibleName(name)
      await page.waitForTimeout(800)
      expect(await pin()).toEqual(before)
    }
  }
})

test('the floor plan takes you back to where you stood, or to where you moved it, and changing floors only goes up and down', async ({ page }) => {
  const project = await openProject(page, 'Staying put', { 'scene.ts': house })
  await project.rendered()
  await dismissMovingHint(page)
  await project.fill(note('a', 'Ground', { at: [1, 1, -4], object: null }))
  const pin = async () => (await page.getByRole('button', { name: 'To-do 1', exact: true }).boundingBox())!
  const movedFrom = async (before: { x: number, y: number }) => {
    const { x, y } = await pin()
    return Math.hypot(x - before.x, y - before.y)
  }
  const same = async (before: { x: number, y: number }) => expect(await movedFrom(before)).toBeLessThan(3)
  const drag = async (x: number, y: number) => {
    await page.mouse.move(300, 700)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(300 + x, 700 + y, { steps: 20 })
    await page.mouse.up({ button: 'right' })
  }

  await togglePlan(page)
  await drag(40, 30)
  await page.locator('body').press('s', { delay: 400 })
  await page.waitForTimeout(400)
  const before = await pin()

  await togglePlan(page)
  await inPerspective(page, false)
  await togglePlan(page)
  await inPerspective(page, true)
  await same(before)

  await page.getByRole('button', { name: '1st' }).click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Ground', exact: true }).click()
  await page.waitForTimeout(300)
  await same(before)

  await togglePlan(page)
  await drag(-150, 0)
  await inPerspective(page, false)
  await togglePlan(page)
  expect(await movedFrom(before)).toBeGreaterThan(30)
})

test('the season example in the agents’ guide works as written', async ({ page }) => {
  await page.goto('/')
  const guide = await page.evaluate(() => fetch('/llms.txt').then(response => response.text()))
  const [place, example] = [...guide.split('## Place, season and time')[1].matchAll(/```ts\n([\s\S]*?)```/g)].map(([, code]) => code)
  const project = await openProject(page, 'Guide seasons', {
    'scene.ts': `${example}\nconst home = new THREE.Group().add(snow, crown, glow)\n${place}\nexport default home\n`,
  })
  const { ok, errors, logs } = await project.rendered()

  expect({ ok, errors, logs }).toEqual({ ok: true, errors: [], logs: [] })
})

test('picking a light while fast forwarding lands there, and time goes on at its own pace', async ({ page }) => {
  const project = await openProject(page, 'Playing', { 'scene.ts': house })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()

  await page.getByRole('button', { name: 'Fast forward' }).click()
  await page.getByRole('button', { name: 'Evening' }).click()

  await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Evening' })).toHaveAttribute('aria-pressed', 'true')
})

test('time passes on its own, a day an hour and nights faster, until you pause it', async ({ page }) => {
  const project = await openProject(page, 'Clock', { 'scene.ts': house })
  await project.rendered()
  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  const time = page.locator('.time-of-day .slider-value')
  const slider = page.getByRole('slider', { name: 'Time' })

  await slider.fill('11')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(time).toHaveText('11:01', { timeout: 5_000 })

  await slider.fill('1')
  await expect(time).toHaveText('01:03', { timeout: 3_000 })

  await page.getByRole('button', { name: 'Pause' }).click()
  const paused = await time.textContent()
  await page.waitForTimeout(3_000)
  await expect(time).toHaveText(paused!)
})
