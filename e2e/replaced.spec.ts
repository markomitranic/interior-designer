import { expect, test } from '@playwright/test'
import { openProject, scene } from './folder'

const sofa = (width: number) => scene(`
export function sofa() {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(${width}, 0.8, 0.9), new THREE.MeshStandardMaterial())
  mesh.name = 'Sofa'
  return mesh
}
`)

const room = `import { sofa } from './furniture/sofa.ts'\n\nexport default sofa()\n`

test('a save keeps the old copy of what it replaces, and of nothing else', async ({ page }) => {
  const project = await openProject(page, 'Replaced', { 'scene.ts': room, 'furniture/sofa.ts': sofa(2), 'furniture/lamp.ts': 'export const lamp = 1\n' })
  await project.rendered()
  const saves = () => project.list('.studio/replaced')

  await project.edit('assets/colours.txt', 'oak, linen\n')
  await project.edit('furniture/table.ts', 'export const table = 1\n')
  expect(await saves()).toEqual([])

  expect((await project.edit('furniture/sofa.ts', sofa(3).replace('mesh.name', 'mash.name'))).ok).toBe(false)
  expect(await saves()).toEqual([])

  expect((await project.edit('furniture/sofa.ts', sofa(3))).objects?.[0].size[0]).toBe(3)
  const [first] = await saves()
  expect(await project.list(`.studio/replaced/${first}`)).toEqual(['furniture'])
  expect(await project.list(`.studio/replaced/${first}/furniture`)).toEqual(['sofa.ts'])
  expect(await project.read(`.studio/replaced/${first}/furniture/sofa.ts`)).toBe(sofa(2))

  await project.remove('furniture/lamp.ts')
  await expect.poll(async () => (await saves()).length).toBe(2)
  const [, second] = await saves()
  expect(await project.read(`.studio/replaced/${second}/furniture/lamp.ts`)).toBe('export const lamp = 1\n')
})

test('a project offers to start with your own room until something in it was replaced, also after a reload', async ({ page }) => {
  const project = await openProject(page, 'Reopened', { 'scene.ts': room, 'furniture/sofa.ts': sofa(2), '.studio/listening': '1' })
  await project.rendered()
  const start = page.getByRole('button', { name: 'Start with my own room' })
  await expect(start).toBeVisible()

  await project.edit('furniture/sofa.ts', sofa(3))
  await expect(start).toBeHidden()
  await page.reload()
  await expect(page.getByText('Ask for anything.')).toBeVisible()
  await expect(start).toBeHidden()
})
