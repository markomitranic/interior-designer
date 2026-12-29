import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { dismissMovingHint, inPerspective, lockPointerInPage, lookFromAbove, middleOfPicture, note, openProject, openThread, pickWalls, pickedWalls, scene, togglePlan, type Project } from './folder'

test.beforeEach(({ page }) => lockPointerInPage(page))

const room = scene(`
const wall = (name: string, [width, depth]: [number, number], [x, z]: [number, number], color: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 3, depth), new THREE.MeshBasicMaterial({ color }))
  mesh.name = name
  mesh.position.set(x, 1.5, z)
  mesh.userData.type = 'wall'
  return mesh
}

const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, 10).translate(0, -0.05, 0), new THREE.MeshBasicMaterial({ color: '#808080' }))
floor.name = 'Floor'

const rug = new THREE.Mesh(new THREE.BoxGeometry(6, 0.01, 6), new THREE.MeshBasicMaterial({ color: '#808080' }))
rug.name = 'Rug'
rug.userData.type = 'fixture'

export default new THREE.Group().add(
  rug,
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
roof.userData.type = 'roof'

export default`)

const TO_THE_EAST = 1012
const UP = 650

const mode = (page: Page, name: 'Edit' | 'View') => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name })

async function enter(page: Page) {
  await page.mouse.move(120, 700)
  await page.keyboard.press('p')
  await expect(page.getByTestId('walking')).toBeVisible()
  await page.waitForTimeout(800)
}

async function leave(page: Page) {
  await page.mouse.down()
  await page.mouse.up()
  await expect(page.getByTestId('walking')).toBeHidden()
  await page.waitForTimeout(500)
}

async function openInView(page: Page, name: string, model = room) {
  const project = await openProject(page, name, { 'scene.ts': model })
  await project.rendered()
  await enter(page)
  return project
}

const sees = (page: Page, project: Project, colour: 'red' | 'green' | 'blue') => expect(async () => {
  const { [colour]: seen, ...others } = await middleOfPicture(page, project, 'view.png')
  expect(seen).toBeGreaterThan(Math.max(...Object.values<number>(others)) + 60)
}).toPass({ timeout: 8_000 })

async function shows(page: Page, colour: 'red' | 'green' | 'blue') {
  const shot = await page.screenshot({ clip: { x: 600, y: 370, width: 1, height: 1 } })
  const [red, green, blue] = await page.evaluate(async base64 => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob())
    const paper = new OffscreenCanvas(1, 1).getContext('2d')!
    paper.drawImage(picture, 0, 0)
    return [...paper.getImageData(0, 0, 1, 1).data]
  }, shot.toString('base64'))
  const { [colour]: seen, ...others } = { red, green, blue }
  return seen > Math.max(...Object.values<number>(others)) + 60
}

const cornerNote = note('a', 'Look here', { at: [2, 0, 1], object: 'Floor' })

const pinned = {
  'scene.ts': room,
}

test('View from 2D goes straight into first person in the whole house, and a click goes straight back to Edit and its dollhouse', async ({ page }) => {
  const project = await openProject(page, 'Stepping in', { 'scene.ts': room })
  await project.rendered()

  await mode(page, 'View').click()
  await expect(page.getByTestId('walking')).toContainText('Click to exit')
  await expect(mode(page, 'View')).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(800)
  expect(await shows(page, 'red')).toBe(true)

  await page.mouse.down()
  await expect(mode(page, 'Edit')).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.up()
  await page.waitForTimeout(500)
  await expect(page.getByTestId('walking')).toBeHidden()
  await expect(page.getByTestId('details')).toHaveCount(0)
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull()

  await expect(pickedWalls(page)).toHaveAccessibleName('Dollhouse')
  await sees(page, project, 'blue')
})

test('a right click goes into View, and either button goes back to Edit', async ({ page }) => {
  const project = await openProject(page, 'Right clicking', { 'scene.ts': room })
  await project.rendered()
  const walking = page.getByTestId('walking')
  await page.mouse.move(500, 400)

  for (const button of ['right', 'left'] as const) {
    await page.mouse.down({ button: 'right' })
    await page.mouse.up({ button: 'right' })
    await expect(walking).toBeVisible()
    await page.waitForTimeout(800)

    await page.mouse.down({ button })
    await page.mouse.up({ button })
    await expect(walking).toBeHidden()
    await page.waitForTimeout(500)
    await expect(mode(page, 'Edit')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('details')).toHaveCount(0)
  }
})

test('a right drag pans, also on the selected piece, and stays in Edit', async ({ page }) => {
  const project = await openProject(page, 'Right dragging', { 'scene.ts': room })
  await project.rendered()
  await page.mouse.click(500, 400)
  await expect(page.getByTestId('details')).toContainText('Rug')
  const before = await page.locator('canvas').screenshot()

  await page.mouse.down({ button: 'right' })
  await page.mouse.move(600, 460, { steps: 8 })
  await page.mouse.up({ button: 'right' })
  await page.waitForTimeout(500)
  await expect(page.getByTestId('walking')).toBeHidden()
  expect((await page.locator('canvas').screenshot()).equals(before)).toBe(false)
  expect(await project.read('layout.json')).toBeNull()
})

test('View shows only the key hints and the height, and the side arrows do nothing', async ({ page }) => {
  const project = await openProject(page, 'Clear view', pinned)
  await project.rendered()
  await project.fill(cornerNote)
  await mode(page, 'View').click()
  await page.waitForTimeout(2000)

  const shown = await page.locator('.overlays > *').evaluateAll(parts => parts.filter(part => getComputedStyle(part).opacity !== '0').map(part => part.classList[0]))
  expect(shown.toSorted()).toEqual(['walk-controls', 'wheel'])

  const before = await page.locator('canvas').screenshot()
  await page.keyboard.press('ArrowLeft', { delay: 500 })
  await page.waitForTimeout(600)
  expect((await page.locator('canvas').screenshot()).equals(before)).toBe(true)
  await page.keyboard.press('a', { delay: 500 })
  await page.waitForTimeout(600)
  expect((await page.locator('canvas').screenshot()).equals(before)).toBe(false)
})

test('a double click on View does not fall straight back out', async ({ page }) => {
  const project = await openProject(page, 'Double clicking', { 'scene.ts': room })
  await project.rendered()

  await mode(page, 'View').dblclick()
  await page.waitForTimeout(800)
  await expect(page.getByTestId('walking')).toBeVisible()
})

test('View from the plan goes back to where you stood, looking the same way', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', error => errors.push(error))
  const project = await openInView(page, 'From above')
  await page.mouse.move(120 + TO_THE_EAST, 700, { steps: 20 })
  await page.keyboard.press('Escape')

  await togglePlan(page)
  await enter(page)
  await leave(page)
  await sees(page, project, 'green')
  expect(errors).toEqual([])
})

test('View during the flight into the floor plan takes you back down, and after a to-do you stand at eye height', async ({ page }) => {
  const project = await openProject(page, 'In between', { 'scene.ts': room })
  await project.rendered()
  await dismissMovingHint(page)
  await project.fill(note('a', 'Down here', { at: [0, 0, 0], object: null }))

  await togglePlan(page)
  await inPerspective(page, true)
  await page.waitForTimeout(800)
  await page.keyboard.press('v')
  await enter(page)
  await leave(page)
  await inPerspective(page, true)

  await openThread(page, 'Down here')
  await page.waitForTimeout(900)
  await enter(page)
  await expect(page.locator('.height .wheel-value')).toHaveText('175 cm')
})

test('View from above comes down to eye height on the floor you are on, and shows the walls whatever they are set to', async ({ page }) => {
  const project = await openProject(page, 'Coming down', { 'scene.ts': roofed })
  await project.rendered()
  await dismissMovingHint(page)
  await lookFromAbove(page)
  await pickWalls(page, 'Walls down')
  expect(await shows(page, 'red')).toBe(false)

  await enter(page)
  await expect(page.locator('.height .wheel-value')).toHaveText('175 cm')
  expect(await shows(page, 'red')).toBe(true)

  await leave(page)
  await expect.poll(() => shows(page, 'red')).toBe(false)
  await expect(pickedWalls(page)).toHaveAccessibleName('Walls down')
})

test('View from far above an upper floor comes down to that floor', async ({ page }) => {
  const project = await openProject(page, 'Upstairs', { 'scene.ts': twoStoreys })
  await project.rendered()
  await lookFromAbove(page)
  await page.getByRole('button', { name: '1st' }).click()
  await enter(page)
  await expect(page.locator('.height .wheel-value')).toHaveText('175 cm')
  await leave(page)
  await on(page, '1st')
})

test('a render from inside a room has its walls, also when Edit has them down', async ({ page }) => {
  test.slow()
  await openInView(page, 'Photographing', roofed)
  await leave(page)
  await pickWalls(page, 'Walls down')
  await enter(page)
  await leave(page)
  await expect.poll(() => shows(page, 'red')).toBe(false)

  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'High Quality' }).click()
  await page.getByRole('button', { name: 'Download' }).click({ timeout: 90_000 })
  const picture = (await readFile(await (await downloading).path())).toString('base64')
  const { red, green, blue } = await page.evaluate(async source => {
    const image = await createImageBitmap(await (await fetch(source)).blob())
    const pen = new OffscreenCanvas(1, 1).getContext('2d')!
    pen.drawImage(image, -image.width / 2, -image.height / 2)
    const [red, green, blue] = pen.getImageData(0, 0, 1, 1).data
    return { red, green, blue }
  }, `data:image/jpeg;base64,${picture}`)
  expect(red).toBeGreaterThan(Math.max(green, blue) + 60)

  await page.keyboard.press('Escape')
  await expect.poll(() => shows(page, 'red')).toBe(false)
})

test('looking up inside shows the ceiling', async ({ page }) => {
  await openInView(page, 'Looking up', roofed)
  await page.mouse.move(120, 700 - UP, { steps: 20 })
  await expect.poll(() => shows(page, 'green')).toBe(true)
})

test('in View the mouse alone looks around, and Esc goes back to Edit without losing the view', async ({ page }) => {
  const project = await openInView(page, 'Looking about')
  await page.mouse.move(120 + TO_THE_EAST, 700, { steps: 20 })
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('walking')).toBeHidden()
  await expect(mode(page, 'Edit')).toHaveAttribute('aria-pressed', 'true')
  await sees(page, project, 'green')
})

test('going into View lets go of what was selected', async ({ page }) => {
  const project = await openProject(page, 'Letting go', { 'scene.ts': room })
  await project.rendered()
  await page.mouse.click(500, 400)
  await expect(page.getByTestId('details')).toContainText('Rug')

  await enter(page)
  await leave(page)
  await expect(page.getByTestId('details')).toHaveCount(0)
})

test('the height slider starts at 175 cm tall, and lowering it puts you under what you were looking over', async ({ page }) => {
  const project = await openProject(page, 'Height', {
    'scene.ts': scene(`
const shelf = new THREE.Mesh(new THREE.BoxGeometry(12, 0.02, 12), new THREE.MeshBasicMaterial({ color: '#00ff00' }))
shelf.name = 'Shelf at 100 cm'
shelf.position.y = 1

const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.02, 12), new THREE.MeshBasicMaterial({ color: '#ff0000' }))
floor.name = 'Floor'
export default new THREE.Group().add(floor, shelf)
`),
  })
  await project.rendered()
  await enter(page)
  await leave(page)
  const height = page.getByRole('slider', { name: 'Your height' })
  await expect(height).toHaveValue('175')

  await expect(async () => {
    const { red, green } = await middleOfPicture(page, project, 'view.png')
    expect(green).toBeGreaterThan(red + 60)
  }).toPass({ timeout: 8_000 })

  const like = (creature: string) => expect(page.getByRole('img', { name: creature, exact: true })).toBeVisible()
  await like('Woman')
  for (const [tall, name] of [['200', 'Man'], ['130', 'Sitting on a chair'], ['100', 'Sitting on a couch'], ['40', 'Corgi'], ['15', 'Robot vacuum']]) {
    await height.fill(tall)
    await like(name)
  }

  await height.fill('50')
  await expect(page.locator('.height .wheel-value')).toHaveText('50 cm')
  await expect(page.locator('.height .wheel-value img')).toHaveCount(0)
  await expect(async () => {
    const { red, green } = await middleOfPicture(page, project, 'view.png')
    expect(red).toBeGreaterThan(green + 60)
  }).toPass({ timeout: 8_000 })
})

test('nobody gets shorter than 15 cm, with the slider or with the keys', async ({ page }) => {
  const project = await openProject(page, 'Low', { 'scene.ts': room })
  await project.rendered()
  await enter(page)
  await leave(page)
  const height = page.getByRole('slider', { name: 'Your height' })

  await height.fill('0')
  await expect(page.locator('.height .wheel-value')).toHaveText('15 cm')

  await height.fill('50')
  await expect(height).toHaveValue('50')
  await page.locator('body').press('ArrowDown', { delay: 1000 })
  await expect(page.locator('.height .wheel-value')).toHaveText('15 cm')
  await page.locator('body').press('ArrowUp', { delay: 500 })
  await expect.poll(async () => Number(await height.inputValue())).toBeGreaterThan(50)
})

test('R in View opens the camera and frees the cursor, and closing it puts you back where you stood', async ({ page }) => {
  const project = await openInView(page, 'Camera in View', roofed)
  const camera = page.getByRole('dialog', { name: 'Take a picture' })
  const locked = () => page.evaluate(() => document.pointerLockElement !== null)
  const seen = () => page.locator('canvas.stage').evaluate((canvas: HTMLCanvasElement) => {
    const paper = new OffscreenCanvas(320, 200).getContext('2d')!
    paper.drawImage(canvas, 0, 0, 320, 200)
    return [...paper.getImageData(0, 0, 320, 200).data]
  })
  const changed = async (before: number[]) => (await seen()).filter((value, index) => Math.abs(value - before[index]) > 20).length
  await page.mouse.move(400, 700, { steps: 10 })
  await page.waitForTimeout(400)
  const before = await seen()

  await page.keyboard.press('r')
  await expect(camera).toBeVisible()
  expect(await locked()).toBe(false)
  await expect(camera.getByRole('img', { name: 'What the picture will show' })).toBeVisible()
  await camera.getByRole('button', { name: 'Evening' }).click()
  await expect(camera.getByRole('button', { name: 'Evening' })).toHaveAttribute('aria-pressed', 'true')
  await camera.getByRole('button', { name: 'Auto' }).click()
  await page.keyboard.press('w', { delay: 300 })
  await page.mouse.move(700, 300, { steps: 10 })

  await camera.getByRole('button', { name: 'Close' }).click()
  await expect(camera).toBeHidden()
  await expect.poll(locked).toBe(true)
  await expect(page.getByTestId('walking')).toBeVisible()
  await page.waitForTimeout(400)
  expect(await changed(before)).toBe(0)
  await page.mouse.move(712, 300)
  await expect.poll(() => changed(before)).toBeGreaterThan(0)

  await page.keyboard.press('n')
  await expect(page.getByTestId('walking')).toBeVisible()
  expect(await project.list('notes')).toEqual([])
})

test('a render from View can be cancelled back to the camera, finished, and closed back into View', async ({ page }) => {
  test.slow()
  await openInView(page, 'Rendering in View', roofed)
  const camera = page.getByRole('dialog', { name: 'Take a picture' })

  await page.keyboard.press('r')
  await camera.getByRole('button', { name: 'High Quality' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(camera).toBeVisible()

  await camera.getByRole('button', { name: 'High Quality' }).click()
  const ready = page.getByRole('dialog', { name: 'Your picture is ready' })
  await expect(ready.getByRole('button', { name: 'Download' })).toBeVisible({ timeout: 90_000 })
  await page.keyboard.press('Escape')
  await expect(ready).toBeHidden()
  await expect(camera).toBeHidden()
  await expect(page.getByTestId('walking')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.pointerLockElement !== null)).toBe(true)
})

const twoStoreys = scene(`
const slab = (name: string, level: number, top: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 12).translate(0, top - 0.15, 0), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.userData.level = level
  return mesh
}

const roof = slab('Roof', 1, 5.3)
roof.userData.type = 'roof'
export default new THREE.Group().add(slab('Garden', 0, 0), slab('First floor', 1, 2.6), roof)
`)

const on = (page: Page, name: string) => expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')

const readHeight = async (page: Page) => parseFloat((await page.locator('.height .wheel-value').textContent())!)

async function holdUntil(page: Page, key: string, reached: (height: number) => boolean) {
  await page.keyboard.down(key)
  await expect.poll(async () => reached(await readHeight(page)), { intervals: [50] }).toBe(true)
  await page.keyboard.up(key)
}

test('in first person, rising and sinking take you from floor to floor', async ({ page }) => {
  await openInView(page, 'Climbing', twoStoreys)
  await leave(page)

  await holdUntil(page, 'ArrowUp', height => height > 250)
  await holdUntil(page, 'ArrowUp', height => height < 150)
  await on(page, '1st')

  await holdUntil(page, 'ArrowDown', height => height > 220)
  await on(page, 'Ground')
  await holdUntil(page, 'ArrowDown', height => height === 15)
  await on(page, 'Ground')
})

test('after climbing in View, the floor plan and back leaves you on that floor at the same height', async ({ page }) => {
  await openInView(page, 'Climbing in View', twoStoreys)
  await holdUntil(page, 'ArrowUp', height => height > 250)
  await holdUntil(page, 'ArrowUp', height => height < 150)
  const before = await readHeight(page)

  await togglePlan(page)
  await on(page, '1st')
  await togglePlan(page)
  await on(page, '1st')
  expect(await readHeight(page)).toBeCloseTo(before, -1)
})

test('in View you can sink from upstairs to the ground floor', async ({ page }) => {
  await openProject(page, 'Sinking in View', { 'scene.ts': twoStoreys }).then(project => project.rendered())
  await page.getByRole('button', { name: '1st' }).click()
  await enter(page)
  await holdUntil(page, 'ArrowDown', height => height > 220)
  await leave(page)
  await on(page, 'Ground')
})

test('View right after stepping out of a room still puts you in first person', async ({ page }) => {
  const project = await openProject(page, 'Stepping out into View', { 'scene.ts': room }, '3D')
  await project.rendered()
  await dismissMovingHint(page)
  await page.mouse.move(120, 700)
  await page.mouse.wheel(0, -100)
  await expect(page.getByRole('slider', { name: 'Your height' })).toHaveCount(1)
  await page.waitForTimeout(300)

  await page.mouse.wheel(0, 100)
  await enter(page)
  await leave(page)
  await expect(page.getByRole('slider', { name: 'Your height' })).toHaveCount(1)
})

test('in a low window the wheel leaves the wall buttons clickable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 })
  const project = await openProject(page, 'Low window', { 'scene.ts': twoStoreys }, '3D')
  await project.rendered()
  await page.getByRole('button', { name: 'Walls down' }).click({ position: { x: 6, y: 17 } })
  await expect(pickedWalls(page)).toHaveAccessibleName('Walls down')
})

test('one drag of the wheel goes up a floor and back, and counts from the floor you are on', async ({ page }) => {
  await openInView(page, 'Turning through the ceiling', twoStoreys)
  await leave(page)
  const ring = (await page.locator('.height .wheel-ring').boundingBox())!
  const [x, middle] = [ring.x + 20, ring.y + ring.height / 2]

  await page.mouse.move(x, middle)
  await page.mouse.down()
  await page.mouse.move(x, middle + 330, { steps: 110 })
  await on(page, '1st')
  expect(await readHeight(page)).toBeLessThan(150)
  await page.mouse.move(x, middle, { steps: 110 })
  await on(page, 'Ground')
  expect(Math.abs(await readHeight(page) - 175)).toBeLessThan(15)
  await page.mouse.move(x, middle - 330, { steps: 110 })
  await page.mouse.up()
  await on(page, 'Ground')
  expect(await readHeight(page)).toBe(15)
})

test('the height scale turns with a drag, holds on at every figure, and a click leaves it alone', async ({ page }) => {
  await openInView(page, 'Turning the scale', room)
  await leave(page)
  const ring = (await page.locator('.height .wheel-ring').boundingBox())!
  const [x, middle] = [ring.x + 20, ring.y + ring.height / 2]
  const turn = async (by: number, seen: number[] = []) => {
    await page.mouse.move(x, middle)
    await page.mouse.down()
    for (let moved = 1; moved <= Math.abs(by); moved++) {
      await page.mouse.move(x, middle + Math.sign(by) * moved)
      seen.push(await readHeight(page))
    }
    await page.mouse.up()
    return seen
  }

  for (const y of [ring.y + 10, middle, ring.y + ring.height - 10]) await page.mouse.click(x, y)
  expect(await readHeight(page)).toBe(175)

  const seen = [...await turn(90), ...await turn(-390)]
  for (const height of [200, 175, 130, 100, 40, 15]) expect(seen.filter(at => at === height).length).toBeGreaterThan(8)
  for (const [index, height] of seen.entries()) if (index) expect(Math.abs(height - seen[index - 1])).toBeLessThanOrEqual(2)
  expect(await readHeight(page)).toBe(15)
  expect(await page.evaluate(() => String(getSelection()))).toBe('')
})
