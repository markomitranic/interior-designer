import { expect, type Page } from '@playwright/test'

export type Files = Record<string, string>

export type Layout = {
  objects: Record<string, { at: [number, number, number], turn: number, copyOf?: string, stowed?: boolean }>
  groups: Record<string, string[]>
  props?: Record<string, Record<string, boolean | number | string>>
}

export type Status = {
  ok: boolean
  renderedAt: string
  errors: { message: string, file: string | null, line: number | null, column: number | null }[]
  logs: { level: string, text: string }[]
  alwaysRemade?: string[]
  decisions?: { name: string, options: string[], todo?: string }[]
  objects?: { name: string, type: string, centre: number[], size: number[], level?: number, props?: Record<string, boolean | number | string> }[]
  storage?: { name: string, size: number[] }[]
  unused?: string[]
}

export function folder(page: Page, name: string) {
  async function write(path: string, text: string) {
    await page.evaluate(async ({ name, path, text }) => {
      let directory = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true })
      const parts = path.split('/')
      const file = parts.pop()!
      for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true })
      const writable = await (await directory.getFileHandle(file, { create: true })).createWritable()
      await writable.write(text)
      await writable.close()
    }, { name, path, text })
  }

  async function read(path: string) {
    return page.evaluate(async ({ name, path }) => {
      try {
        let directory = await (await navigator.storage.getDirectory()).getDirectoryHandle(name)
        const parts = path.split('/')
        const file = parts.pop()!
        for (const part of parts) directory = await directory.getDirectoryHandle(part)
        return await (await (await directory.getFileHandle(file)).getFile()).text()
      } catch {
        return null
      }
    }, { name, path })
  }

  async function layout() {
    let text: string | null = null
    await expect.poll(async () => (text = await read('layout.json')) !== null, { message: 'waiting for layout.json' }).toBe(true)
    return JSON.parse(text!) as Layout
  }

  async function remove(path: string) {
    await page.evaluate(async ({ name, path }) => {
      let directory = await (await navigator.storage.getDirectory()).getDirectoryHandle(name)
      const parts = path.split('/')
      const entry = parts.pop()!
      for (const part of parts) directory = await directory.getDirectoryHandle(part)
      await directory.removeEntry(entry, { recursive: true })
    }, { name, path })
  }

  async function list(path = '') {
    return page.evaluate(async ({ name, path }) => {
      try {
        let directory = await (await navigator.storage.getDirectory()).getDirectoryHandle(name)
        for (const part of path.split('/').filter(Boolean)) directory = await directory.getDirectoryHandle(part)
        const names: string[] = []
        for await (const entry of directory.keys()) names.push(entry)
        return names.sort()
      } catch {
        return []
      }
    }, { name, path })
  }

  async function status() {
    const text = await read('.studio/status.json')
    return text ? JSON.parse(text) as Status : null
  }

  return {
    name,
    write,
    read,
    layout,
    remove,
    list,
    status,

    async fill(files: Files) {
      for (const [path, text] of Object.entries(files)) await write(path, text)
    },

    async offerToPicker() {
      await page.evaluate(async name => {
        const directory = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true })
        window.showDirectoryPicker = async () => directory
      }, name)
    },

    async edit(path: string, text: string) {
      const editedAt = new Date().toISOString()
      await write(path, text)
      return rendered(editedAt)
    },

    rendered: () => rendered(''),
  }

  async function rendered(after: string) {
    let found: Status | null = null

    await expect.poll(async () => {
      found = await status()
      return Boolean(found && found.renderedAt > after)
    }, { message: 'waiting for the viewer to render', timeout: 30_000 }).toBe(true)

    return found! as Status
  }
}

export async function clickCentre(page: Page) {
  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height / 2)
}

export const dismissMovingHint = (page: Page) => page.getByRole('button', { name: 'Don’t show this again' }).click()

export const zoomTo = (page: Page, share: number) => page.getByRole('slider', { name: 'Zoom' }).fill(String(share))

export async function standInside(page: Page) {
  await zoomTo(page, 0.15)
  await togglePlan(page)
  await zoomTo(page, 0)
  await page.getByRole('slider', { name: 'Your height' }).waitFor()
}

export async function togglePlan(page: Page) {
  await page.keyboard.press('v')
  await page.waitForTimeout(800)
}

export async function lookFromAbove(page: Page) {
  await togglePlan(page)
  await page.keyboard.press('f')
  await page.waitForTimeout(800)
}

export async function pickWalls(page: Page, name: string) {
  await page.getByRole('group', { name: 'Walls' }).getByRole('button', { name }).click()
}

export const inPerspective = async (page: Page, perspective: boolean) =>
  expect(page.getByRole('button', { name: '3D', exact: true })).toHaveAttribute('aria-pressed', String(perspective))

export const openLibrary = (page: Page) => page.getByRole('button', { name: 'Library', exact: true }).click()

export const pickedWalls = (page: Page) => page.locator('.wall-modes [aria-pressed="true"]')

export const manifest = { 'interior-designer.json': '{ "version": 1 }' }

export async function addFirstProject(page: Page) {
  await page.getByRole('button', { name: 'Add a project' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Choose a folder' }).click()
}

export async function openProject(page: Page, name: string, files: Files = {}, opensIn: '2D' | '3D' = '2D') {
  await page.addInitScript(() => localStorage.setItem('clock', 'paused'))
  await page.goto('/')
  const project = folder(page, name)
  const isProject = 'scene.ts' in files
  if (isProject) await project.fill({ ...manifest, ...files })
  await project.offerToPicker()
  await addFirstProject(page)

  if (isProject) await page.getByRole('dialog').getByRole('button', { name: 'It’s mine, open it' }).click()
  await expect(page.getByTestId('status')).toBeVisible()
  if (isProject && opensIn === '2D') {
    await expect(page.locator('.model-loading')).toBeHidden({ timeout: 30_000 })
    await togglePlan(page)
  }
  return project
}

export const threads = (page: Page) => page.getByRole('list', { name: 'To-dos' }).getByRole('listitem')

export const openThread = (page: Page, text: string | RegExp) => threads(page).filter({ hasText: text }).getByRole('button').first().click()

export const backToThreads = (page: Page) => page.getByRole('button', { name: /^Back to all to-dos/ }).click()

export const note = (id: string, text: string, pin?: object) => ({
  ...(pin && { [`notes/${id}/pin.json`]: JSON.stringify(pin) }),
  [`notes/${id}/1-you.md`]: text,
})

export const scene = (body: string) => `import * as THREE from 'three'\n\n${body.trim()}\n`

export type Project = ReturnType<typeof folder>

export async function middleOfPicture(page: Page, project: Project, file: string) {
  return page.evaluate(async ({ name, file }) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(name)
    const picture = await (await (await root.getDirectoryHandle('.studio')).getFileHandle(file)).getFile()
    const image = await createImageBitmap(picture)
    const pen = new OffscreenCanvas(1, 1).getContext('2d')!
    pen.drawImage(image, -image.width / 2, -image.height / 2)
    const [red, green, blue] = pen.getImageData(0, 0, 1, 1).data
    return { red, green, blue }
  }, { name: project.name, file })
}

export const lockPointerInPage = (page: Page) => page.addInitScript(() => {
  let locked: Element | null = null
  const change = (element: Element | null) => queueMicrotask(() => {
    if (locked === element) return
    locked = element
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked })
  Element.prototype.requestPointerLock = function () {
    change(this)
    return Promise.resolve()
  }
  Document.prototype.exitPointerLock = () => change(null)
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !locked) return
    event.stopImmediatePropagation()
    change(null)
  }, true)
})

export const middleOfScreen = (page: Page) => page.evaluate(() => {
  const screen = document.querySelector('canvas')!
  const pen = new OffscreenCanvas(1, 1).getContext('2d')!
  pen.drawImage(screen, -screen.width / 2, -screen.height / 2)
  const [red, green, blue] = pen.getImageData(0, 0, 1, 1).data
  return { red, green, blue }
})

export async function pickQuality(page: Page, level: 1 | 2 | 3) {
  if (!await page.getByRole('dialog', { name: 'Quality' }).isVisible()) await page.locator('.frame-rate').click()
  await page.getByRole('slider', { name: 'Quality' }).fill(String(level))
}
