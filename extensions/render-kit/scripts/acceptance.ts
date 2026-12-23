import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { review } from '../src/review.ts'
import { readPlan, probe } from '../src/media.ts'
import { parseCues } from '../src/subtitles.ts'
const root = await mkdtemp(join(tmpdir(), 'arlo-qa-'))
const plan = await readPlan('demo/Afterglow.render.json')
const app = await review(plan, 'demo')
const browser = await chromium
  .launch(
    process.env.ARLO_BROWSER
      ? { executablePath: process.env.ARLO_BROWSER }
      : process.platform === 'win32'
        ? { channel: 'msedge' }
        : { channel: 'chrome' },
  )
  .catch(async (e) => {
    await app.close()
    throw e
  })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) errors.push(msg.text())
})
page.setDefaultTimeout(20000)
const button = (name: string) => page.getByRole('button', { name, exact: true })
const click = (name: string) => button(name).click()
const save = async (fn: () => Promise<unknown>) => {
  const event = page.waitForEvent('download')
  await fn()
  const item = await event,
    path = join(root, item.suggestedFilename())
  await item.saveAs(path)
  return path
}
async function snap(label: string) {
  if (!process.env.ARLO_SCREENSHOTS) return
  await mkdir(process.env.ARLO_SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: join(process.env.ARLO_SCREENSHOTS, label + '.png') })
}
try {
  const url = new URL(app.url)
  assert.equal((await fetch(url.origin + '/plan')).status, 403)
  assert.equal((await fetch(app.url + 'source/other.mp4')).status, 404)
  const source = await fetch(app.url + 'source/' + encodeURIComponent(plan.clips[0].src!), {
    headers: { Range: 'bytes=0-31' },
  })
  assert.equal(source.status, 206)
  assert.equal(source.headers.get('content-type'), 'video/mp4')
  assert.equal((await source.arrayBuffer()).byteLength, 32)
  const post = (origin: string, p: unknown) =>
    fetch(app.url + 'render', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ plan: p, settings: {} }),
    })
  assert.equal((await post('https://other.invalid', plan)).status, 403)
  assert.equal(
    (
      await post(url.origin, {
        ...plan,
        clips: plan.clips.with(0, { ...plan.clips[0], src: 'other.mp4' }),
      })
    ).status,
    403,
  )
  console.log('PASS session, origin and allowed media checks')
  await page.goto(app.url)
  assert.match(await page.title(), /Arlo Studio/)
  await page.waitForFunction(() => {
    const v = document.querySelector('video')
    return v && v.readyState >= 2 && !v.seeking && v.currentTime > 0.9
  })
  await page.evaluate(() => document.fonts.ready)
  await snap('Arlo-Studio-Review')
  await click('Play')
  await page.waitForFunction(() => document.querySelector('video')!.currentTime > 1.25)
  await click('Pause')
  const at = await page.locator('video').evaluate((v) => (v as HTMLVideoElement).currentTime)
  await click('Next frame')
  assert.ok(
    (await page.locator('video').evaluate((v) => (v as HTMLVideoElement).currentTime)) > at - 0.005,
  )
  await click('Previous frame')
  await click('Safe areas')
  assert.equal(await page.locator('.ar-guides').count(), 1)
  await click('Safe areas')
  const bar = page.getByRole('slider', { name: 'Playhead' })
  const box = (await bar.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.5, box.y + 15)
  assert.ok(Math.abs(Number(await bar.getAttribute('aria-valuenow')) - 126) <= 1)
  await page.keyboard.press('ArrowLeft')
  assert.equal(Number(await bar.getAttribute('aria-valuenow')), 125)
  const grip = page.locator('.ar-grip'),
    bounds = (await grip.boundingBox())!
  await page.mouse.move(bounds.x + 3, 220)
  await page.mouse.down()
  await page.mouse.move(bounds.x - 50, 220)
  await page.mouse.up()
  assert.ok((await page.locator('aside').boundingBox())!.width > 390)
  await grip.dblclick()
  console.log('PASS preview, playback, transport, timeline, frame step, safe areas and resizing')
  await click('Captions')
  const cue = page.getByRole('textbox', { name: 'Cue 2' })
  await cue.fill('The sky.')
  await click('Undo')
  assert.equal(await cue.inputValue(), plan.captions[1].text)
  await click('Redo')
  assert.equal(await cue.inputValue(), 'The sky.')
  await page.getByRole('button', { name: 'Split at playhead' }).nth(1).click()
  assert.equal(await page.locator('.ar-cue').count(), 4)
  await page.getByRole('button', { name: 'Merge with next' }).nth(1).click()
  assert.equal(await page.locator('.ar-cue').count(), 3)
  const srt = await save(() => click('Save SRT'))
  assert.equal(parseCues(await readFile(srt, 'utf8'), plan.rate)[1].text, 'The sky.')
  await page.locator('input[accept=".srt,.vtt"]').setInputFiles('demo/captions.srt')
  await page.waitForFunction(() =>
    document.querySelectorAll('textarea')[1]?.value.startsWith('The water'),
  )
  await click('Layers')
  await page.locator('.edit-block.video').first().click()
  await click('Split clip')
  assert.equal(await page.locator('.ar-shot').count(), 4)
  await click('Undo')
  assert.equal(await page.locator('.ar-shot').count(), 3)
  await page.locator('select').first().selectOption('Opening title')
  await page.getByLabel('Title text').fill('EVENING')
  await click('Add key')
  const copy = await readPlan(await save(() => click('Save plan')))
  assert.equal(copy.clips[3].text, 'EVENING')
  assert.equal(copy.clips[3].keys.at(-1)?.property, 'x')
  await click('Update preview')
  await button('Refresh').waitFor()
  await page.waitForFunction(() => document.querySelector('video')!.readyState >= 2)
  console.log(
    'PASS cue editing, split and merge, SRT round trip, undo/redo, layer and key edits, JSON reopen and refresh',
  )
  await click('Output')
  await click('Export')
  await click('Cancel')
  await button('Cancel').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('a[download]').count(), 0)
  await page.getByLabel('Format', { exact: true }).selectOption('png')
  await click('Export frame')
  const link = page.locator('a[download]')
  await link.waitFor()
  const png = await probe(await save(() => link.click()))
  assert.equal(png.v?.codec_name, 'png')
  assert.equal(png.width, 1920)
  await page.getByLabel('Format', { exact: true }).selectOption('mp4')
  await page.getByLabel('Resolution').selectOption('0.25')
  await page.getByLabel('Last frame (included)').fill('23')
  await page.getByLabel('Last frame (included)').press('Enter')
  await click('Export')
  await link.waitFor()
  const movie = await probe(await save(() => link.click()), undefined, true)
  assert.equal(movie.v?.codec_name, 'h264')
  assert.equal(movie.a?.codec_name, 'aac')
  assert.equal(movie.width, 480)
  assert.equal(movie.v?.nb_read_frames, '24')
  console.log('PASS cancel, verified PNG, selected 24-frame MP4 download and decode')
  for (const [width, height] of [
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow at ' + width,
    )
    assert.ok(await button('Export').isVisible())
  }
  assert.deepEqual(errors, [])
  console.log('PASS 1366, 1440, 1920 and compact widths. No console warnings or errors.')
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(0, 1500), errors)
  await snap('failure')
  throw e
} finally {
  await browser.close()
  await app.close()
  await rm(root, { recursive: true, force: true, maxRetries: 4 })
}
