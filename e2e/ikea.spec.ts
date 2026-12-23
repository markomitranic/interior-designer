import { expect, test, type Page } from '@playwright/test'
import { openLibrary, openProject, scene } from './folder'

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

const listed = (itemNo: string, name: string, typeName: string, filterClass: string) => ({
  product: {
    itemNo,
    name,
    typeName,
    filterClass,
    itemMeasureReferenceText: '100x60x201 cm',
    pipUrl: `https://www.ikea.com/gb/en/p/pax-${itemNo}/`,
    mainImageUrl: `https://www.ikea.com/gb/en/images/products/pax-${itemNo}_s5.jpg`,
    salesPrice: { current: { prefix: '£', wholeNumber: '223', separator: '', decimals: '', suffix: '' } },
  },
})

async function answerAsIkea(page: Page) {
  const asked: string[] = []

  await page.route('https://sik.search.blue.cdtapps.com/**', route => {
    const { pathname, searchParams } = new URL(route.request().url())
    asked.push(`${pathname.split('/').slice(1, 3).join('/')} ${searchParams.get('q')}`)
    const items = [listed('30256891', 'KOMPLEMENT', 'Clothes rail', 'wardrobe interiors'), listed('09503011', 'PAX / BERGSBO', 'Wardrobe', 'wardrobes')]
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { searchResultPage: { products: { main: { items } } } } })
  })
  await page.route('https://www.ikea.com/**', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'image/png', body: pixel }))

  return asked
}

const room = (about = {}) => scene(`
const table = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 1).translate(0, 0.35, 0), new THREE.MeshStandardMaterial())
table.name = 'Table'
table.userData.heldBy = 'floor'
table.userData.about = ${JSON.stringify(about)}
export default new THREE.Group().add(table)
`)

const files = { 'scene.js': room(), 'layout.json': JSON.stringify({ objects: { Table: { at: [0, 0, 0], turn: 0 } } }) }

test.use({ timezoneId: 'Europe/Copenhagen' })

test('a product picked from IKEA goes to the agent, and waits in the library until its piece is there', async ({ page }) => {
  const asked = await answerAsIkea(page)
  const project = await openProject(page, 'From IKEA', files)
  await project.rendered()
  await openLibrary(page)

  await page.getByLabel('Find a piece').fill('pax')
  await expect(page.getByRole('button', { name: 'Search IKEA for “pax”' })).toBeVisible()
  expect(asked).toEqual([])

  await page.keyboard.press('Enter')
  const results = page.getByRole('region', { name: 'From IKEA' }).getByRole('listitem')
  await expect(results).toHaveText([/PAX \/ BERGSBO.*100×60×201 cm.*£223/, /KOMPLEMENT/])
  expect(asked).toEqual(['dk/da pax'])

  await results.first().getByRole('button').click()
  await page.getByPlaceholder('Where should it go? Another colour?').fill('On the long wall')
  await page.keyboard.press('Enter')

  const awaited = page.getByRole('region', { name: 'On the way' }).getByRole('listitem').getByRole('button')
  await expect(awaited).toContainText('PAX / BERGSBO, Wardrobe, 100×60×201 cm')
  await expect(awaited).toContainText('Waiting')
  await expect(awaited.locator('img')).toBeVisible()

  const [note] = await project.list('notes')
  expect(await project.read(`notes/${note}/1-you.md`)).toBe([
    'New piece for the library: PAX / BERGSBO, Wardrobe, 100×60×201 cm, IKEA 095.030.11',
    'https://www.ikea.com/gb/en/p/pax-09503011/',
    '',
    'On the long wall',
    '',
    '[IKEA’s photo](<1.1-09503011.jpg>)',
    '',
  ].join('\n'))

  await project.write(`notes/${note}/2-ai.md`, 'Which side should it open to?')
  await expect(awaited).toContainText('Answered')

  await project.edit('scene.js', room({ facts: { Article: '095.030.11' } }))
  await expect(awaited).toHaveCount(0)
})

test('the IKEA country can be changed, and stays changed', async ({ page }) => {
  const asked = await answerAsIkea(page)
  await openProject(page, 'Moving abroad', files)
  await openLibrary(page)

  await page.getByLabel('Find a piece').fill('pax')
  await page.getByRole('button', { name: 'Search IKEA for “pax”' }).click()
  await expect(page.getByLabel('IKEA country')).toHaveValue('dk/da')
  await page.getByLabel('IKEA country').selectOption('Serbia')
  await expect.poll(() => asked).toEqual(['dk/da pax', 'rs/sr pax'])

  await page.reload()
  await openLibrary(page)
  await page.getByLabel('Find a piece').fill('billy')
  await page.keyboard.press('Enter')
  await expect.poll(() => asked.at(-1)).toBe('rs/sr billy')
})

test('when IKEA doesn’t answer, the library says so and tries again', async ({ page }) => {
  await page.route('https://sik.search.blue.cdtapps.com/**', route => route.abort())
  await openProject(page, 'IKEA is down', files)
  await openLibrary(page)

  await page.getByLabel('Find a piece').fill('pax')
  await page.keyboard.press('Enter')
  await expect(page.getByText('IKEA’s search didn’t answer.')).toBeVisible()

  await page.unrouteAll()
  await answerAsIkea(page)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('region', { name: 'From IKEA' }).getByRole('listitem')).toHaveCount(2)
})
