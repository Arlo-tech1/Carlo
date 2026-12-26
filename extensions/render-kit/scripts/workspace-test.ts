import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath:
    process.env.ARLO_BROWSER || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const errors: string[] = []
page.on('pageerror', (error) => errors.push(error.message))
const output = join(tmpdir(), 'carlo-workspace-qa')
await mkdir(output, { recursive: true })
const base = process.env.ARLO_TEST_URL || 'http://127.0.0.1:4290/'
try {
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByRole('heading', { name: 'Start a project' }).waitFor()
  await page.screenshot({ path: join(output, 'home.png') })
  await page
    .locator('.ch-preset')
    .filter({ hasText: /^Design/ })
    .click()
  await page.getByRole('button', { name: 'Create project', exact: true }).click()
  await page.locator('.ar-picture canvas').waitFor()
  await page.screenshot({ path: join(output, 'nothing-selected.png') })
  await page
    .getByRole('navigation', { name: 'Add to project' })
    .getByRole('button', { name: 'Text', exact: true })
    .click()
  await page.getByRole('button', { name: 'Plain text', exact: false }).click()
  await page.getByRole('button', { name: 'Position', exact: true }).click()
  await page.getByLabel('Position X', { exact: true }).waitFor()
  const box = await page.getByRole('button', { name: /^Move layer / }).boundingBox()
  assert(box && box.height >= 44 && box.width >= 44)
  await page.mouse.move(box.x + 22, box.y + 22)
  await page.mouse.down()
  await page.mouse.move(box.x + 22, box.y - 54, { steps: 5 })
  await page.mouse.up()
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLInputElement>('input[aria-label="Position Y"]')?.value) < 48,
  )
  await page.screenshot({ path: join(output, 'text-selected.png') })
  const geometry = await page.evaluate(() => {
    const canvas = document.querySelector('.ar-picture')!.getBoundingClientRect()
    const toolbar = document.querySelector('.canvas-selection-bar')!.getBoundingClientRect()
    const panel = document.querySelector('.editor aside')!.getBoundingClientRect()
    return {
      canvas: {
        x: canvas.x,
        y: canvas.y,
        right: canvas.right,
        bottom: canvas.bottom,
        width: canvas.width,
        height: canvas.height,
      },
      toolbarBottom: toolbar.bottom,
      panelLeft: panel.left,
      width: innerWidth,
      bodyWidth: document.documentElement.scrollWidth,
    }
  })
  console.log('Desktop geometry', JSON.stringify(geometry))
  assert(geometry.canvas.y >= geometry.toolbarBottom - 1, 'Context toolbar overlaps canvas')
  assert(geometry.canvas.right <= geometry.panelLeft + 1, 'Panel overlaps canvas')
  assert(geometry.canvas.width > 100 && geometry.canvas.height > 100, 'Canvas must remain usable')
  assert(geometry.bodyWidth <= geometry.width, 'Horizontal overflow')
  await page.getByRole('button', { name: 'Close Position', exact: true }).click()
  await page.locator('.workspace-bottom-nav').getByLabel('Zoom canvas in').click()
  assert.equal(await page.getByLabel('Canvas zoom', { exact: true }).inputValue(), '1.25')
  await page.getByRole('button', { name: 'Fit canvas', exact: true }).click()
  assert.equal(await page.getByLabel('Canvas zoom', { exact: true }).inputValue(), '1')
  await page.getByRole('button', { name: 'Add page', exact: true }).click()
  assert.equal(await page.locator('.page-choice').count(), 2)
  await page.locator('.page-options summary').click()
  await page.getByRole('button', { name: 'Duplicate page', exact: true }).click()
  assert.equal(await page.locator('.page-choice').count(), 3)
  await page.getByRole('button', { name: 'Delete page', exact: true }).click()
  assert.equal(await page.locator('.page-choice').count(), 2)
  await page.locator('.workspace-header').getByRole('button', { name: 'Undo', exact: true }).click()
  assert.equal(await page.locator('.page-choice').count(), 3)
  await page.waitForFunction(() =>
    document.querySelector('.draft-status')?.textContent?.includes('Saved on device'),
  )
  await page.reload()
  await page.locator('.page-choice').nth(2).waitFor()
  assert.equal(await page.locator('.page-choice').count(), 3)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const archive = await download
  assert(archive.suggestedFilename().endsWith('.arlo'))
  const archivePath = join(output, 'project.arlo')
  await archive.saveAs(archivePath)
  await page.getByRole('button', { name: 'Dismiss message', exact: true }).click()
  await page.getByRole('button', { name: 'Search features', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search features', exact: true }).fill('brand')
  await page
    .locator('.feature-results')
    .getByRole('button', { name: /^Brand kit/ })
    .click()
  await page.locator('aside summary').filter({ hasText: 'Brand kit' }).waitFor()
  await page.getByRole('button', { name: 'Close Brand kit', exact: true }).click()
  await page.locator('.page-choice').first().click()
  await page
    .getByRole('navigation', { name: 'Add to project' })
    .getByRole('button', { name: 'Media', exact: true })
    .click()
  await page.screenshot({ path: join(output, 'side-panel.png') })
  await page.getByRole('button', { name: 'Close media', exact: true }).first().click()
  for (const [width, height] of [
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await page
      .getByRole('navigation', { name: 'Add to project' })
      .getByRole('button', { name: 'Text', exact: true })
      .click()
    await page.screenshot({ path: join(output, `panel-${width}.png`) })
    const metrics = await page.evaluate(() => {
      const canvas = document.querySelector('.ar-picture')!.getBoundingClientRect()
      const panel = document.querySelector('.library')!.getBoundingClientRect()
      return {
        width: innerWidth,
        bodyWidth: document.documentElement.scrollWidth,
        canvas: { top: canvas.top, right: canvas.right, bottom: canvas.bottom, height: canvas.height },
        panel: { left: panel.left, top: panel.top },
      }
    })
    console.log('Responsive geometry', width, JSON.stringify(metrics))
    assert(metrics.bodyWidth <= width, 'Page overflow at ' + width)
    assert(
      await page
        .locator('.workspace-header')
        .getByRole('button', { name: 'Undo', exact: true })
        .isVisible(),
      'Undo hidden at ' + width,
    )
    assert(await page.locator('.draft-status').isVisible(), 'Save status hidden at ' + width)
    assert(metrics.canvas.height >= 60, 'Canvas disappeared at ' + width)
    if (width < 768) assert(metrics.canvas.bottom <= metrics.panel.top + 1, 'Sheet covers canvas')
    await page.getByRole('button', { name: 'Close media', exact: true }).first().click()
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Add page', exact: true }).click()
  const image = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 120
    canvas.height = 80
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#087d70'
    ctx.fillRect(0, 0, 120, 80)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!)))
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page
    .getByLabel('Choose media files', { exact: true })
    .setInputFiles({ name: 'test-photo.png', mimeType: 'image/png', buffer: Buffer.from(image) })
  await page.getByRole('button', { name: 'Crop source', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Crop source', exact: true }).click()
  await page.getByLabel('Crop left %', { exact: true }).waitFor()
  await page.screenshot({ path: join(output, 'image-selected.png') })
  await page.getByRole('button', { name: 'Close Crop source', exact: true }).click()
  await page.locator('.page-choice').first().click()
  await page.waitForFunction(() =>
    document.querySelector('.draft-status')?.textContent?.includes('Saved on device'),
  )
  const portableDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await (await portableDownload).saveAs(archivePath)
  const bytes = Array.from(await readFile(archivePath))
  const restored = await page.evaluate(async (bytes) => {
    const modulePath = '/browserStorage.ts'
    const storage = await import(/* @vite-ignore */ modulePath)
    const restored = await storage.restore(new File([new Uint8Array(bytes)], 'portable.arlo'))
    const images = restored.plan.pages.flatMap(
      (page: { canvas: { clips: { src?: string; kind: string }[] } }) =>
        page.canvas.clips.filter((clip) => clip.kind === 'image'),
    )
    const urls = await Promise.all(images.map((clip: { src: string }) => storage.address(clip.src)))
    const sizes = await Promise.all(
      urls.map(async (url: string) => (await (await fetch(url)).blob()).size),
    )
    return { pages: restored.plan.pages.length, images: images.length, sizes }
  }, bytes)
  assert.equal(restored.pages, 4)
  assert.equal(restored.images, 1, 'Media from an inactive page survives sharing')
  assert.deepEqual(restored.sizes, [image.length])
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: () => Promise.reject(new DOMException('Cancelled', 'AbortError')),
    })
  })
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByText('Sharing cancelled', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Dismiss message', exact: true }).click()
  await page.locator('.workspace-header').getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Output', exact: true }).first().click()
  await page.getByRole('button', { name: 'Export all pages (PNG)', exact: true }).click()
  await page.locator('[aria-label="Batch export"] a').nth(3).waitFor({ timeout: 30000 })
  assert.equal(await page.locator('[aria-label="Batch export"] a').count(), 4)
  await page.getByRole('button', { name: 'Close Output', exact: true }).click()
  await page.locator('.workspace-header').getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Carlo', exact: true }).click()
  await page.getByRole('heading', { name: 'Carlo', exact: true }).waitFor()
  const utility = await page.evaluate(() => ({
    right: document.querySelector('.ar-picture')!.getBoundingClientRect().right,
    left: document.querySelector('.workspace-utility')!.getBoundingClientRect().left,
  }))
  assert(utility.right <= utility.left + 1, 'Carlo overlaps the canvas')
  await page.keyboard.press('Escape')
  await page.locator('.workspace-header').getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('heading', { name: 'Projects on this device', exact: true }).waitFor()
  assert.equal(await page.locator('.ar-picture').isVisible(), false, 'Projects is a separate screen')
  await page.getByRole('button', { name: 'Close projects', exact: true }).click()
  assert(await page.locator('.ar-picture').isVisible())
  assert.equal(
    await page
      .locator('.workspace-header [aria-controls=workspace-more]')
      .evaluate((node) => node === document.activeElement),
    true,
  )
  for (const kind of ['Video', 'Motion Graphics', 'Photo']) {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.workspace-header [aria-controls=workspace-more]').click()
    await page.getByRole('button', { name: 'Home', exact: true }).click()
    const search = page.getByRole('searchbox', { name: 'Search drafts' })
    await search.fill('nonexistent draft')
    assert.equal(await page.locator('.ch-drafts button').count(), 0)
    await search.fill('Editorial post')
    assert((await page.locator('.ch-drafts button').count()) > 0)
    await search.clear()
    await page
      .locator('.ch-preset')
      .filter({ hasText: new RegExp('^' + kind) })
      .click()
    await page.getByRole('button', { name: 'Create project', exact: true }).click()
    await page.locator('.ar-picture canvas').waitFor()
    const still = kind === 'Photo'
    assert.equal(await page.locator('.workspace-pages').isVisible(), still)
    assert.equal(await page.locator('.ar-timeline').isVisible(), !still)
    const rail = page.getByRole('navigation', { name: 'Add to project' })
    await rail.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Search assets' }).fill('plain')
    assert.equal(await page.locator('.library .tool-grid button').count(), 1)
    await page.locator('.library .tool-grid button').click()
    await page.getByRole('button', { name: 'More layer actions' }).click()
    await page.getByRole('group', { name: 'Layer actions', exact: true }).waitFor()
    assert.equal(await page.locator('.library').isVisible(), false)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Position', exact: true }).click()
    await page.getByLabel('Position X', { exact: true }).waitFor()
    for (const [width, height] of [
      [1440, 900],
      [844, 390],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height })
      await page.screenshot({ path: join(output, kind + '-' + width + '.png') })
      const layout = await page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const canvas = rect('.ar-picture'),
          panel = rect('.editor aside'),
          stage = rect('.ar-work')
        const toolbar = rect('.canvas-selection-bar'),
          bottom = rect('.workspace-bottom')
        const targets = [
          ...document.querySelectorAll(
            '.workspace-header button,.workspace-rail button,.canvas-selection-bar button',
          ),
        ]
          .filter((button) => {
            const r = button.getBoundingClientRect()
            return r.width > 0 && (r.width < 43.9 || r.height < 43.9)
          })
          .map((b) => b.getAttribute('aria-label') ?? b.textContent)
        return {
          targets,
          inside:
            canvas.top >= toolbar.bottom - 1 &&
            canvas.bottom <= Math.min(stage.bottom, bottom.top) + 1 &&
            (canvas.bottom <= panel.top + 1 || canvas.right <= panel.left + 1),
          height: canvas.height,
          panelWidth: panel.width,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }
      })
      console.log(kind, width, layout)
      assert(
        layout.inside && layout.height >= 48 && layout.panelWidth >= 230 && layout.overflow <= 0,
        kind + ' canvas or panel clipped at ' + width,
      )
      assert.deepEqual(layout.targets, [], kind + ' toolbar targets at ' + width)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Browse and import fonts' }).click()
    await page.locator('.font-library').waitFor()
    assert.equal(await page.locator('.editor aside').isVisible(), false)
    await page.keyboard.press('Escape')
    await page.locator('.workspace-bottom-nav').getByRole('button', { name: 'Captions' }).click()
    await page.getByRole('button', { name: 'Close Captions' }).click()
    await page.locator('.workspace-bottom-nav').getByRole('button', { name: 'Animate' }).click()
    await page.getByRole('button', { name: 'Close Keyframes' }).click()
    if (kind === 'Video') {
      await page.getByRole('button', { name: 'Play', exact: true }).click()
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await page.locator('.workspace-bottom-nav').getByRole('button', { name: 'Beat markers' }).click()
      await page.getByRole('button', { name: 'Add marker at playhead' }).click()
      await page.locator('.timeline-beat').first().waitFor()
      await page.getByRole('button', { name: 'Close Beat markers' }).click()
    }
  }
  assert.deepEqual(errors, [], 'Browser runtime errors')
  console.log(
    'PASS creation, contextual panel geometry, pages, undo, persistence, portable Share, feature search and responsive panels',
  )
  console.log('Screenshots: ' + output)
} finally {
  await browser.close()
}
