import { chromium } from 'playwright-core'
import { review } from '../src/review.ts'
import { parsePlan } from '../src/plan.ts'
import { readPlan } from '../src/media.ts'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const root = await mkdtemp(join(tmpdir(), 'arlo-import-'))
const app = await review(
  parsePlan({
    schema: 'arlo.render/1',
    name: 'Trial',
    width: 1280,
    height: 720,
    rate: { num: 24, den: 1 },
    clips: [{ id: 'Starter title', kind: 'text', start: 0, frames: 72, text: 'Trial' }],
  }),
  root,
)
const browser = await chromium.launch({ executablePath: process.env.ARLO_BROWSER }).catch(async (e) => {
  await app.close()
  throw e
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(20000)
const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
try {
  await page.goto(app.url)
  await page.waitForSelector('video')
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('Import media')])
  await picker.setFiles([
    'demo/sky-1.mp4',
    'demo/sky-2.mp4',
    'demo/sky-3.mp4',
    'demo/score.wav',
    'demo/orbit.png',
  ])
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 5)
  const first = page.locator('.edit-block.video').first()
  const before = await first.getAttribute('title')
  const edge = first.locator('[data-edge=out]')
  await edge.hover()
  const box = (await edge.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x - 35, box.y + 5, { steps: 6 })
  await page.mouse.up()
  assert.notEqual(await first.getAttribute('title'), before)
  await first.click()
  await page.keyboard.press('s')
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 6)
  await page.getByText('Autosaved', { exact: true }).waitFor()
  const draft = (await readdir(root)).find((f) => f.startsWith('Draft-'))!
  assert.equal((await readPlan(join(root, draft))).clips.length, 6)
  await click('Save plan')
  await page.getByText('Version saved', { exact: true }).waitFor()
  assert.ok((await readdir(root)).some((f) => f.startsWith('Edit-')))
  await click('Update preview')
  await page.getByRole('button', { name: 'Refresh', exact: true }).waitFor()
  if (process.env.ARLO_SCREENSHOT) await page.screenshot({ path: process.env.ARLO_SCREENSHOT })
  console.log('Import, trim, split, autosave, version and preview passed')
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(0, 650))
  throw e
} finally {
  await browser.close()
  await app.close()
  await rm(root, { recursive: true, force: true })
}
