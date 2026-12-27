import { expect, test } from '@playwright/test'
import { clickCentre, note, openProject, scene } from './folder'

const bedroom = scene(`
import { decide } from 'interior-designer'

const wardrobe = (name: string, colour: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial({ color: colour }))
  mesh.name = name
  mesh.position.y = 1.05
  mesh.userData.type = 'fixture'
  return mesh
}

const room = new THREE.Group()
room.add(
  decide('Bedroom storage', {
    Oak: () => wardrobe('Oak wardrobe', '#b48a5a'),
    White: () => wardrobe('White wardrobe', '#f2efe9'),
  }, { todo: 'a' }),
  decide('Mirror', {
    'Full height': () => new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.02), new THREE.MeshStandardMaterial()),
    'No mirror': () => new THREE.Group(),
  }, { todo: 'a' }),
)
export default room
`)

const decided = scene(`
const wardrobe = (name: string, colour: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 0.6), new THREE.MeshStandardMaterial({ color: colour }))
  mesh.name = name
  mesh.position.y = 1.05
  mesh.userData.type = 'fixture'
  return mesh
}

const room = new THREE.Group()
room.add(
  wardrobe('White wardrobe', '#f2efe9'),
)
export default room
`)

const loose = bedroom.replaceAll(", { todo: 'a' }", '')

const answered = { ...note('a', 'Where do we put our clothes?'), 'notes/a/2-ai.md': 'Two wardrobes fit, with or without a mirror.' }

test('a decision sits in the to-do it answers, shows one option at a time and tells the agent what the person picked', async ({ page }) => {
  const project = await openProject(page, 'Deciding', { 'scene.ts': loose })
  await project.rendered()
  await project.fill(answered)
  const status = await project.edit('scene.ts', bedroom)
  expect(status.decisions).toEqual([
    { name: 'Bedroom storage', options: ['Oak', 'White'], todo: 'a' },
    { name: 'Mirror', options: ['Full height', 'No mirror'], todo: 'a' },
  ])
  expect(status.logs).toEqual([])

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('Oak wardrobe')

  await expect(page.getByRole('list', { name: 'Answered' }).locator('> li')).toHaveText([/Where do we put our clothes.*Two wardrobes fit.*Choose.*Oak \/ White, Full height \/ No mirror/])
  await expect(page.getByRole('group', { name: 'Mirror' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'White' }).click()
  await expect.poll(() => project.read('.studio/decisions.json').then(text => JSON.parse(text || '{}')))
    .toEqual({ 'Bedroom storage': 'White', 'Mirror': 'Full height' })

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('White wardrobe')
})

test('settling a to-do keeps the picked options in the code and finishes it, and Undo brings both back', async ({ page }) => {
  const project = await openProject(page, 'Settling', { 'scene.ts': loose, 'notes/b/1.1-copy.ts': bedroom })
  await project.rendered()
  await project.fill(answered)
  await project.edit('scene.ts', bedroom)

  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'White' }).click()
  await page.getByRole('button', { name: 'No mirror' }).click()
  const settle = page.getByRole('button', { name: 'Keep your picks' })
  await settle.click()
  await expect(page.getByText('Kept your picks')).toBeVisible()
  expect(await project.read('scene.ts')).toBe(decided)
  expect(await project.read('notes/a/done')).toBe('White, No mirror')
  await page.getByText('1 done').click()
  await expect(page.getByRole('list', { name: 'Done' })).toHaveText(/Where do we put our clothes.*White, No mirror/)
  await expect(page.getByPlaceholder('What should your AI do?')).toBeVisible()

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('1 done')).toHaveCount(0)
  expect(await project.read('scene.ts')).toBe(bedroom)
  expect(await project.list('notes/a')).not.toContain('done')

  await page.getByRole('button', { name: 'Choose' }).click()
  await settle.click()
  await expect.poll(() => project.read('scene.ts')).toBe(decided)
  expect(await project.read('notes/b/1.1-copy.ts')).toBe(bedroom)
})

test('a kept decision leaves the list as soon as it is saved, also while a slow model is still building', async ({ page }) => {
  const slow = `${loose}\nawait new Promise(resolve => setTimeout(resolve, 3000))\n`
  const project = await openProject(page, 'Slow', { 'scene.ts': slow })
  await project.rendered()
  const row = (name: string) => page.getByRole('listitem').filter({ hasText: name })

  await row('Bedroom storage').getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'Keep Oak' }).click()
  await expect(row('Bedroom storage')).toHaveCount(0, { timeout: 1500 })
  await expect(page.getByPlaceholder('What should your AI do?')).toBeVisible({ timeout: 500 })
  await page.waitForTimeout(1500)

  await row('Mirror').getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'Keep Full height' }).click()
  await expect(row('Mirror')).toHaveCount(0, { timeout: 1500 })
  await expect.poll(async () => (await project.list('.studio/replaced')).length).toBe(1)
  await expect(row('Mirror')).toHaveCount(0, { timeout: 1 })

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(row('Mirror')).toHaveCount(1, { timeout: 1500 })
  await row('Mirror').getByRole('button', { name: 'Choose' }).click()
  await expect(page.getByRole('button', { name: 'Keep Full height' })).toBeVisible({ timeout: 500 })
})

test('while a kept decision is being saved, its button says so and can’t be pressed again', async ({ page }) => {
  const project = await openProject(page, 'Saving', { 'scene.ts': loose })
  await project.rendered()
  await page.getByRole('listitem').filter({ hasText: 'Mirror' }).getByRole('button', { name: 'Choose' }).click()
  await page.evaluate(() => {
    const create = FileSystemFileHandle.prototype.createWritable
    FileSystemFileHandle.prototype.createWritable = async function (...options) {
      await new Promise(resolve => setTimeout(resolve, 1500))
      return create.apply(this, options)
    }
  })

  await page.getByRole('button', { name: 'Keep Full height' }).click()
  await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  await expect(page.getByText('Kept Full height')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saving…' })).toHaveCount(0)
})

test('writing instead of choosing takes the options out of the box until the AI answers again', async ({ page }) => {
  const project = await openProject(page, 'Neither', { 'scene.ts': loose })
  await project.rendered()
  await project.fill(answered)
  await project.edit('scene.ts', bedroom)

  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByPlaceholder('Or write something else…').fill('Something in birch?')
  await expect(page.getByRole('button', { name: 'Keep your picks' })).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect.poll(() => project.read('notes/a/3-you.md')).toBe('Something in birch?\n')

  await page.getByRole('list', { name: 'Working' }).getByRole('button', { name: /Something in birch/ }).click()
  await expect(page.getByPlaceholder('Add something…')).toBeVisible()
  await expect(page.getByRole('button', { name: 'White' })).toHaveCount(0)

  await project.write('notes/a/4-ai.md', 'Birch comes in the same size.')
  await expect(page.getByRole('button', { name: 'White' })).toBeVisible()
})

test('the project opens with the options the person picked last time', async ({ page }) => {
  const project = await openProject(page, 'Decided', {
    'scene.ts': bedroom,
    '.studio/decisions.json': JSON.stringify({ 'Bedroom storage': 'White' }),
  })
  await project.rendered()

  await clickCentre(page)
  await expect(page.getByTestId('details')).toContainText('White wardrobe')
})

test('a decision without a to-do can still be settled, and the agent hears that it belongs nowhere', async ({ page }) => {
  const project = await openProject(page, 'Loose', { 'scene.ts': loose })
  const { logs } = await project.rendered()
  expect(logs.map(({ text }) => text)).toEqual([expect.stringContaining('“Bedroom storage” belongs to no open to-do'), expect.stringContaining('“Mirror” belongs to no open to-do')])

  const row = (name: string) => page.getByRole('listitem').filter({ hasText: name })
  await row('Bedroom storage').getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'White' }).click()
  await page.getByRole('button', { name: 'Keep White' }).click()
  await expect(page.getByTestId('sidebar')).not.toContainText('Bedroom storage')
  await row('Mirror').getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'No mirror' }).click()
  await page.getByRole('button', { name: 'Keep No mirror' }).click()
  await expect(page.getByTestId('sidebar')).not.toContainText('Mirror')

  expect(await project.read('scene.ts')).toBe(decided)
})

test('keeping a pick leaves the types that came with decide', async ({ page }) => {
  const project = await openProject(page, 'Typed decision', {
    'scene.ts': scene(`
import { decide, type Point } from 'interior-designer'

const at: Point = [0, 1]
const box = (width: number) => new THREE.Mesh(new THREE.BoxGeometry(width, 1, at[1]))
export default decide('Width', { Narrow: () => box(1), Wide: () => box(2) })
`),
  })
  await project.rendered()

  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'Keep Narrow' }).click()
  await expect.poll(() => project.read('scene.ts')).toContain(`import { type Point } from 'interior-designer'`)
  await expect.poll(async () => (await project.status())?.decisions).toEqual([])
  expect((await project.status())?.errors).toEqual([])
})

for (const [where, call] of Object.entries({ 'before another piece': 'decide(…) as THREE.Group, bed', 'after another piece': 'bed, decide(…) as THREE.Group', 'alone': 'decide(…) as THREE.Group' })) {
  test(`keeping nothing takes the whole decision out, ${where}`, async ({ page }) => {
    const project = await openProject(page, 'Nothing', {
      'scene.ts': scene(`
import { decide } from 'interior-designer'

const bed = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 2))
bed.name = 'Bed'
export default new THREE.Group().add(bed.clone()).add(${call.replace('…', "'Rug', { None: () => new THREE.Group(), Red: () => new THREE.Mesh() }")})
`),
    })
    await project.rendered()
    await page.getByRole('button', { name: 'Choose' }).click()
    await page.getByRole('button', { name: 'Keep None' }).click()
    await expect.poll(() => project.read('scene.ts')).toContain(`.add(${where === 'alone' ? '' : 'bed'})\n`)
    await expect.poll(async () => (await project.status())?.decisions).toEqual([])
  })
}

test('writing about a decision without a to-do starts one that names it', async ({ page }) => {
  const project = await openProject(page, 'Adopted', { 'scene.ts': loose })
  await project.rendered()

  await page.getByRole('listitem').filter({ hasText: 'Mirror' }).getByRole('button', { name: 'Choose' }).click()
  await page.getByPlaceholder('Or write something else…').fill('A round one?')
  await page.keyboard.press('Enter')

  await expect.poll(() => project.list('notes')).toHaveLength(1)
  const [id] = await project.list('notes')
  await expect.poll(() => project.read(`notes/${id}/1-you.md`)).toBe('About the decision “Mirror”: A round one?\n')
})

test('the agent hears which files the model no longer loads', async ({ page }) => {
  const project = await openProject(page, 'Leftovers', {
    'scene.ts': scene(`
import { decide } from 'interior-designer'
import { oak } from './oak.ts'

export default decide('Wood', { Oak: () => oak(), None: () => new THREE.Group() })
`),
    'oak.ts': `import * as THREE from 'three'\nexport const oak = () => new THREE.Group()`,
    'pine.ts': 'export const pine = 1',
  })
  expect((await project.rendered()).unused).toEqual(['pine.ts'])
})

test('a decision the app can’t find in the code is reported, and the code stays as it was', async ({ page }) => {
  const hidden = loose.replace("decide('Mirror'", "decide(['Mir', 'ror'].join('')")
  const project = await openProject(page, 'Hidden decision', { 'scene.ts': hidden })
  await project.rendered()

  await page.getByRole('listitem').filter({ hasText: 'Mirror' }).getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'Keep Full height' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Couldn’t find “Mirror” in the code' })).toBeVisible()
  expect(await project.read('scene.ts')).toBe(hidden)
})
