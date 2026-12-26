import { expect, test, type Page } from '@playwright/test'
import { folder, openProject, scene } from './folder'

const table = (body: string) => `import * as THREE from 'three'

export function table(name: string, length = 1.6) {
  ${body}
  top.name = name
  top.userData = { type: 'fixture', heldBy: 'floor' }
  return top
}
`

const solid = 'const top = new THREE.Mesh(new THREE.BoxGeometry(length, 0.7, 0.8), new THREE.MeshStandardMaterial())'

const room = (tables = "table('Desk')") => scene(`
import { table } from './table.ts'
const room = new THREE.Group()
room.name = 'Room'
room.add(${tables})
export default room
`)

const project = { 'scene.ts': room(), 'table.ts': table(solid) }

const banner = (page: Page) => page.getByRole('status').filter({ hasText: 'Your AI is making edits to the scene' })

test('a project in TypeScript shows up, and its status has nothing to report', async ({ page }) => {
  const { ok, errors, logs, objects } = await (await openProject(page, 'Typed', project)).rendered()
  expect({ ok, errors, logs }).toEqual({ ok: true, errors: [], logs: [] })
  expect(objects?.map(({ name }) => name)).toContain('Desk')
})

test('a wrong type never reaches the model, and every mistake is reported at once', async ({ page }) => {
  const files = await openProject(page, 'Wrong type', project)
  await files.rendered()

  const { ok, errors } = await files.edit('scene.ts', room("table('Desk', '2 metres'), table(3)"))
  expect(ok).toBe(false)
  expect(errors).toEqual([
    expect.objectContaining({ file: 'scene.ts', line: 6, message: expect.stringContaining("'string' is not assignable to parameter of type 'number'") }),
    expect.objectContaining({ file: 'scene.ts', line: 6, message: expect.stringContaining("'number' is not assignable to parameter of type 'string'") }),
  ])
  await expect(page.getByTestId('error')).toBeHidden()
  await expect(page.getByTestId('status')).not.toContainText('Error')

  await files.edit('scene.ts', room("table('Desk', 2)"))
  expect((await files.status())?.errors).toEqual([])
})

test('an edit over several files shows up in one go, once the files fit together', async ({ page }) => {
  const files = await openProject(page, 'Several files', project)
  await files.rendered()

  const halfway = await files.edit('scene.ts', room("table('Desk', 1.8, 'oak')"))
  expect(halfway.ok).toBe(false)
  await expect(banner(page)).toBeVisible()

  const { ok, objects } = await files.edit('table.ts', table(solid).replace('length = 1.6', 'length: number, wood: string').replace('top.name = name', "top.name = `${name} – ${wood}`"))
  expect(ok).toBe(true)
  expect(objects?.find(({ name }) => name === 'Desk – oak')?.size[0]).toBe(1.8)
  await expect(banner(page)).toBeHidden()
})

test('a flag the app doesn’t know is a mistake, not a silent nothing', async ({ page }) => {
  const files = await openProject(page, 'Flags', project)
  await files.rendered()
  const { errors } = await files.edit('table.ts', table(solid).replace("heldBy: 'floor'", "heldby: 'floor'"))
  expect(errors[0]).toMatchObject({ file: 'table.ts', line: 6, message: expect.stringContaining("'heldBy'") })
})

test('an import the app can’t load is a mistake', async ({ page }) => {
  const files = await openProject(page, 'Imports', project)
  await files.rendered()
  const { errors } = await files.edit('table.ts', `import { test } from 'interior-designer/test'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
${table(solid)}
export const used = [test, OrbitControls, RoundedBoxGeometry]
`)
  expect(errors.map(({ line }) => line)).toEqual([1, 2])
})

test('a file loaded while the model runs is held to the same check', async ({ page }) => {
  const files = await openProject(page, 'Loaded later', project)
  await files.rendered()
  await files.write('lamp.ts', `export const watts: number = 'forty'\n`)
  const late = await files.edit('scene.ts', room().replace('const room', "await import('./lamp.ts')\nconst room"))
  expect(late.errors).toMatchObject([{ file: 'lamp.ts', line: 1 }])
  const gone = await files.edit('scene.ts', room().replace('const room', "await import('./lamb.ts')\nconst room"))
  expect(gone.errors).toMatchObject([{ file: 'scene.ts', line: 4, message: expect.stringContaining('Can’t find lamb.ts.') }])
})

test('a check answers for the pictures and models too, not only the code', async ({ page }) => {
  const files = await openProject(page, 'Assets', {
    ...project,
    'scene.ts': room().replace('const room', "const plan = await fetch(new URL('./plan.txt', import.meta.url))\nif (!plan.ok) throw new Error('No plan yet')\nconst room"),
  })
  expect((await files.rendered()).ok).toBe(false)
  await files.write('plan.txt', '4 m')
  await files.write('.studio/check.request', '')
  await expect.poll(() => files.read('.studio/check.request')).toBeNull()
  expect(await files.status()).toMatchObject({ ok: true, errors: [] })
})

test('a save is held back when the check itself can’t run', async ({ page }) => {
  await page.route('**/types.json', route => route.abort())
  const { ok, errors } = await (await openProject(page, 'No types', project)).rendered()
  expect(ok).toBe(false)
  expect(errors[0].message).toContain('The check couldn’t run.')
})

test('a restored version stays, also when it fails a test written later', async ({ page }) => {
  const files = await openProject(page, 'Restored', project)
  await files.rendered()
  await files.edit('scene.ts', room("table('Desk', 2)"))
  await files.edit('room.test.ts', `import { expect, measure, test } from 'interior-designer'\n\ntest('the desk is 2 m', model => expect(measure(model, 'Desk').size[0]).toBe(2))\n`)
  await page.keyboard.press('h')
  await page.getByTestId('history').getByRole('listitem').last().getByRole('button').click()
  await page.getByRole('button', { name: 'Restore this version' }).click()
  await expect.poll(async () => (await files.status())?.objects?.find(({ name }) => name === 'Desk')?.size[0]).toBe(1.6)
  await page.waitForTimeout(4000)
  await expect(banner(page)).toBeHidden()
  expect((await files.status())?.errors).toHaveLength(1)
})

test('switching the check off is a mistake too', async ({ page }) => {
  const files = await openProject(page, 'Loopholes', project)
  await files.rendered()
  const { errors } = await files.edit('table.ts', table(`// @ts-ignore\n  const top: any = 4`))
  expect(errors.map(({ line }) => line)).toEqual(expect.arrayContaining([4, 5]))
})

test('a file nothing uses can’t hold the model back', async ({ page }) => {
  const files = await openProject(page, 'Half a file', project)
  await files.rendered()
  const { ok, logs } = await files.edit('lamp.ts', 'export const watts: number = \'forty\'\n')
  expect(ok).toBe(true)
  expect(logs).toEqual([expect.objectContaining({ level: 'warn', text: expect.stringContaining('lamp.ts:1') })])
})

test('a file can be called anything the computer allows', async ({ page }) => {
  const files = await openProject(page, 'Odd names', {
    ...project,
    'scene.ts': room().replace('./table.ts', './50% gång.ts'),
    ['50% gång.ts'.normalize('NFD')]: table(solid),
  })
  expect(await files.rendered()).toMatchObject({ ok: true, errors: [] })
  expect((await files.edit('scene.ts', room('table(2)').replace('./table.ts', './50% gång.ts'))).errors).toHaveLength(1)
})

test('a file that only holds types counts as used', async ({ page }) => {
  const files = await openProject(page, 'Only types', {
    'scene.ts': scene(`
import type { Wood } from './woods.ts'
const wood: Wood = 'oak'
const desk = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
desk.name = wood
export default desk
`),
    'woods.ts': `export type Wood = 'oak' | 'pine'\n`,
  })
  expect((await files.rendered()).unused).toEqual([])
})

test('the app answers a check when its verdict covers everything, also a file that moved', async ({ page }) => {
  const files = await openProject(page, 'Answered', project)
  await files.rendered()
  const checked = async () => {
    await files.write('.studio/check.request', '')
    await expect.poll(() => files.read('.studio/check.request')).toBeNull()
    return files.status()
  }

  expect(await checked()).toMatchObject({ ok: true })

  await files.write('desk.ts', table(solid))
  await files.remove('table.ts')
  expect(await checked()).toMatchObject({ ok: false, errors: [{ file: 'scene.ts', line: 3 }] })

  await files.write('scene.ts', room().replace('./table.ts', './desk.ts'))
  expect(await checked()).toMatchObject({ ok: true, errors: [] })
})

test('a layout.json that is wrong from the start can be put right', async ({ page }) => {
  const files = await openProject(page, 'Wrong layout', { ...project, 'layout.json': '{ "objects": ' })
  expect((await files.rendered()).errors).toMatchObject([{ file: 'layout.json' }])
  expect(await files.edit('layout.json', '{ "objects": {} }')).toMatchObject({ ok: true, errors: [] })
})

test('a project that opens with a mistake in it still shows what it can', async ({ page }) => {
  const files = await openProject(page, 'Opened halfway', { ...project, 'scene.ts': room("table('Desk', 1.6, 'oak')") })
  const { ok, errors, objects } = await files.rendered()
  expect(ok).toBe(false)
  expect(errors).toHaveLength(1)
  expect(objects?.map(({ name }) => name)).toContain('Desk')
})

test('History waits while the agent’s files don’t fit together', async ({ page }) => {
  const files = await openProject(page, 'History waits', project)
  await files.rendered()
  await files.edit('scene.ts', room("table('Desk', 2)"))
  await expect.poll(async () => (await files.list('.studio/history')).length).toBe(2)
  await page.keyboard.press('h')
  const older = page.getByTestId('history').getByRole('listitem').nth(1).getByRole('button')
  await older.click()
  await expect(page.getByRole('button', { name: 'Restore this version' })).toBeEnabled()

  await files.edit('scene.ts', room('table(2)'))
  await expect(page.getByRole('button', { name: 'Restore this version' })).toBeDisabled()
  await expect(older).toBeDisabled()
  await expect(page.getByTestId('history')).toContainText('Can’t do this while your AI is making edits to the scene.')
  await expect(banner(page)).toBeVisible()

  await files.write('scene.ts', room("table('Desk', 3)"))
  await expect(older).toBeEnabled()
})

test('a close-up of a save that was held back says why there is none', async ({ page }) => {
  const files = await openProject(page, 'No close-up', project)
  await files.rendered()
  await files.edit('scene.ts', room('table(2)'))
  await files.write('.studio/look.json', JSON.stringify({ shots: [{ name: 'desk', object: 'Desk' }] }))
  await expect.poll(() => files.read('.studio/looked.json')).toContain('Your last save isn’t in the model yet')
  expect(await files.list('.studio')).not.toContain('look-1.png')
})

test('a test of the project’s own keeps a change out that breaks it', async ({ page }) => {
  const files = await openProject(page, 'Tested', {
    ...project,
    'room.test.ts': `import { expect, gap, measure, test } from 'interior-designer'

test('the desk fits the niche', model => {
  expect(measure(model, 'Desk').size[0]).toBeAtMost(1.7)
})

test('you can walk past the desk', model => {
  expect(gap(measure(model, 'Desk'), { size: [0, 0, 0], centre: [2, 0, 0], min: [2, 0, 0], max: [2, 0, 0] })).toBeAtLeast(1)
})
`,
  })
  expect(await files.rendered()).toMatchObject({ ok: true, errors: [] })

  const { ok, errors } = await files.edit('scene.ts', room("table('Desk', 1.9)"))
  expect(ok).toBe(false)
  expect(errors).toEqual([expect.objectContaining({ file: 'room.test.ts', line: 4, message: 'The test “the desk fits the niche” failed. Expected 1.9 to be at most 1.7.' })])

  expect((await files.edit('scene.ts', room("table('Desk', 1.7)"))).errors).toEqual([])
})

test('a round table is as wide as it is, however it is turned', async ({ page }) => {
  const files = await openProject(page, 'Round', {
    'scene.ts': scene(`
const table = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.7, 64))
table.name = 'Table'
table.rotation.y = Math.PI / 4
const hook = new THREE.Group()
hook.name = 'Hook'
export default new THREE.Group().add(table, hook)
`),
    'table.test.ts': `import { expect, measure, test } from 'interior-designer'

test('the table is 120 wide', model => expect(measure(model, 'Table').size[0]).toBeAbout(1.2, 0.005))
test('the hook is there', model => expect(measure(model, 'Hook').size[0]).toBe(0))
`,
  })
  expect((await files.rendered()).errors.map(({ message }) => message)).toEqual(['The test “the hook is there” failed. “Hook” has nothing in it to measure.'])
})

test('a test can set a piece the way a person would', async ({ page }) => {
  const files = await openProject(page, 'Drawers', {
    'scene.ts': scene(`
import { adjustable } from 'interior-designer'
export default adjustable({ open: { type: 'toggle', label: 'Open', default: false } }, ({ open }) => {
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, open ? 1.4 : 1))
  drawer.name = 'Drawer'
  return drawer
})
`),
    'drawer.test.ts': `import { expect, measure, test } from 'interior-designer'

test('the drawer opens 40 cm', model => {
  expect(measure(model, 'Drawer', { open: true }).size[2]).toBe(1.4)
  expect(measure(model, 'Drawer').size[2]).toBe(1)
})
`,
  })
  expect((await files.rendered()).errors).toEqual([])
})

test('a test that never ends doesn’t keep the model away', async ({ page }) => {
  await page.clock.install()
  const files = await openProject(page, 'Endless', {
    ...project,
    'room.test.ts': `import { test } from 'interior-designer'\n\ntest('waits', () => { console.log('waiting'); return new Promise<void>(() => {}) })\n`,
  })
  await page.waitForEvent('console', message => message.text() === 'waiting')
  await page.clock.fastForward('00:21')
  const { objects, errors } = await files.rendered()
  expect(objects?.map(({ name }) => name)).toContain('Desk')
  expect(errors).toMatchObject([{ message: expect.stringContaining('The test “waits” failed. It didn’t finish') }])
})

test('a test outside a test file is pointed out, because it never runs', async ({ page }) => {
  const files = await openProject(page, 'Stray test', project)
  await files.rendered()
  const { logs } = await files.edit('checks.ts', `import { test } from 'interior-designer'\n\ntest('never', () => {})\n`)
  expect(logs.map(({ text }) => text)).toContain('checks.ts:3:1 A test only runs in a file whose name ends in .test.ts.')
})

test('two pieces with one name are pointed out', async ({ page }) => {
  const files = await openProject(page, 'Twins', { ...project, 'layout.json': JSON.stringify({ objects: { Desk: { at: [0, 0, 0], turn: 0 } } }) })
  expect((await files.rendered()).logs).toEqual([])
  const { ok, logs } = await files.edit('scene.ts', room("table('Desk'), table('Desk', 2)"))
  expect(ok).toBe(true)
  expect(logs).toEqual([expect.objectContaining({ text: expect.stringContaining('is called “Desk”') })])
})

test('the demo room passes its own check', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo room' }).click()
  const { ok, errors, logs } = await folder(page, 'Demo room').rendered()
  expect({ ok, errors, logs }).toEqual({ ok: true, errors: [], logs: [] })
})

test('a package downloaded into the folder can stay JavaScript', async ({ page }) => {
  const files = await openProject(page, 'Package', {
    ...project,
    'scene.ts': `import { half } from './vendor/half.js'\n${room("table('Desk', half(3))")}`,
    'vendor/half.js': `// @ts-nocheck\nexport const half = length => length / 2\n`,
  })
  const { errors, logs, objects } = await files.rendered()
  expect({ errors, logs }).toEqual({ errors: [], logs: [] })
  expect(objects?.find(({ name }) => name === 'Desk')?.size[0]).toBe(1.5)
})
