import { login } from './browser-login.ts'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import type { Locator } from 'playwright-core'
import assert from 'node:assert/strict'

const server = await preview({
  root: 'ui',
  mode: 'web',
  preview: { port: 4281, strictPort: true, host: '127.0.0.1' },
})
const browser = await chromium.launch({ executablePath: process.env.ARLO_BROWSER })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(5000)
const button = (name: string) => page.getByRole('button', { name, exact: true })
const click = (name: string) => button(name).click()
const timeline = page.locator('.time-scroll')
const ruler = page.locator('.ruler')
const captions = page.locator('.cue-block')
const blocks = page.locator('.edit-block')
const bounds = async (loc: Locator) => (await loc.boundingBox())!
const shot = async (name: string) => {
  if (process.env.ARLO_SCREENSHOT)
    await page.screenshot({ path: process.env.ARLO_SCREENSHOT + '-' + name + '.png' })
}
async function drag(loc: Locator, dx: number) {
  const box = await bounds(loc)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y, { steps: 6 })
  await page.mouse.up()
}
try {
  await page.goto('http://127.0.0.1:4281/')
  await login(page)
  await page.waitForSelector('.asset .wave')
  await page.waitForSelector('.strip img')
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.asset img').length === 4 &&
      Array.from(document.querySelectorAll<HTMLImageElement>('.asset img')).every(
        (v) => v.naturalWidth > 0,
      ),
  )
  await shot('desktop')
  assert.equal(await timeline.count(), 1)
  assert.equal(await blocks.count(), 6)
  await click('Search media')
  await page.getByLabel('Filter media').fill('Nightfall')
  assert.equal(await page.locator('.asset').count(), 1)
  await click('List view')
  await click('Locate Nightfall')
  assert.equal(await page.getByLabel('Selected layer').inputValue(), 'Nightfall')
  await click('Search media')
  await click('Grid view')
  const width = (await bounds(ruler)).width
  await click('Zoom in')
  assert.ok((await bounds(ruler)).width > 1.5 * width)
  await page.waitForFunction(() => document.querySelector('.time-scroll')!.scrollLeft > 1)
  await click('Fit timeline')
  assert.ok(Math.abs((await bounds(ruler)).width - width) < 1)
  await click('Snap to edges')
  assert.equal(await button('Snap to edges').getAttribute('aria-pressed'), 'false')
  const cue = captions.nth(1)
  const initial = await bounds(cue)
  await drag(cue.locator('[data-edge=out]'), -45)
  assert.ok((await bounds(cue)).width < initial.width - 38)
  await click('Undo')
  assert.ok(Math.abs((await bounds(cue)).width - initial.width) < 1)
  await click('Snap to edges')
  await cue.click()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Cue 2')
  await click('Split selected caption')
  assert.equal(await captions.count(), 4)
  assert.equal(await blocks.count(), 6)
  await click('Undo')
  await cue.click()
  await click('Delete selected caption')
  assert.equal(await captions.count(), 2)
  assert.equal(await blocks.count(), 6)
  await click('Undo')
  await click('Disable Audio track')
  await page.waitForSelector('.edit-block.audio.dim')
  await click('Enable Audio track')
  await page.locator('.edit-block.text').click()
  await drag(page.locator('.move-title'), 65)
  assert.ok(Number(await page.getByLabel('Position X').inputValue()) > 55)
  await click('Undo')
  assert.equal(Number(await page.getByLabel('Position X').inputValue()), 50)
  await click('Locate Golden hour')
  await click('Next edit')
  await click('Split clip')
  assert.equal(await blocks.count(), 7)
  await click('Undo')
  await click('Transitions')
  await click('Wipe')
  assert.equal(await page.getByLabel('Transition', { exact: true }).inputValue(), 'wipe')
  await click('Text')
  await click('Aa Typewriter')
  assert.equal(await page.getByLabel('Entrance').inputValue(), 'typewriter')
  await click('Undo')
  await click('Media')
  await click('Insert Orbit mark at playhead')
  assert.equal(await blocks.count(), 7)
  await click('Undo')
  await drag(page.locator('.row-Visual .edit-block').last(), 175)
  await click('Close gap before Nightfall')
  assert.match((await page.locator('.row-Visual .edit-block').last().getAttribute('title'))!, /174–/)
  await click('Undo')
  await click('Undo')
  await click('Undo')
  await click('Keyboard shortcuts')
  await click('Close shortcuts')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot('phone')
  await button('Media library').tap()
  await button('Audio').tap()
  assert.equal(await page.locator('.asset').count(), 1)
  await button('Close media').tap()
  await button('Zoom in').tap()
  await page.waitForSelector('.pan-timeline')
  await page.getByLabel('Pan timeline').fill('90')
  await page.waitForFunction(() => document.querySelector('.time-scroll')!.scrollLeft >= 88)
  await button('Fit timeline').tap()
  await page.locator('.row-Visual .edit-block').first().tap()
  await button('Split clip').tap()
  assert.equal(await blocks.count(), 7)
  await button('Undo').tap()
  assert.equal(await blocks.count(), 6)
  assert.deepEqual(errors, [])
  console.log(
    'PASS media search, zoom, snapping controls, caption edits, track mute, split, presets, mobile touch and pan',
  )
} catch (e) {
  await shot('failure')
  console.error(errors)
  throw e
} finally {
  await browser.close()
  server.httpServer.close()
}
