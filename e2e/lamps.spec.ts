import { expect, test } from '@playwright/test'
import { middleOfPicture, openProject, scene, type Project } from './folder'

const street = scene(`
const floor = new THREE.Mesh(new THREE.BoxGeometry(400, 0.1, 6), new THREE.MeshStandardMaterial({ color: '#808080', roughness: 0.6 }))
floor.name = 'Floor'

const point = (x: number) => {
  const lamp = new THREE.PointLight('#ffd0a0', 4, 4, 2)
  lamp.position.set(x, 1.2, 0.3)
  return lamp
}
const spot = (x: number) => {
  const lamp = new THREE.SpotLight('#a0d0ff', 12, 5, 0.6, 0.5, 2)
  lamp.position.set(x, 1.5, 0.8)
  lamp.target.position.set(x, 0, 0)
  return new THREE.Group().add(lamp, lamp.target)
}
const shadowed = (group: THREE.Object3D) => {
  group.traverse(node => { if (node instanceof THREE.Light) node.castShadow = true })
  return group
}

export default new THREE.Group().add(
  floor,
  ...Array.from({ length: 30 }, (_, index) => point(index * 5)),
  spot(-10),
  shadowed(point(-20)),
  shadowed(spot(-30)),
)
`)

async function floorsAt(page: Parameters<typeof middleOfPicture>[0], project: Project, places: number[]) {
  await project.write('.studio/look.json', JSON.stringify(places.map(x => ({ from: [x, 1.5, 1.5], at: [x, 0.05, 0], light: 'evening' }))))
  await expect.poll(() => project.read('.studio/look.json'), { timeout: 20_000 }).toBeNull()
  const colours = []
  for (const [index] of places.entries()) colours.push(await middleOfPicture(page, project, `look-${index + 1}.png`))
  return colours
}

test('every lamp in a long row is lit, and lights the floor just as three.js would', async ({ page }) => {
  const project = await openProject(page, 'Street', { 'scene.ts': street })
  await project.rendered()
  const [first, last, spot, dark, byThreePoint, byThreeSpot] = await floorsAt(page, project, [0, 145, -10, -60, -20, -30])

  expect(first.red).toBeGreaterThan(dark.red + 30)
  expect(Math.abs(first.red - last.red)).toBeLessThan(4)
  for (const colour of ['red', 'green', 'blue'] as const) {
    expect(Math.abs(first[colour] - byThreePoint[colour])).toBeLessThan(4)
    expect(Math.abs(spot[colour] - byThreeSpot[colour])).toBeLessThan(4)
  }
})
