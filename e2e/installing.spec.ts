import { expect, test, type Page } from '@playwright/test'
import { openProject, scene } from './folder'

const empty = scene('export default new THREE.Group()')

const banner = (page: Page) => page.getByRole('complementary', { name: 'Install the app' })

const offerInstall = (page: Page) => page.evaluate(() => {
  const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: async () => { document.documentElement.dataset.prompted = 'yes' },
  })
  window.dispatchEvent(offer)
})

test('Chromium finds nothing that stops the app from being installed', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Add a project' })).toBeVisible()
  const devtools = await page.context().newCDPSession(page)
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors')
  expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([])

  const { url, errors } = await devtools.send('Page.getAppManifest')
  expect(url).toContain('/manifest.webmanifest')
  expect(errors).toEqual([])
})

test('a project offers to install the app and opens the browser’s dialog', async ({ page }) => {
  await openProject(page, 'Flat', { 'scene.ts': empty })
  await expect(banner(page)).toBeHidden()

  await offerInstall(page)
  await banner(page).getByRole('button', { name: 'Install' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-prompted', 'yes')
  await expect(banner(page)).toBeHidden()
})

test('the demo has no install banner, only the button in Help', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try the demo room' }).click()
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await offerInstall(page)
  await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible()
  await expect(banner(page)).toBeHidden()
})

test('the X turns the install banner off for good', async ({ page }) => {
  await openProject(page, 'Flat', { 'scene.ts': empty })
  await offerInstall(page)
  await banner(page).getByRole('button', { name: 'Don’t show this again' }).click()
  await expect(banner(page)).toBeHidden()

  await page.reload()
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await offerInstall(page)
  await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible()
  await expect(banner(page)).toBeHidden()
})

test('a new deployment offers a refresh, which opens the same project again', async ({ page }) => {
  const updating = page.getByRole('complementary', { name: 'Update the app' })
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

  await openProject(page, 'Flat', { 'scene.ts': empty })
  const checked = page.waitForResponse(response => new URL(response.url()).pathname === '/')
  await comeBack()
  await (await checked).finished()
  await expect(updating).toBeHidden()

  await page.route('/', route => route.fulfill({ contentType: 'text/html', body: '<script type="module" src="/assets/index-newer.js"></script>' }))
  await comeBack()
  await expect(updating).toBeVisible()

  await page.unroute('/')
  await Promise.all([page.waitForEvent('load'), updating.getByRole('button', { name: 'Refresh now' }).click()])
  await expect(page.getByRole('banner')).toContainText('Flat')
  await expect(updating).toBeHidden()
})
