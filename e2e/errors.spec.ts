import { expect, test } from '@playwright/test'
import { openProject, scene } from './folder'

const good = scene(`
const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
box.name = 'Good box'
export default box
`)

test('a runtime error points at its file and line, and the last good model stays up', async ({ page }) => {
  const project = await openProject(page, 'Broken', { 'scene.js': good })
  await project.rendered()

  const broken = await project.edit('scene.js', scene(`
const group = new THREE.Group()
group.add(sofa)
export default group
`))

  expect(broken.ok).toBe(false)
  expect(broken.error).toMatchObject({ message: 'sofa is not defined', file: 'scene.js', line: 4 })
  await expect(page.getByTestId('error')).toContainText('scene.js:4')
  await expect(page.getByTestId('error')).toContainText('Showing the last version that worked')

  const fixed = await project.edit('scene.js', good)
  expect(fixed.ok).toBe(true)
  await expect(page.getByTestId('error')).toBeHidden()
})

test('a syntax error is found in the file that has it', async ({ page }) => {
  const project = await openProject(page, 'Typo', {
    'scene.js': `import { legs } from './legs.js'\n${good}`,
    'legs.js': 'export const legs = 4\n',
  })
  await project.rendered()

  const broken = await project.edit('legs.js', 'export const legs = 4\nconst = oops\n')
  expect(broken.ok).toBe(false)
  expect(broken.error).toMatchObject({ file: 'legs.js', line: 2 })
})

test('a missing import names the file it could not find', async ({ page }) => {
  const project = await openProject(page, 'Missing', { 'scene.js': good })
  await project.rendered()

  const broken = await project.edit('scene.js', `import { chair } from './chair.js'\n${good}`)
  expect(broken.error?.message).toBe("Can't find chair.js. Check the path it is imported with.")
})

test('a scene.js without a model in its default export explains what it needs', async ({ page }) => {
  const project = await openProject(page, 'Empty export', { 'scene.js': good })
  await project.rendered()

  const broken = await project.edit('scene.js', 'export default 42\n')
  expect(broken.error?.message).toContain('must export default a THREE.Object3D')
})
