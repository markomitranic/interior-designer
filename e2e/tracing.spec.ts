import { expect, test } from '@playwright/test'
import { middleOfPicture, openProject, scene } from './folder'

test('a wall painted triangle by triangle can be path traced, and keeps its colours', async ({ page }) => {
  test.setTimeout(120_000)
  const project = await openProject(page, 'Two-tone wall', {
    'scene.ts': scene(`
const geometry = new THREE.BoxGeometry(2, 2, 0.2, 10, 10).toNonIndexed()
geometry.clearGroups()
const { normal, position } = geometry.attributes
for (let corner = 0; corner < position.count; corner += 3) geometry.addGroup(corner, 3, normal.getZ(corner) > 0.5 ? 0 : 1)

const wall = new THREE.Mesh(geometry, [new THREE.MeshStandardMaterial({ color: '#c01010' }), new THREE.MeshStandardMaterial({ color: '#1010c0' })])
wall.name = 'Wall'
wall.position.y = 1
export default wall
`),
  })
  await project.rendered()

  await project.write('.studio/look.json', JSON.stringify([
    { from: [0, 1, 4], at: [0, 1, 0], traced: true },
    { from: [0, 1, -4], at: [0, 1, 0], traced: true },
  ]))
  await expect.poll(() => project.read('.studio/look.json'), { timeout: 100_000 }).toBeNull()

  const { pictures } = JSON.parse((await project.read('.studio/looked.json'))!)
  expect(pictures).toMatchObject([{ picture: 'look-1.png' }, { picture: 'look-2.png' }])

  const front = await middleOfPicture(page, project, 'look-1.png')
  const back = await middleOfPicture(page, project, 'look-2.png')
  expect(front.red).toBeGreaterThan(front.blue * 2)
  expect(back.blue).toBeGreaterThan(back.red * 2)
})
