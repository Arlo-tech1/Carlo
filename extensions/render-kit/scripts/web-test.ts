import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { stat, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { probe } from '../src/media.ts'
const server = process.env.ARLO_URL
  ? undefined
  : await preview({
      root: 'ui',
      mode: 'web',
      preview: { port: 4279, strictPort: true, host: '127.0.0.1' },
    })
const browser = await chromium.launch({ executablePath: process.env.ARLO_BROWSER })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors: string[] = []
const root = await mkdtemp(join(tmpdir(), 'arlo-web-'))
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (req) => {
  if (req.method() !== 'GET') errors.push(req.method() + ' ' + req.url())
})
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.setDefaultTimeout(11000)
const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
const frame = async () =>
  Number(await page.getByRole('slider', { name: 'Playhead' }).getAttribute('aria-valuenow'))
const save = async (name: string) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('a[download]').click(),
  ])
  const file = join(root, name)
  await download.saveAs(file)
  assert((await stat(file)).size > 2000)
  return file
}
try {
  await page.goto(process.env.ARLO_URL || 'http://127.0.0.1:4279/')
  await page.waitForSelector('.ar-picture canvas')
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>('.ar-picture canvas')!
    return c.getContext('2d')!.getImageData(c.width / 2, c.height / 3, 1, 1).data[0] > 80
  })
  if (process.env.ARLO_SCREENSHOT) await page.screenshot({ path: process.env.ARLO_SCREENSHOT })
  const start = await frame()
  await click('Play')
  await page.waitForTimeout(1000)
  await click('Pause')
  assert((await frame()) > start)
  await click('Captions')
  await page.locator('textarea').first().fill('Edited on device')
  await page.getByText('Saved on device', { exact: true }).waitFor()
  await page.reload()
  await click('Captions')
  assert.equal(await page.locator('textarea').first().inputValue(), 'Edited on device')
  await click('Projects')
  await page.getByPlaceholder('Untitled').fill('My film')
  await click('Create project')
  await page.locator('header b').getByText('My film').waitFor()
  const [files] = await Promise.all([page.waitForEvent('filechooser'), click('Import media')])
  await files.setFiles(['demo/sky-1.mp4', 'demo/score.wav', 'demo/orbit.png'])
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 3)
  await page.locator('.edit-block.video').click()
  await page.keyboard.press('s')
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 4)
  await page.getByText('Saved on device', { exact: true }).waitFor()
  await page.reload()
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 4)
  await click('Output')
  await page.getByLabel('Format', { exact: true }).selectOption('png')
  await click('Export frame')
  await save('still.png')
  await page.getByLabel('Format', { exact: true }).selectOption('webm')
  await page.getByLabel('Resolution', { exact: true }).selectOption('0.5')
  await page.getByLabel('Out · excl.').fill('48')
  await page.getByLabel('Out · excl.').press('Enter')
  await click('Export')
  await page.getByText('Export ready', { exact: true }).waitFor()
  const info = await probe(await save('clip.webm'))
  assert(info.v && info.a && info.width === 960)
  if (await page.locator('option[value="mp4"]').count()) {
    await page.getByLabel('Format', { exact: true }).selectOption('mp4')
    await click('Export')
    await page.getByText('Export ready', { exact: true }).waitFor()
    const mp4 = await probe(await save('clip.mp4'))
    assert(mp4.v && mp4.a && mp4.width === 960)
    console.log('MP4 export with audio passed')
  }
  console.log(
    'Video and audio, PNG capture, local drafts, media recovery, caption edits, playback and split passed',
  )
  for (const width of [1366, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow at ' + width,
    )
    const size = await page.locator('.ar-picture canvas').boundingBox()
    assert(size && size.width > 100 && size.height > 100, 'Missing canvas at ' + width)
    if (width === 390 && process.env.ARLO_SCREENSHOT)
      await page.screenshot({ path: process.env.ARLO_SCREENSHOT + '-phone.png' })
  }
  await click('Projects')
  const [file] = await Promise.all([page.waitForEvent('download'), click('Back up project')])
  const archive = join(root, 'test.arlo')
  await file.saveAs(archive)
  await page.evaluate(async () => {
    localStorage.clear()
    await new Promise<void>((ok, fail) => {
      const req = indexedDB.open('arlo-studio')
      req.onsuccess = () => {
        const tx = req.result.transaction('files', 'readwrite')
        tx.objectStore('files').clear()
        tx.oncomplete = () => ok()
        tx.onabort = () => fail(tx.error)
      }
    })
  })
  await page.reload()
  await click('Projects')
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'broken.arlo',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('oops'),
  })
  await page.locator('dialog [role=alert]').waitFor()
  await page.locator('dialog input[type=file]').setInputFiles(archive)
  await page.locator('header b').getByText('My film (restored)').waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 4)
  await click('Play')
  await page.waitForTimeout(450)
  await click('Pause')
  assert.equal(await page.locator('[role=alert]:visible').count(), 0)
  console.log('Full backup, invalid archive rejection and restore after clearing browser storage passed.')
  assert.deepEqual(errors, [])
  console.log('Four screen sizes passed, no media uploaded.')
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(0, 650))
  throw e
} finally {
  await browser.close()
  server?.httpServer.close()
  await rm(root, { recursive: true, force: true })
}
