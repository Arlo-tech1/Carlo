import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const browser = await chromium.launch({
  executablePath: process.env.ARLO_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
const output = join(tmpdir(), 'carlo-elements-qa')
await mkdir(output, { recursive: true })
try {
  await page.goto(process.env.ARLO_TEST_URL || 'http://127.0.0.1:4290/')
  await page.getByRole('heading', { name: 'Start a project' }).waitFor()
  await page.screenshot({ path: join(output, 'home.png') })
  await page
    .locator('.ch-preset')
    .filter({ hasText: /^Photo/ })
    .click()
  await page.getByRole('button', { name: 'Create project', exact: true }).click()
  await page.locator('.ar-picture canvas').waitFor()
  await page
    .getByRole('navigation', { name: 'Add to project' })
    .getByRole('button', { name: 'Elements', exact: true })
    .click()
  assert.equal(await page.locator('.library .tool-grid button').count(), 19)
  await page.getByRole('button', { name: 'Star', exact: true }).click()
  await page.getByRole('button', { name: 'Shape & effects', exact: true }).click()
  await page.getByLabel('Fill style', { exact: true }).selectOption('gradient')
  await page.getByLabel('Visual effect', { exact: true }).selectOption('glow')
  await page.getByLabel('Stretch width %', { exact: true }).fill('150')
  await page.getByLabel('Stretch width %', { exact: true }).press('Enter')
  await page.screenshot({ path: join(output, 'effects-desktop.png') })
  await page.getByRole('button', { name: 'Close Shape & effects', exact: true }).click()
  const handle = page.getByLabel('Stretch width', { exact: true })
  const box = await handle.boundingBox()
  assert(box)
  await page.mouse.move(box.x + 22, box.y + 22)
  await page.mouse.down()
  await page.mouse.move(box.x + 62, box.y + 22, { steps: 5 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Shape & effects', exact: true }).click()
  assert(Number(await page.getByLabel('Stretch width %', { exact: true }).inputValue()) > 150)
  await page.getByLabel('Shape', { exact: true }).selectOption('heart')
  await page.getByRole('switch', { name: 'Frame only', exact: true }).click()
  await page.getByRole('button', { name: 'Close Shape & effects', exact: true }).click()
  await page.getByRole('button', { name: 'Duplicate selection', exact: true }).click()
  await page.getByRole('button', { name: 'Lock selection', exact: true }).click()
  assert(await page.getByRole('button', { name: 'Delete selection', exact: true }).isDisabled())
  await page.getByRole('button', { name: 'Unlock selection', exact: true }).click()
  await page.waitForFunction(() =>
    document.querySelector('.draft-status')?.textContent?.includes('Saved on device'),
  )
  await page.reload()
  await page.locator('.ar-picture canvas').waitFor()
  await page.locator('.workspace-bottom-nav').getByRole('button', { name: 'Layers', exact: true }).click()
  assert.equal(await page.locator('.design-item').count(), 2)
  await page.locator('.design-item button[aria-pressed]').first().click()
  await page.locator('.workspace-bottom-nav').getByRole('button', { name: 'Layers', exact: true }).click()
  await page.getByRole('button', { name: 'Shape & effects', exact: true }).click()
  assert.equal(await page.getByLabel('Shape', { exact: true }).inputValue(), 'heart')
  assert.equal(await page.getByLabel('Visual effect', { exact: true }).inputValue(), 'glow')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: join(output, 'effects-phone.png') })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.getByRole('button', { name: 'Close Shape & effects', exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page
    .getByRole('navigation', { name: 'Add to project' })
    .getByRole('button', { name: 'Elements', exact: true })
    .click()
  await page.getByRole('button', { name: 'arch frame', exact: true }).click()
  await page.screenshot({ path: join(output, 'frames.png') })
  await page
    .getByRole('navigation', { name: 'Add to project' })
    .getByRole('button', { name: 'Text', exact: true })
    .click()
  await page.getByRole('button', { name: 'Plain text', exact: false }).click()
  await page.getByRole('button', { name: 'Shape & effects', exact: true }).click()
  await page.getByLabel('Visual effect', { exact: true }).selectOption('shadow')
  await page.getByLabel('Stretch height %', { exact: true }).fill('140')
  await page.getByLabel('Stretch height %', { exact: true }).press('Enter')
  await page.getByRole('switch', { name: 'Flip horizontally', exact: true }).click()
  assert.equal(
    await page
      .getByRole('switch', { name: 'Flip horizontally', exact: true })
      .getAttribute('aria-checked'),
    'true',
  )
  await page.screenshot({ path: join(output, 'text-effects.png') })
  await page.setViewportSize({ width: 320, height: 568 })
  const targets = await page.locator('.selection-corner:visible').evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect()
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
    }),
  )
  for (let i = 0; i < targets.length; i++) {
    const a = targets[i]
    assert(a.width >= 44 && a.height >= 44)
    for (const b of targets.slice(i + 1))
      assert(
        a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y,
        'Small selection handles overlap',
      )
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Close Shape & effects', exact: true }).click()
  const pixels = await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 120
    c.height = 80
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fb7185'
    ctx.fillRect(0, 0, 60, 80)
    ctx.fillStyle = '#7c3aed'
    ctx.fillRect(60, 0, 60, 80)
    const blob = await new Promise<Blob>((resolve) => c.toBlob((value) => resolve(value!)))
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page
    .getByLabel('Choose media files', { exact: true })
    .setInputFiles({ name: 'frame-test.png', mimeType: 'image/png', buffer: Buffer.from(pixels) })
  await page.getByRole('button', { name: 'Crop source', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Shape & effects', exact: true }).click()
  await page.getByLabel('Photo frame', { exact: true }).selectOption('heart')
  await page.getByLabel('Visual effect', { exact: true }).selectOption('sepia')
  await page.screenshot({ path: join(output, 'photo-frame.png') })
  await page.getByRole('button', { name: 'Export frame', exact: true }).click()
  await page.locator('a[download]').first().waitFor({ timeout: 30000 })
  assert.deepEqual(errors, [])
  console.log(
    'PASS shape gallery, effects, text stretching, flips, photo frames, small selection handles, lock, duplication, reload, responsive layout and PNG export. ' +
      output,
  )
} finally {
  await browser.close()
}
