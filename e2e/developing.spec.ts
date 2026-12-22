import { expect, test, type Page } from '@playwright/test'

type Patch = { color: number, light: [number, number, number] }

async function develop(page: Page, patches: Patch[]) {
  await page.goto('/')
  return page.evaluate(async patches => {
    const { develop } = await import('/src/viewer/develop.ts' as string)
    const size = 200
    const [width, height] = [size * patches.length, size]
    const picture = new Float16Array(width * height * 4)
    const own = new Float16Array(width * height * 4)

    for (let spot = 0; spot < width * height; spot++) {
      const { color, light } = patches[Math.floor(spot % width / size)]
      picture.set([...light.map(channel => channel * color), 1], spot * 4)
      own.set([color, color, color, 1], spot * 4)
    }

    const pixels = new Uint16Array(picture.buffer)
    const colors = new Uint16Array(own.buffer)
    const { data } = develop({ pixels, colors, width, height }, { brightness: 1.35 })
    return patches.map((_, patch) => {
      const middle = (height / 2 * width + (patch + 0.5) * size) * 4
      return [...data.slice(middle, middle + 3)] as number[]
    })
  }, patches)
}

const white = 0.85
const grey = 0.18

test('a dim room and a sunny one come out equally bright, with white walls white and grey ones grey', async ({ page }) => {
  const sunny = await develop(page, [{ color: white, light: [2, 2, 2] }, { color: grey, light: [2, 2, 2] }])
  const dim = await develop(page, [{ color: white, light: [0.02, 0.02, 0.02] }, { color: grey, light: [0.02, 0.02, 0.02] }])

  for (const [whiteWall, greyWall] of [sunny, dim]) {
    expect(Math.min(...whiteWall)).toBeGreaterThan(175)
    expect(Math.max(...greyWall)).toBeLessThan(150)
    expect(Math.min(...greyWall)).toBeGreaterThan(80)
  }
})

test('lamplight keeps a white wall warm, not orange', async ({ page }) => {
  const [[red, , blue]] = await develop(page, [{ color: white, light: [1, 0.6, 0.3] }])

  expect(red).toBeGreaterThan(blue)
  expect(red - blue).toBeLessThan(80)
})

test('the garden through the window keeps its detail next to a dim room', async ({ page }) => {
  const room: Patch = { color: white, light: [0.1, 0.1, 0.1] }
  const [, , hedge, fence] = await develop(page, [room, room, { color: 0.1, light: [3, 3, 3] }, { color: white, light: [3, 3, 3] }])

  expect(Math.max(...fence)).toBeLessThan(255)
  expect(fence[1] - hedge[1]).toBeGreaterThan(40)
})
