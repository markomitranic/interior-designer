import { expect, test } from '@playwright/test'
import { openProject } from './folder'

const studio = (extra = '') => `import { house } from 'interior-designer'

export default house({
  name: 'Studio',
  height: 2.6,
  thickness: 0.2,
  walls: [{ name: 'Studio', path: [[-2, -1.5], [2, -1.5], [2, 1.5], [-2, 1.5]], closed: true }],
  doors: [{ at: [2, 0] }${extra}],
  windows: [{ at: [0, 1.5], width: 1.4 }],
  floors: [{ name: 'Floor', path: [[-2, -1.5], [2, -1.5], [2, 1.5], [-2, 1.5]] }],
})
`

test('a house is built from walls, doors and windows the agent only describes', async ({ page }) => {
  const project = await openProject(page, 'Studio', { 'scene.js': studio() })
  const status = await project.rendered()
  const named = (name: string) => status.objects?.find(object => object.name === name)

  expect(status.ok).toBe(true)
  expect(named('Studio – wall N')?.size).toEqual([4.2, 2.6, 0.2])
  expect(named('Studio – wall W')?.size).toEqual([3.2, 2.6, 0.2])
  expect(named('Floor')?.size).toEqual([4, 0, 3])

  const door = named('Door 90×210')!
  expect(door.centre[0]).toBeCloseTo(2)
  expect(door.centre[2]).toBeCloseTo(0)

  const window = named('Window 140×120')!
  expect(window.centre[0]).toBeCloseTo(0)
  expect(window.centre[1]).toBeCloseTo(1.5)
  expect(window.centre[2]).toBeCloseTo(1.5)
})

test('a door that misses every wall fails, naming the nearest one', async ({ page }) => {
  const project = await openProject(page, 'Misplaced door', { 'scene.js': studio() })
  await project.rendered()

  const broken = await project.edit('scene.js', studio(", { name: 'Back door', at: [5, 0] }"))
  expect(broken.ok).toBe(false)
  expect(broken.error).toMatchObject({ file: 'scene.js', message: 'Back door at [5, 0] isn’t on a wall. The nearest wall is Studio – wall E, 3.00 m away.' })
})

test('settling the last decision keeps the rest of the interior-designer import', async ({ page }) => {
  const project = await openProject(page, 'Kept import', {
    'scene.js': `import * as THREE from 'three'
import { decide, house } from 'interior-designer'

const home = new THREE.Group()
home.add(
  house({ walls: [{ path: [[0, 0], [3, 0]] }] }),
  decide('Rug', {
    'Jute': () => new THREE.Group(),
    'Wool': () => new THREE.Group(),
  }),
)
export default home
`,
  })
  await project.rendered()

  await page.getByRole('button', { name: 'To-dos' }).click()
  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByRole('button', { name: 'Wool' }).click()
  await page.getByRole('button', { name: 'Keep Wool' }).click()
  await expect(page.getByRole('button', { name: 'Keep Wool' })).toHaveCount(0)

  const source = await project.read('scene.js')
  expect(source).toContain("import { house } from 'interior-designer'")
  expect(source).not.toContain('decide')
})
