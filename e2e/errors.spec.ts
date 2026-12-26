import { expect, test } from '@playwright/test'
import { openProject, scene } from './folder'

const good = scene(`
const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
box.name = 'Good box'
export default box
`)

test('an error while the model runs points at its file and line, and the last good model stays up', async ({ page }) => {
  const project = await openProject(page, 'Broken', { 'scene.ts': good })
  await project.rendered()

  const broken = await project.edit('scene.ts', scene(`
const group = new THREE.Group()
group.position.x = new THREE.Mesh().geometry.index!.count
export default group
`))

  expect(broken.ok).toBe(false)
  expect(broken.errors).toEqual([expect.objectContaining({ message: expect.stringContaining('null'), file: 'scene.ts', line: 4 })])

  const fixed = await project.edit('scene.ts', good)
  expect(fixed.ok).toBe(true)
})

test('a syntax error is found in the file that has it', async ({ page }) => {
  const project = await openProject(page, 'Typo', {
    'scene.ts': `import { legs } from './legs.ts'\n${good}`,
    'legs.ts': 'export const legs = 4\n',
  })
  await project.rendered()

  const broken = await project.edit('legs.ts', 'export const legs = 4\nconst = oops\n')
  expect(broken.ok).toBe(false)
  expect(broken.errors[0]).toMatchObject({ file: 'legs.ts', line: 2 })
})

test('a missing import names the file it could not find', async ({ page }) => {
  const project = await openProject(page, 'Missing', { 'scene.ts': good })
  await project.rendered()

  const broken = await project.edit('scene.ts', `import { chair } from './chair.ts'\n${good}`)
  expect(broken.errors[0]).toMatchObject({ file: 'scene.ts', line: 1, message: expect.stringContaining('Can’t find chair.ts.') })
})

test('a scene without a model in its default export explains what it needs', async ({ page }) => {
  const project = await openProject(page, 'Empty export', { 'scene.ts': good })
  await project.rendered()

  const broken = await project.edit('scene.ts', 'export default 42\n')
  expect(broken.errors[0].message).toContain('must export default a THREE.Object3D')
})

test('the person sees the error of a project that never showed a model', async ({ page }) => {
  const project = await openProject(page, 'Broken from the start', { 'scene.ts': good.replace('box.name', 'oops()\nbox.name') })
  await project.rendered()
  await expect(page.getByTestId('error')).toContainText('scene.ts:4')

  await project.edit('scene.ts', good)
  await expect(page.getByTestId('error')).toBeHidden()
})

test('a mistake nobody fixes shows up for the person after a while', async ({ page }) => {
  await page.clock.install()
  const project = await openProject(page, 'Abandoned', { 'scene.ts': good })
  await project.rendered()
  await project.edit('scene.ts', good.replace('box.name', 'oops()\nbox.name'))
  await expect(page.getByTestId('error')).toBeHidden()

  await page.clock.fastForward('02:00')
  await project.edit('scene.ts', good.replace('box.name', 'ouch()\nbox.name'))
  await page.clock.fastForward('02:00')
  await expect(page.getByTestId('error')).toContainText('Showing the last version that worked')
})
