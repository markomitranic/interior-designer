import { expect, test, type Page } from '@playwright/test'

type Color = [number, number, number]
type Patch = { color: number, light: Color }

async function develop(page: Page, patches: Patch[], normal: Color) {
  await page.goto('/')
  return page.evaluate(async ({ patches, normal }) => {
    const { develop } = await import('/src/viewer/develop.ts' as string)
    const size = 200
    const [width, height] = [size * patches.length, size]
    const picture = new Float16Array(width * height * 4)

    for (let spot = 0; spot < width * height; spot++) {
      const { color, light } = patches[Math.floor(spot % width / size)]
      picture.set([...light.map(channel => channel * color), 1], spot * 4)
    }

    const { data } = develop({ pixels: new Uint16Array(picture.buffer), width, height }, new ImageData(new Uint8ClampedArray([...normal, 255]), 1, 1))
    return patches.map((_, patch) => {
      const middle = (height / 2 * width + (patch + 0.5) * size) * 4
      return [...data.slice(middle, middle + 3)] as Color
    })
  }, { patches, normal })
}

const white = 0.85
const grey = 0.18

const evening: Color = [40, 40, 40]
const day: Color = [150, 150, 150]

test('a picture comes out as bright as the normal view, however much light there is', async ({ page }) => {
  for (const light of [0.002, 0.2, 20]) {
    const [[dark]] = await develop(page, [{ color: grey, light: [light, light, light] }], evening)
    const [[bright]] = await develop(page, [{ color: grey, light: [light, light, light] }], day)
    expect(Math.abs(dark - evening[0])).toBeLessThan(6)
    expect(Math.abs(bright - day[0])).toBeLessThan(6)
  }
})

test('lamplight keeps a white wall warm, not orange', async ({ page }) => {
  const [[red, , blue]] = await develop(page, [{ color: white, light: [1, 0.6, 0.3] }], day)

  expect(red).toBeGreaterThan(blue)
  expect(red - blue).toBeLessThan(80)
})

test('the garden through the window keeps its detail next to a dim room', async ({ page }) => {
  const room: Patch = { color: white, light: [0.1, 0.1, 0.1] }
  const [, , hedge, fence] = await develop(page, [room, room, { color: 0.1, light: [3, 3, 3] }, { color: white, light: [3, 3, 3] }], day)

  expect(Math.max(...fence)).toBeLessThan(255)
  expect(fence[1] - hedge[1]).toBeGreaterThan(30)
})
