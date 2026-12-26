import { expect, test } from '@playwright/test'
import { folder, manifest, openProject, scene, lookFromAbove } from './folder'

const boxAt = (x: number) => scene(`
const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshStandardMaterial())
box.name = 'Box 200×100'
box.position.set(${x}, 0.5, 0)
export default box
`)

test('the model reloads when the agent edits scene.ts', async ({ page }) => {
  const project = await openProject(page, 'Live', { 'scene.ts': boxAt(0) })
  expect((await project.rendered()).objects?.[0].centre).toEqual([0, 0.5, 0])

  const moved = await project.edit('scene.ts', boxAt(3))
  expect(moved.objects?.[0].centre).toEqual([3, 0.5, 0])
})

test('two projects can be open side by side in two tabs', async ({ page, context }) => {
  test.slow()
  const first = await openProject(page, 'First', { 'scene.ts': boxAt(0) })
  await first.rendered()

  const tab = await context.newPage()
  await tab.goto('/')
  const second = folder(tab, 'Second')
  await second.fill({ ...manifest, 'scene.ts': boxAt(5) })
  await second.offerToPicker()
  await tab.getByRole('button', { name: 'Add a project' }).click()
  await tab.getByRole('dialog').getByRole('button', { name: 'It’s mine, open it' }).click()
  expect((await second.rendered()).objects?.[0].centre).toEqual([5, 0.5, 0])

  const moved = await first.edit('scene.ts', boxAt(3))
  expect(moved.objects?.[0].centre).toEqual([3, 0.5, 0])
  expect((await second.status())?.objects?.[0].centre).toEqual([5, 0.5, 0])
})

test('editing a module that scene.ts imports reloads the model too', async ({ page }) => {
  const project = await openProject(page, 'Split', {
    'scene.ts': `import { width } from './parts/sizes.ts'\n${scene(`
const shelf = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.3), new THREE.MeshStandardMaterial())
shelf.name = 'Shelf'
export default shelf
`)}`,
    'parts/sizes.ts': 'export const width = 1.2\n',
  })
  expect((await project.rendered()).objects?.[0].size[0]).toBe(1.2)

  const wider = await project.edit('parts/sizes.ts', 'export const width = 1.8\n')
  expect(wider.objects?.[0].size[0]).toBe(1.8)
})

test('a file with a percent sign in its name loads', async ({ page }) => {
  const project = await openProject(page, 'Percent', {
    'scene.ts': `import { width } from './50% wider.ts'\n${scene(`
const shelf = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.3), new THREE.MeshStandardMaterial())
shelf.name = 'Shelf'
export default shelf
`)}`,
    '50% wider.ts': 'export const width = 1.5\n',
  })

  expect((await project.rendered()).objects?.[0].size[0]).toBe(1.5)
})

test('a model that never finishes loading reports an error instead of hanging', async ({ page }) => {
  test.slow()
  const project = await openProject(page, 'Stuck', {
    'scene.ts': scene(`
await new Promise(() => {})
export default new THREE.Group()
`),
  })

  const status = await project.rendered()
  expect(status.ok).toBe(false)
  expect(status.errors[0].message).toContain('didn’t finish')
})

test('a model can use three.js add-ons, textures from its folder and an async default export', async ({ page }) => {
  const project = await openProject(page, 'Textured')
  await project.rendered()

  const png = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(4, 4)
    canvas.getContext('2d')!.fillRect(0, 0, 4, 4)
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    return [...new Uint8Array(await blob.arrayBuffer())]
  })

  await page.evaluate(async bytes => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('Textured')
    const assets = await root.getDirectoryHandle('assets', { create: true })
    const writable = await (await assets.getFileHandle('oak.png', { create: true })).createWritable()
    await writable.write(new Uint8Array(bytes))
    await writable.close()
  }, png)

  const status = await project.edit('scene.ts', scene(`
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export default async function build() {
  const oak = await new THREE.TextureLoader().loadAsync(new URL('./assets/oak.png', import.meta.url).href)
  const table = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.04, 0.9, 2, 0.01), new THREE.MeshStandardMaterial({ map: oak }))
  table.name = 'Table top'
  console.log('texture', oak.image.width)
  return table
}
`))

  expect(status.ok).toBe(true)
  expect(status.objects?.[0].name).toBe('Table top')
  expect(status.logs).toContainEqual({ level: 'log', text: 'texture 4' })
  expect(status.alwaysRemade).toEqual(['scene.ts: every piece, because it waits for something'])
})

test('every render leaves pictures for the agent', async ({ page }) => {
  const project = await openProject(page, 'Pictures', { 'scene.ts': boxAt(0) })
  await project.rendered()

  expect(await project.list('.studio')).toEqual(expect.arrayContaining(['overview.png', 'status.json', 'top.png', 'view.png']))
})

test('a model cannot reach the internet, only its own folder', async ({ page }) => {
  const project = await openProject(page, 'Offline', {
    'scene.ts': scene(`
const reached = await fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'reached', () => 'blocked')
const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
box.name = 'Internet ' + reached
export default box
`),
  })

  expect((await project.rendered()).objects?.[0].name).toBe('Internet blocked')
})

test('a shadow follows its piece when the piece moves', async ({ page }) => {
  const project = await openProject(page, 'Shadow', {
    'scene.ts': scene(`
const floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 8), new THREE.MeshStandardMaterial())
const tower = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 0.5), new THREE.MeshStandardMaterial())
tower.name = 'Tower'
export default new THREE.Group().add(floor, tower)`),
    'layout.json': JSON.stringify({ objects: { Tower: { at: [-2, 2, 0], turn: 0 } }, groups: {} }),
  })
  await project.rendered()
  await lookFromAbove(page)

  const picture = () => page.locator('canvas').evaluate(async (canvas: HTMLCanvasElement) => {
    await new Promise(resolve => setTimeout(resolve, 1000))
    const paper = new OffscreenCanvas(320, 200).getContext('2d')!
    paper.drawImage(canvas, 0, 0, 320, 200)
    return [...paper.getImageData(0, 0, 320, 200).data]
  })

  await picture()
  const { renderedAt } = await project.edit('layout.json', JSON.stringify({ objects: { Tower: { at: [2, 2, 0], turn: 0 } }, groups: {} }))
  const moved = await picture()

  await page.reload()
  await expect.poll(async () => (await project.status())!.renderedAt > renderedAt).toBe(true)
  await lookFromAbove(page)
  const fresh = await picture()
  expect(moved.filter((value, index) => Math.abs(value - fresh[index]) > 20)).toHaveLength(0)
})

test('a material that plays keeps the picture moving', async ({ page }) => {
  const project = await openProject(page, 'Playing', {
    'scene.ts': scene(`
const material = new THREE.MeshBasicMaterial()
material.userData.play = seconds => material.color.setHSL(seconds % 1, 1, 0.5)
const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), material)
box.name = 'Box 200×100'
box.position.y = 0.5
export default box
`),
  })
  await project.rendered()

  const picture = () => page.locator('canvas').first().screenshot()
  const before = await picture()
  await expect.poll(async () => before.equals(await picture())).toBe(false)
})
