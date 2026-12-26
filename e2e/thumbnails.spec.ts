import { mkdir, rm, writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { openLibrary, openProject, scene } from './folder'

const FILES = '.studio/thumbnails'

const pieces = (width: number) => ({
  'scene.ts': scene(`
const box = (name: string, x: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(${width}, 0.7, 0.8).translate(0, 0.35, 0), new THREE.MeshStandardMaterial({ color: '#885533' }))
  mesh.name = name
  mesh.position.x = x
  return mesh
}
export default new THREE.Group().add(box('Table', -1), box('Bench', 1))
`),
  'layout.json': JSON.stringify({ objects: { Table: { at: [-1, 0, 0], turn: 0 }, Bench: { at: [1, 0, 0], turn: 0 } }, groups: {} }),
})

const shown = (page: Page) => page.getByTestId('library').locator('.portrait img')
const widths = (page: Page) => shown(page).evaluateAll(images => images.map(image => (image as HTMLImageElement).naturalWidth))

test('a thumbnail is a file that shows at once, and is taken again only when the code has changed', async ({ page }) => {
  const project = await openProject(page, 'Thumbnails', pieces(1))
  await project.rendered()
  await openLibrary(page)
  await expect.poll(() => widths(page)).toEqual([480, 480])
  await expect.poll(() => project.list(FILES)).toEqual(['Bench.webp', 'Table.webp'])

  await project.write(`${FILES}/Bench.webp`, '<svg xmlns="http://www.w3.org/2000/svg" width="7" height="7"/>')
  await project.write(`${FILES}/Table.webp`, '<svg xmlns="http://www.w3.org/2000/svg" width="7" height="7"/>')
  const before = (await project.status())!.renderedAt
  await page.reload()
  await openLibrary(page)
  await expect(shown(page)).toHaveCount(2)
  await expect.poll(async () => (await project.status())!.renderedAt > before).toBe(true)

  await project.edit('layout.json', JSON.stringify({ objects: { Table: { at: [-2, 0, 0], turn: 0 }, Bench: { at: [2, 0, 0], turn: 90 } }, groups: {} }))
  await page.waitForTimeout(1500)
  expect(await project.read(`${FILES}/Bench.webp`)).toContain('<svg')

  await project.edit('scene.ts', pieces(1.4)['scene.ts'])
  await expect.poll(() => widths(page)).toEqual([480, 480])
  await expect.poll(() => project.read(`${FILES}/Bench.webp`)).not.toContain('<svg')
})

test('a thumbnail that fails is taken again the next time you open the library', async ({ page }) => {
  await page.addInitScript(() => {
    const original = OffscreenCanvas.prototype.convertToBlob
    let failed = false
    OffscreenCanvas.prototype.convertToBlob = async function (options) {
      if (this.width !== 480 || this.height !== 480 || failed) return original.call(this, options)
      failed = true
      throw new Error('One bad moment')
    }
  })
  const project = await openProject(page, 'Trying again', pieces(1))
  await project.rendered()
  await openLibrary(page)
  await expect(shown(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Camera', exact: true }).click()
  await openLibrary(page)
  await expect(shown(page)).toHaveCount(2)
})

test('the demo’s own thumbnails, taken again', async ({ page }) => {
  test.skip(!process.env.THUMBNAILS, 'Runs with bun run thumbnails')
  test.setTimeout(180_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo room' }).first().click()
  await openLibrary(page)
  const tiles = page.getByTestId('library').locator('.library-item')
  await expect(tiles).not.toHaveCount(0, { timeout: 60_000 })
  const count = await tiles.count()
  for (let index = 0; index < count; index++) {
    await tiles.nth(index).scrollIntoViewIfNeeded()
    await expect(tiles.nth(index).locator('img')).toBeVisible()
  }
  const pictures = () => page.evaluate(async path => {
    let directory = await (await navigator.storage.getDirectory()).getDirectoryHandle('Demo room')
    const code = await (await directory.getFileHandle('scene.ts')).getFile()
    for (const part of path.split('/')) directory = await directory.getDirectoryHandle(part)
    const found: [string, number[]][] = []
    for await (const [name, handle] of directory.entries()) {
      if (!name.endsWith('.webp')) continue
      const file = await (handle as FileSystemFileHandle).getFile().catch(() => null)
      if (file?.size && file.lastModified > code.lastModified) found.push([name, [...new Uint8Array(await file.arrayBuffer())]])
    }
    return found
  }, FILES)
  await expect.poll(async () => (await pictures()).length).toBe(count)
  const taken = await pictures()

  const kept = `src/demo/${FILES}`
  await rm(kept, { recursive: true, force: true })
  await mkdir(kept, { recursive: true })
  for (const [name, bytes] of taken) await writeFile(`${kept}/${name}`, Buffer.from(bytes))
})
