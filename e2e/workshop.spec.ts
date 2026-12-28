import { expect, test, type Page } from '@playwright/test'
import { middleOfPicture, openProject, scene, type Project } from './folder'

const room = scene(`
const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#00ff00' }))
box.name = 'Green box'
box.userData.type = 'fixture'
export default box
`)

const stool = scene(`
import { adjustable } from 'interior-designer'

export const stool = () => adjustable({
  paint: { type: 'color', label: 'Paint', default: '#ff0000' },
}, ({ paint }) => {
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: paint }))
  seat.name = 'Stool'
  seat.userData.heldBy = 'floor'
  return seat
})
`)

const workshop = "import { stool } from './stool.ts'\n\nexport default stool()\n"

type Answer = { picture?: string, error?: string }

async function look(project: Project, looks: object[]) {
  await project.write('.studio/look.json', JSON.stringify(looks))
  await expect.poll(() => project.read('.studio/look.json'), { timeout: 30_000 }).toBeNull()
  return JSON.parse((await project.read('.studio/looked.json'))!).pictures as Answer[]
}

const errorOf = async (project: Project, look_: object) => (await look(project, [look_]))[0].error

async function colourOf(page: Page, project: Project, picture: string) {
  const colours = await middleOfPicture(page, project, picture)
  const [[strongest, value], [, next]] = Object.entries<number>(colours).sort(([, a], [, b]) => b - a)
  return value > next + 40 ? strongest : 'neither'
}

test('a new piece is photographed in a workshop, and the house hears nothing of it', async ({ page }) => {
  const project = await openProject(page, 'Workshop', { 'scene.ts': room })
  await project.rendered()
  const overview = await project.read('.studio/overview.png')

  await project.write('furniture/stool.ts', stool)
  const status = await project.edit('furniture/stool.workshop.ts', workshop)
  expect(status.ok).toBe(true)
  expect(status.objects?.map(({ name }) => name)).toEqual(['Green box'])

  const file = 'furniture/stool.workshop.ts'
  expect(await look(project, [
    { workshop: file },
    { workshop: file, from: 'above', props: { paint: '#0000ff' } },
    { workshop: file, object: 'Stool', from: [4, 2, 4], light: 'evening' },
    { object: 'Green box' },
  ])).toEqual([1, 2, 3, 4].map(number => expect.objectContaining({ picture: `look-${number}.png` })))

  expect(await colourOf(page, project, 'look-1.png')).toBe('red')
  expect(await colourOf(page, project, 'look-2.png')).toBe('blue')
  expect(await colourOf(page, project, 'look-4.png')).toBe('green')
  expect((await middleOfPicture(page, project, 'look-3.png')).red).toBeLessThan((await middleOfPicture(page, project, 'look-1.png')).red)

  await project.edit('furniture/stool.ts', stool.replace('#ff0000', '#ffffff'))
  await look(project, [{ workshop: file }])
  expect(await colourOf(page, project, 'look-1.png')).toBe('neither')
  expect(await project.read('.studio/overview.png')).toBe(overview)

  await project.edit('scene.ts', `${room}import { stool } from './furniture/stool.ts'\nbox.add(stool())\n`)
  await expect.poll(() => project.read('.studio/overview.png')).not.toBe(overview)
})

test('a workshop takes pictures while the house has a mistake in it', async ({ page }) => {
  const project = await openProject(page, 'Broken house', { 'scene.ts': room, 'stool.ts': stool, 'stool.workshop.ts': workshop })
  await project.rendered()
  expect((await project.edit('scene.ts', 'export default nothing\n')).ok).toBe(false)

  const [inWorkshop, inHouse] = await look(project, [{ workshop: 'stool.workshop.ts' }, { object: 'Green box' }])
  expect(inWorkshop.picture).toBe('look-1.png')
  expect(inHouse.error).toContain('Fix those first')
})

test('a workshop has canvases, textures from the folder, add-ons and async pieces', async ({ page }) => {
  const project = await openProject(page, 'Tools', { 'scene.ts': room })
  await project.rendered()
  await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(8, 8)
    const pen = canvas.getContext('2d')!
    pen.fillStyle = '#0000ff'
    pen.fillRect(0, 0, 8, 8)
    pen.fillStyle = '#ff0000'
    pen.fillRect(0, 0, 8, 4)
    const directory = await (await navigator.storage.getDirectory()).getDirectoryHandle('Tools')
    const writable = await (await directory.getFileHandle('flag.png', { create: true })).createWritable()
    await writable.write(await canvas.convertToBlob())
    await writable.close()
  })

  await project.write('flag.workshop.ts', scene(`
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export default async function flags() {
  const photo = await new THREE.TextureLoader().loadAsync(new URL('./flag.png', import.meta.url).href)
  photo.colorSpace = THREE.SRGBColorSpace

  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('No pen')
  pen.fillStyle = '#00ff00'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  const drawn = new THREE.CanvasTexture(canvas)
  drawn.colorSpace = THREE.SRGBColorSpace

  const flag = (name: string, map: THREE.Texture, x: number) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(2, 2, 2, 2, 0.05), new THREE.MeshStandardMaterial({ map }))
    mesh.name = name
    mesh.position.set(x, 1, 0)
    return mesh
  }
  return new THREE.Group().add(flag('Photo', photo, 0), flag('Drawn', drawn, 5))
}
`))

  expect(await look(project, [
    { workshop: 'flag.workshop.ts', from: [0, 1.6, 5], at: [0, 1.6, 0] },
    { workshop: 'flag.workshop.ts', from: [0, 0.4, 5], at: [0, 0.4, 0] },
    { workshop: 'flag.workshop.ts', object: 'Drawn' },
  ])).toEqual([1, 2, 3].map(number => expect.objectContaining({ picture: `look-${number}.png` })))

  expect(await colourOf(page, project, 'look-1.png')).toBe('red')
  expect(await colourOf(page, project, 'look-2.png')).toBe('blue')
  expect(await colourOf(page, project, 'look-3.png')).toBe('green')
})

test('a workshop says what went wrong and where', async ({ page }) => {
  const project = await openProject(page, 'Mistakes', { 'scene.ts': room, 'stool.ts': stool, 'stool.workshop.ts': workshop })
  await project.rendered()
  await project.write('broken.ts', "export const broken = () => {\n  throw new Error('The legs are too short')\n}\n")
  await project.write('broken.workshop.ts', "import { broken } from './broken.ts'\n\nexport default broken()\n")
  await project.write('lost.workshop.ts', "import { lost } from './lost.ts'\n\nexport default lost()\n")
  await project.write('empty.workshop.ts', 'export default 3\n')

  expect(await errorOf(project, { workshop: 'broken.workshop.ts' })).toBe('The legs are too short (broken.ts:2)')
  expect(await errorOf(project, { workshop: 'lost.workshop.ts' })).toContain('Can’t find lost.ts')
  expect(await errorOf(project, { workshop: 'empty.workshop.ts' })).toContain('must export default a THREE.Object3D')
  expect(await errorOf(project, { workshop: 'stool.workshop.ts', object: 'Chair' })).toContain('no object named “Chair”')
  expect(await errorOf(project, { workshop: 'stool.workshop.ts', props: { colour: 'red' } })).toContain('no such field')
  expect(await errorOf(project, { workshop: 'stool.workshop.ts', light: 'night' })).toBe('light is dawn, day, dusk, evening or a time like "14:30".')
})

test('a workshop cannot reach the internet, only its own folder', async ({ page }) => {
  const project = await openProject(page, 'Confined', { 'scene.ts': room })
  await project.rendered()
  await project.write('curious.workshop.ts', scene(`
const reached = await fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'reached', () => 'blocked')
const own = await fetch(new URL('./scene.ts', import.meta.url)).then(({ ok }) => ok ? 'read' : 'refused')
throw new Error('Internet ' + reached + ', folder ' + own)
`))

  expect(await errorOf(project, { workshop: 'curious.workshop.ts' })).toContain('Internet blocked, folder read')
})
