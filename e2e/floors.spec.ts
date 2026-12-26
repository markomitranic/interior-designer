import { expect, test, type Page } from '@playwright/test'
import { dismissMovingHint, openLibrary, openProject, pickWalls, pickedWalls, scene, togglePlan } from './folder'

const house = scene(`
const slab = (name: string, level: number, across: number, top: number, thickness: number, color: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(across, thickness, across).translate(0, top - thickness / 2, 0), new THREE.MeshBasicMaterial({ color }))
  mesh.name = name
  mesh.userData.level = level
  return mesh
}

const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4).translate(0, 0.2, 0), new THREE.MeshStandardMaterial())
lamp.name = 'Lamp'
lamp.userData.heldBy = 'ceiling'

export default new THREE.Group().add(slab('Garden', 0, 12, 0, 0.1, '#30a030'), slab('First floor', 1, 4, 2.6, 0.5, '#c04030'), lamp)
`)

const layout = JSON.stringify({ objects: { Lamp: { at: [1, 2.6, -1], turn: 0 } }, groups: {} })

async function pixels(page: Page, x: number, y: number, width: number, height: number) {
  const shot = await page.screenshot({ clip: { x, y, width, height } })
  return page.evaluate(async base64 => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob())
    const paper = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!
    paper.drawImage(picture, 0, 0)
    const { data } = paper.getImageData(0, 0, picture.width, picture.height)
    return Array.from({ length: data.length / 4 }, (_, spot) => [...data.slice(spot * 4, spot * 4 + 3)])
  }, shot.toString('base64'))
}

test('a grid lies on the floor in Edit, and is gone in View', async ({ page }) => {
  const project = await openProject(page, 'Grid', {
    'scene.ts': scene(`
const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.1, 30).translate(0, -0.05, 0), new THREE.MeshBasicMaterial({ color: '#606060' }))
floor.name = 'Floor'
export default new THREE.Group().add(floor)
`),
  })
  await project.rendered()
  await dismissMovingHint(page)
  await togglePlan(page)
  await page.mouse.move(500, 700)
  const contrast = async () => {
    const brightness = (await pixels(page, 560, 300, 160, 80)).map(([, green]) => green)
    return Math.max(...brightness) - Math.min(...brightness)
  }

  await expect.poll(contrast).toBeGreaterThan(20)
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await expect.poll(contrast).toBeLessThan(5)
  await page.keyboard.press('Escape')
  await expect.poll(contrast).toBeGreaterThan(20)
})

test('on an upper floor, everything below it turns greyish', async ({ page }) => {
  const project = await openProject(page, 'Greyed', { 'scene.ts': house, 'layout.json': layout })
  await project.rendered()
  await dismissMovingHint(page)
  await page.mouse.move(400, 700)
  const colourfulness = async (x: number, y: number) => {
    const spots = await pixels(page, x, y, 12, 12)
    return spots.reduce((sum, spot) => sum + Math.max(...spot) - Math.min(...spot), 0) / spots.length
  }
  const upstairs = () => colourfulness(610, 430)
  const garden = () => colourfulness(610, 620)

  await expect.poll(garden).toBeGreaterThan(60)
  const green = await garden()

  await page.getByRole('button', { name: '1st' }).click()
  await expect.poll(garden).toBeLessThan(green / 2)
  await expect.poll(upstairs).toBeGreaterThan(60)

  await page.getByRole('button', { name: 'Ground' }).click()
  await expect.poll(garden).toBeGreaterThan(green * 0.9)
})

test('upstairs, heights count from the floor you stand on and not from the bottom of its slab', async ({ page }) => {
  const project = await openProject(page, 'Heights', { 'scene.ts': house, 'layout.json': layout })
  await project.rendered()
  await openLibrary(page)
  await page.getByRole('button', { name: '1st' }).click()
  await togglePlan(page)
  await page.getByTestId('library').getByRole('button', { name: 'Lamp' }).click()
  await page.waitForTimeout(300)

  const handle = (await page.getByRole('button', { name: 'Raise or lower', exact: true }).boundingBox())!
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y - 60, { steps: 10 })
  const label = await page.getByText(/cm above the floor/).textContent()
  await page.mouse.up()

  const height = async () => (await project.layout()).objects.Lamp.at[1]
  await expect.poll(height).toBeGreaterThan(2.7)
  expect(Math.abs(parseFloat(label!) - (await height() - 2.6) * 100)).toBeLessThan(1)
})

const furnished = scene(`
import type { HeldBy } from 'interior-designer'

const material = new THREE.MeshStandardMaterial()
const slab = (name: string, level: number, across: number, top: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(across, 0.3, across).translate(0, top - 0.15, 0), material)
  mesh.name = name
  mesh.userData.level = level
  return mesh
}

const piece = (name: string, heldBy: HeldBy | undefined, [width, height, depth]: THREE.Vector3Tuple) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0), material)
  mesh.name = name
  if (heldBy) mesh.userData.heldBy = heldBy
  return mesh
}

export default new THREE.Group().add(
  slab('Garden', 0, 12, 0),
  slab('First floor', 1, 4, 2.6),
  piece('Bed', 'floor', [1, 0.5, 1]),
  piece('Bench', 'floor', [1.4, 0.45, 1.4]),
)
`)

const upstairsAndDown = JSON.stringify({ objects: { Bed: { at: [0, 2.6, 0], turn: 0 }, Bench: { at: [4, 0, 0], turn: 0 } }, groups: {} })

const middle = { x: 640, y: 400 }

const tile = (page: Page, name: string) => page.getByTestId('library').getByRole('listitem').getByRole('button', { name })

const floorButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function openFurnished(page: Page, name: string, layout = upstairsAndDown, code = furnished) {
  const project = await openProject(page, name, { 'scene.ts': code, 'layout.json': layout })
  await project.rendered()
  await openLibrary(page)
  const metre = async () => {
    await tile(page, 'Bench').click()
    await expect(page.getByTestId('details')).toContainText('Bench')
    await page.waitForTimeout(300)
    const box = (await page.getByRole('button', { name: 'Move', exact: true }).boundingBox())!
    return (box.x + box.width / 2 - middle.x) / 4
  }
  return { ...project, metre, levelOf: async (name: string) => (await project.status())?.objects?.find(object => object.name === name)?.level }
}

async function drag(page: Page, from: { x: number, y: number }, to: { x: number, y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 12 })
  await page.mouse.up()
}

test('upstairs, a piece dragged or dropped past the edge of the floor stays up on the grid', async ({ page }) => {
  const project = await openFurnished(page, 'Solid grid')
  const metre = await project.metre()
  const placed = async () => (await project.layout()).objects
  await floorButton(page, '1st').click()
  await page.mouse.click(middle.x, middle.y)
  await expect(page.getByTestId('details')).toContainText('Bed')

  await drag(page, middle, { x: middle.x, y: middle.y + metre * 3.5 })
  await expect.poll(async () => (await placed()).Bed.at[2]).toBeGreaterThan(3)
  expect((await placed()).Bed.at[1]).toBeCloseTo(2.6, 3)
  await expect(page.getByTestId('details')).toContainText('Bed')

  const box = (await tile(page, 'Bench').boundingBox())!
  await drag(page, { x: box.x + box.width / 2, y: box.y + 20 }, { x: middle.x, y: middle.y - metre * 3.5 })
  await expect.poll(async () => (await placed())['Bench (2)']?.at[1]).toBeCloseTo(2.6, 3)
  await expect.poll(() => project.levelOf('Bench (2)')).toBe(1)
})

const roofed = furnished.replace("  piece('Bed'", `  Object.assign(new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4).translate(0, 5, 0), material), { userData: { type: 'roof' } }),
  piece('Vase', 'surface', [0.2, 0.3, 0.2]),
  piece('Bed'`)

const withVase = upstairsAndDown.replace('"Bed"', '"Vase":{"at":[5,0,5],"turn":0},"Bed"')

for (const [floor, height] of [['Ground', 0], ['1st', 2.6]] as const) {
  test(`the walls you see never decide where a piece lands: always on ${floor} when that is picked`, async ({ page }) => {
    const project = await openFurnished(page, `Any walls ${floor}`, withVase, roofed)
    await togglePlan(page)
    const placed = async () => (await project.layout()).objects

    for (const piece of ['Bench', 'Vase']) {
      const spots = []
      for (const walls of ['Walls down', 'Dollhouse', 'Walls up', 'Full']) {
        await floorButton(page, floor).click()
        await pickWalls(page, walls)
        const box = (await tile(page, piece).boundingBox())!
        await drag(page, { x: box.x + box.width / 2, y: box.y + 20 }, { x: middle.x - 60, y: middle.y + 40 })
        await expect.poll(async () => (await placed())[`${piece} (2)`]).toBeDefined()
        await expect(floorButton(page, floor)).toHaveAttribute('aria-pressed', 'true')
        spots.push((await placed())[`${piece} (2)`].at)

        await page.keyboard.press('ControlOrMeta+z')
        await expect.poll(async () => (await placed())[`${piece} (2)`]).toBeUndefined()
      }

      expect(spots[0][1]).toBeCloseTo(height, 3)
      expect(spots).toEqual(Array(4).fill(spots[0]))
    }
  })
}

test('with the roof on, what is below your floor still can’t be clicked, and the library still goes to a piece’s floor', async ({ page }) => {
  await openFurnished(page, 'Full', upstairsAndDown, roofed.replace("slab('Garden', 0, 12, 0)", "Object.assign(slab('Garden', 0, 12, 0), { userData: { level: 0, type: 'fixture' } })"))
  await togglePlan(page)
  await pickWalls(page, 'Full')
  const details = page.getByTestId('details')
  const garden = { x: middle.x, y: 700 }

  await page.mouse.click(garden.x, garden.y)
  await expect(details).toContainText('Garden')

  await floorButton(page, '1st').click()
  await expect(details).toBeHidden()
  await page.mouse.click(garden.x, garden.y)
  await page.waitForTimeout(300)
  await expect(details).toBeHidden()

  await tile(page, 'Bench').click()
  await expect(floorButton(page, 'Ground')).toHaveAttribute('aria-pressed', 'true')
  await expect(pickedWalls(page)).toHaveAccessibleName('Full')
})

test('what is greyed can’t be clicked, and picking it in the library goes to its floor', async ({ page }) => {
  const project = await openFurnished(page, 'Not there')
  const metre = await project.metre()
  const bench = { x: middle.x + metre * 4, y: middle.y }
  const details = page.getByTestId('details')
  await expect(details).toContainText('Bench')

  await floorButton(page, '1st').click()
  await expect(details).toBeHidden()
  await page.mouse.click(bench.x, bench.y)
  await page.waitForTimeout(300)
  await expect(details).toBeHidden()

  await tile(page, 'Bench').click()
  await expect(floorButton(page, 'Ground')).toHaveAttribute('aria-pressed', 'true')
  await expect(details).toContainText('Bench')

  await page.keyboard.press('Escape')
  await page.mouse.click(bench.x, bench.y)
  await expect(details).toContainText('Bench')
})

test('a piece belongs to the floor it stands on, whatever its code or layout.json says', async ({ page }) => {
  const project = await openFurnished(page, 'By height', upstairsAndDown.replace('"turn":0}', '"turn":0,"level":0}'))
  expect(await project.levelOf('Bed')).toBe(1)
  expect(await project.levelOf('Bench')).toBe(0)

  await project.edit('layout.json', upstairsAndDown.replace('[4,0,0]', '[1,2.6,1]'))
  expect(await project.levelOf('Bench')).toBe(1)
})

test('a piece that doesn’t say what holds it up gets a guess, and the agent is told to write it down', async ({ page }) => {
  const loose = ['Bench', 'Print', 'Pendant', 'Vase']
  const project = await openProject(page, 'Guessing', {
    'scene.ts': furnished.replace("piece('Bench', 'floor', [1.4, 0.45, 1.4])", `piece('Bench', undefined, [1.4, 0.45, 1.4]),
  piece('Print', undefined, [0.7, 0.5, 0.03]),
  piece('Pendant', undefined, [0.5, 1, 0.5]),
  piece('Vase', undefined, [0.1, 0.3, 0.1])`),
    'layout.json': JSON.stringify({ objects: {
      Bed: { at: [0, 2.6, 0], turn: 0 },
      Bench: { at: [4, 0, 0], turn: 0 },
      Print: { at: [4, 1.4, 1], turn: 0 },
      Pendant: { at: [4, 1.5, 0], turn: 0 },
      Vase: { at: [4, 0.45, 0], turn: 0 },
    }, groups: {} }),
  })

  const { logs } = await project.rendered()
  await openLibrary(page)
  expect(logs).toHaveLength(1)
  expect(logs[0].text).toContain("“Bench”: 'floor', “Print”: 'wall', “Pendant”: 'ceiling', “Vase”: 'surface'")
  expect(logs[0].text).not.toContain('Bed')

  await togglePlan(page)
  const lift = page.getByRole('button', { name: 'Raise or lower', exact: true })
  for (const name of loose) {
    await tile(page, name).click()
    await expect(page.getByTestId('details')).toContainText(name)
    await expect(page.getByRole('button', { name: 'Turn', exact: true })).toBeVisible()
    await expect(lift).toHaveCount(name === 'Print' || name === 'Pendant' ? 1 : 0)
  }
})

test('a lamp can’t be raised into the floor above, so it never leaves the floor you see', async ({ page }) => {
  const project = await openProject(page, 'Under the ceiling', { 'scene.ts': house, 'layout.json': layout.replace('2.6', '1.5') })
  await project.rendered()
  await openLibrary(page)
  await togglePlan(page)
  await tile(page, 'Lamp').click()
  await page.waitForTimeout(300)

  const handle = (await page.getByRole('button', { name: 'Raise or lower', exact: true }).boundingBox())!
  const from = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }
  await drag(page, from, { x: from.x, y: 20 })
  const height = async () => (await project.layout()).objects.Lamp.at[1]
  await expect.poll(height).toBeGreaterThan(2.5)
  expect(await height()).toBeLessThan(2.55)
  await expect(page.getByTestId('details')).toContainText('Lamp')
})

test('a lamp whose cable hangs to the floor stands on the cabinet, and moves off it and back', async ({ page }) => {
  const project = await openProject(page, 'Cable', {
    'scene.ts': scene(`
const material = new THREE.MeshStandardMaterial()
const box = ([width, height, depth]: THREE.Vector3Tuple, [x, y, z]: THREE.Vector3Tuple) => new THREE.Mesh(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), material)
const cabinet = box([1.2, 0.6, 1.2], [0, 0.3, 0])
cabinet.name = 'Cabinet'
cabinet.userData.heldBy = 'floor'
const lamp = new THREE.Group().add(box([0.2, 0.3, 0.2], [0, 0.15, 0]), box([0.01, 0.7, 0.01], [0, -0.29, -0.15]))
lamp.name = 'Lamp'
export default new THREE.Group().add(box([8, 0.1, 8], [0, -0.05, 0]), cabinet, lamp)
`),
    'layout.json': JSON.stringify({ objects: { Cabinet: { at: [0, 0, 0], turn: 0 }, Lamp: { at: [0, 0.6, 0], turn: 0 } }, groups: {} }),
  })
  const { logs } = await project.rendered()
  await openLibrary(page)
  expect(logs[0].text).toContain("“Lamp”: 'surface'")
  const height = async () => (await project.layout()).objects.Lamp.at[1]

  await tile(page, 'Lamp').click()
  await expect(page.getByTestId('details')).toContainText('Lamp')
  await drag(page, middle, { x: middle.x + 200, y: middle.y })
  await expect.poll(height).toBe(0)
  await drag(page, { x: middle.x + 200, y: middle.y }, middle)
  await expect.poll(height).toBe(0.6)
})

test('nothing can be dragged, dropped, copied or turned past the edge of the plot', async ({ page }) => {
  const project = await openFurnished(page, 'Property line', upstairsAndDown, furnished.replace(
    "  piece('Bed'",
    `  Object.assign(new THREE.Mesh(new THREE.BoxGeometry(60, 0.1, 60).translate(0, -0.2, 0), material), { userData: { type: 'backdrop' } }),
  piece('Bed'`,
  ))
  const metre = await project.metre()
  const placed = async () => (await project.layout()).objects
  const at = (x: number, z: number) => ({ x: middle.x + x * metre, y: middle.y + z * metre })
  const details = page.getByTestId('details')

  await drag(page, at(4, 0), { x: at(4, 0).x, y: 5 })
  await expect.poll(async () => (await placed()).Bench.at[2]).toBeCloseTo(-5.3, 2)

  await page.keyboard.press('Escape')
  await page.mouse.click(at(4, -5.3).x, at(4, -5.3).y)
  await details.getByRole('button', { name: 'Duplicate' }).click()
  await expect.poll(async () => (await placed())['Bench (2)']?.at[2]).toBeGreaterThan(-5.31)
  expect(Math.abs((await placed())['Bench (2)'].at[0])).toBeLessThan(5.31)

  await floorButton(page, '1st').click()
  const tileBox = (await tile(page, 'Bed').boundingBox())!
  await drag(page, { x: tileBox.x + tileBox.width / 2, y: tileBox.y + 20 }, { x: middle.x, y: 795 })
  await expect.poll(async () => (await placed())['Bed (2)']?.at[2]).toBeCloseTo(5.5, 2)
  expect((await placed())['Bed (2)'].at[1]).toBeCloseTo(2.6, 3)

  await page.mouse.move(at(0.4, 5.5).x, at(0.4, 5.5).y)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  await page.mouse.move(at(0.3, 5.2).x, at(0.3, 5.2).y, { steps: 8 })
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await expect.poll(async () => (await placed())['Bed (2)'].turn).not.toBe(0)
  expect((await placed())['Bed (2)'].at[2]).toBeLessThan(5.4)
})
