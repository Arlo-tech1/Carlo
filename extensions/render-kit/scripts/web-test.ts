import { login } from './browser-login.ts'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { stat, mkdtemp, rm, readFile } from 'node:fs/promises'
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
  if (req.method() !== 'GET' && new URL(req.url()).pathname !== '/api/auth')
    errors.push(req.method() + ' ' + req.url())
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
  await login(page)
  assert.match(await page.title(), /studio/i)
  assert.equal(new URL(page.url()).pathname, '/')
  assert.equal(await page.locator('vite-error-overlay').count(), 0)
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
  // Start with a timed cue, then exercise corrections through the editor.
  await page.evaluate(async () => {
    await new Promise<void>((ok, fail) => {
      const req = indexedDB.open('arlo-studio')
      req.onsuccess = () => {
        const tx = req.result.transaction('files', 'readwrite')
        const files = tx.objectStore('files')
        const draft = files.get('plan/sample')
        draft.onsuccess = () => {
          const plan = draft.result
          plan.highlight = true
          plan.captions[0].text = 'One two three'
          plan.captions[0].beats = [0, 0.3, 0.7]
          files.put(plan, 'plan/sample')
        }
        tx.oncomplete = () => ok()
        tx.onabort = () => fail(tx.error)
      }
    })
  })
  await page.reload()
  await click('Captions')
  const cue = page.locator('.ar-cue').first()
  await cue.getByText(/Speech timing/).waitFor()
  await page.getByLabel('Cue 1', { exact: true }).fill('One new three')
  await cue.getByText(/Speech timing/).waitFor()
  await page.getByLabel('Cue 1', { exact: true }).fill('One new three four')
  await cue.getByText('Even word spacing', { exact: true }).waitFor()
  await page.getByText('Saved on device', { exact: true }).waitFor()
  await page.reload()
  await click('Captions')
  await page.locator('.ar-cue').first().getByText('Even word spacing', { exact: true }).waitFor()
  await page.getByRole('switch', { name: 'Append imports after last caption' }).click()
  const cueCount = await page.locator('.ar-cue').count()
  const [subtitles] = await Promise.all([page.waitForEvent('filechooser'), click('Import SRT or VTT')])
  await subtitles.setFiles({
    name: 'extra.srt',
    mimeType: 'text/plain',
    buffer: Buffer.from('1\n00:00:00,000 --> 00:00:00,200\nAppended line\n'),
  })
  await page.getByLabel('Cue ' + (cueCount + 1), { exact: true }).waitFor()
  assert.equal(await page.getByLabel('Cue 1', { exact: true }).inputValue(), 'One new three four')
  await click('Projects')
  await page.getByPlaceholder('Untitled').fill('My film')
  await click('Create project')
  await page.locator('header b').getByText('My film').waitFor()
  await page.getByLabel('Text alignment').selectOption('left')
  await page.getByLabel('Line height', { exact: true }).fill('1.5')
  await page.getByLabel('Line height', { exact: true }).press('Enter')
  await page.getByText('Motion presets', { exact: true }).click()
  await page.getByLabel('Motion preset name').fill('Social title')
  await click('Save motion preset')
  const [presetDownload] = await Promise.all([page.waitForEvent('download'), click('Export presets')])
  const presetFile = join(root, 'presets.json')
  await presetDownload.saveAs(presetFile)
  assert.equal(JSON.parse(await readFile(presetFile, 'utf8'))[0].name, 'Social title')
  await page
    .locator('.tool-options')
    .filter({ hasText: 'Motion presets' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await page.getByLabel('Motion preset file').setInputFiles(presetFile)
  await page.getByRole('button', { name: /^Social title ·/ }).waitFor()
  await page.getByLabel('Motion preset file').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('[{"animation":"wrong"}]'),
  })
  await page.getByRole('alert').getByText('Choose a valid Carlo motion preset library.').waitFor()
  await click('Dismiss')
  console.log('Caption timing corrections, subtitle append, typography and preset transfer passed')
  await click('Draft preview')
  assert.equal(
    await page.locator('.ar-picture canvas').evaluate((c) => (c as HTMLCanvasElement).width),
    600,
  )
  await click('Draft preview')
  await page.getByLabel('Layer name', { exact: true }).fill('Recovered title')
  await page.getByLabel('Layer name', { exact: true }).press('Enter')
  await page.getByText('Saved on device', { exact: true }).waitFor()
  await click('Projects')
  await page.getByText('Recover an earlier edit', { exact: true }).click()
  await page.locator('details[open] button').filter({ hasText: 'My film' }).click()
  await page.locator('header b').getByText('My film (recovered)').waitFor()
  assert.equal(await page.getByLabel('Layer name', { exact: true }).inputValue(), 'Starter title')
  await click('Projects')
  await page
    .locator('.project-list button')
    .filter({ has: page.getByText('My film', { exact: true }) })
    .click()
  await page.locator('header b').getByText('My film', { exact: true }).waitFor()
  assert.equal(await page.getByLabel('Layer name', { exact: true }).inputValue(), 'Recovered title')
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByPlaceholder('Untitled').fill('My film')
  await click('Create project')
  const [files] = await Promise.all([page.waitForEvent('filechooser'), click('Import media')])
  await files.setFiles([
    { name: 'sky-1.mp4', mimeType: 'video/mp4', buffer: await readFile('demo/sky-1.mp4') },
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
    { name: 'score.wav', mimeType: 'audio/wav', buffer: await readFile('demo/score.wav') },
    { name: 'orbit.png', mimeType: 'image/png', buffer: await readFile('demo/orbit.png') },
  ])
  await page
    .getByRole('alert')
    .getByText(/Imported 3 of 4/)
    .waitFor()
  await click('Dismiss')
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 3)
  await page.getByText('Your imported files are saved in this browser. Keep a portable backup.').waitFor()
  await page.getByText(/MB including media/).waitFor()
  await click('Remind me tomorrow')
  await page
    .locator('.library')
    .getByText(/1920 × 1080/)
    .first()
    .waitFor()
  await page.locator('.edit-block.video').click()
  await page.getByText('Crop source', { exact: true }).click()
  await page.getByLabel('Crop left %', { exact: true }).fill('25')
  await page.getByLabel('Crop left %', { exact: true }).press('Enter')
  await page.getByText('Saved on device', { exact: true }).waitFor()
  await page.reload()
  await page.getByText('Crop source', { exact: true }).click()
  assert.equal(await page.getByLabel('Crop left %', { exact: true }).inputValue(), '25')
  await click('Reset crop')
  await page.locator('.edit-block.video').click()
  await page.keyboard.press('s')
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 4)
  await page.getByText('Saved on device', { exact: true }).waitFor()
  await page.reload()
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 4)
  await click('Output')
  await page.getByLabel('Format', { exact: true }).selectOption('png')
  await click('Check export')
  await page.getByText('Media and fonts are ready for export.').waitFor()
  await click('Export frame')
  await save('still.png')
  await page.getByLabel('Format', { exact: true }).selectOption('webm')
  await page.getByLabel('Resolution', { exact: true }).selectOption('0.5')
  await page.getByLabel('Last frame (included)').fill('47')
  await page.getByLabel('Last frame (included)').press('Enter')
  await click('Export')
  await page.getByText('Export ready', { exact: true }).waitFor()
  const info = await probe(await save('clip.webm'))
  assert(info.v && info.a && info.width === 960)
  await page.getByRole('switch', { name: 'Encode every frame' }).click()
  await click('Export')
  await page.getByText('Export ready', { exact: true }).waitFor({ timeout: 60000 })
  const exactInfo = await probe(await save('frame-by-frame.webm'))
  const previousDownload = await page.locator('a[download]').getAttribute('href')
  await click('Export')
  await page.locator('.recording').getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByText('Export ready', { exact: true }).waitFor()
  assert.equal(await page.locator('a[download]').getAttribute('href'), previousDownload)
  assert(exactInfo.v && exactInfo.a && exactInfo.width === 960)
  assert.match(await page.locator('.ar-status').innerText(), /48 frames · 1\.60 s · Audio track/)
  await page.getByRole('switch', { name: 'Encode every frame' }).click()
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
  await page.getByRole('heading', { name: 'Start a project' }).waitFor()
  const [invalidBackup] = await Promise.all([page.waitForEvent('filechooser'), click('Restore backup')])
  await invalidBackup.setFiles({
    name: 'broken.arlo',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('oops'),
  })
  await page.locator('.carlo-home [role=alert]').waitFor()
  const [validBackup] = await Promise.all([page.waitForEvent('filechooser'), click('Restore backup')])
  await validBackup.setFiles(archive)
  await page.locator('header b').getByText('My film (restored)').waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.edit-block').length === 4)
  await click('Play')
  await page.waitForTimeout(450)
  await click('Pause')
  assert.equal(await page.locator('[role=alert]:visible').count(), 0)
  console.log('Full backup, invalid archive rejection and restore after clearing browser storage passed.')
  await page.setViewportSize({ width: 1366, height: 768 })
  await click('Projects')
  await page.getByText('Duplicate in another size', { exact: true }).click()
  await page.getByLabel('Copy dimensions').selectOption('1080x1350')
  await click('Create resized copy')
  await page.locator('header b').getByText('My film (restored) (1080 × 1350)').waitFor()
  await page.evaluate(async () => {
    await new Promise<void>((ok, fail) => {
      const req = indexedDB.open('arlo-studio')
      req.onsuccess = () => {
        const tx = req.result.transaction('files', 'readwrite'),
          files = tx.objectStore('files')
        const key = 'plan/' + localStorage.getItem('arlo-last')
        const draft = files.get(key)
        draft.onsuccess = () => {
          const plan = draft.result
          plan.clips[0].src = 'missing-source.mp4'
          plan.clips.push({
            id: 'Font check',
            kind: 'text',
            text: 'Check this font',
            start: 0,
            frames: 48,
            font: 'CarloMissingTestFont',
          })
          files.put(plan, key)
        }
        tx.oncomplete = () => ok()
        tx.onabort = () => fail(tx.error)
      }
    })
  })
  await page.reload()
  await click('Output')
  await click('Check export')
  await page
    .getByText(/Missing asset for/)
    .first()
    .waitFor()
  await page.getByText(/appears unavailable/).waitFor()
  await click('Export')
  await page
    .getByRole('alert')
    .getByText(/Missing asset for/)
    .waitFor()
  assert.equal(await page.getByText('Export ready', { exact: true }).count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Crop persistence, media details, backup reminder, export preflight and missing-font warning passed',
  )
  console.log('Four screen sizes passed, no media uploaded.')
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(0, 650))
  throw e
} finally {
  await browser.close()
  server?.httpServer.close()
  await rm(root, { recursive: true, force: true })
}
