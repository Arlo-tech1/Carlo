import { login } from './browser-login.ts'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
const root = process.env.ARLO_MODELS
const voice = process.env.ARLO_VOICE
if (!voice) throw Error('Set ARLO_VOICE to a sample with spoken English.')
const server = await preview({
  root: 'ui',
  mode: 'web',
  preview: { host: '127.0.0.1', port: 4293, strictPort: true },
})
const b = await chromium.launch({ executablePath: process.env.ARLO_BROWSER })
const page = await b.newPage({ viewport: { width: 1400, height: 900 } })
const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
page.on('pageerror', (e) => console.log('error', e.message))
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 180))
})
const methods: string[] = []
page.on('request', (req) => {
  if (!['GET', 'HEAD'].includes(req.method())) methods.push(req.method())
  if (req.url().startsWith('https:')) console.log(new URL(req.url()).pathname.slice(0, 124))
})
if (root)
  await page.route('https://huggingface.co/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/').slice(1)
    if (path[2] !== 'resolve' || !path.every((v) => /^[a-zA-Z0-9_.-]+$/.test(v) && v !== '..'))
      return route.abort()
    const file = join(root, path[0], path[1], ...path.slice(4))
    const body = await readFile(file).catch(() => null)
    await route.fulfill({
      status: body ? 200 : 404,
      body: body ?? '',
      contentType: file.endsWith('json') ? 'application/json' : 'application/octet-stream',
      headers: { 'access-control-allow-origin': '*' },
    })
  })
page.setDefaultTimeout(12000)
try {
  await page.goto('http://127.0.0.1:4293/')
  await login(page)
  const plan = async () => {
    const [file] = await Promise.all([page.waitForEvent('download'), click('Save plan')])
    return JSON.parse(await readFile(await file.path(), 'utf8')) as import('../src/plan.ts').Plan
  }
  await click('Carlo')
  await page.getByLabel('Editing request').fill('Make the scene look like a chilly night under the stars')
  await page.getByLabel(/Flexible phrasing/).check()
  await click('Plan edit')
  await page.getByText(/Closest match from/).waitFor({ timeout: 65000 })
  assert.deepEqual(await page.locator('.carlo-list b').allInnerTexts(), ['Blue hour colour grade'])
  console.log('PASS real semantic inference', await page.locator('.carlo-list b').allInnerTexts())
  await click('Back')
  await page
    .getByLabel('Editing request')
    .fill('Give this a cinematic look, add soft dissolves and highlight each word')
  await click('Plan edit')
  assert.equal(await page.locator('.carlo-list input:checked').count(), 3)
  await page.getByLabel(/Dissolve entrances/).uncheck()
  if (process.env.ARLO_SCREENSHOT)
    await page.screenshot({ path: process.env.ARLO_SCREENSHOT + '-assistant.png' })
  await click('Apply edits')
  const after = await plan()
  assert.ok(after.highlight && after.clips[0].grade && !after.clips[4].grade)
  assert.equal(after.clips[0].transition, 'cut')
  await click('Undo')
  const before = await plan()
  assert.ok(!before.highlight && !before.clips[0].grade)
  console.log('PASS assistant review, exclusion, apply and one-step undo')
  await click('Design mode')
  await page.getByRole('button', { name: 'Export frame', exact: true }).waitFor()
  await click('Undo')
  await page.getByRole('button', { name: 'Export', exact: true }).waitFor()
  await page.setViewportSize({ width: 375, height: 812 })
  await click('Carlo')
  await click('Travel film')
  await click('Plan edit')
  assert.equal(await page.locator('.carlo-list input:checked').count(), 3)
  assert.ok((await page.locator('.carlo-list').innerText()).includes('Slow push-in'))
  if (process.env.ARLO_SCREENSHOT)
    await page.screenshot({ path: process.env.ARLO_SCREENSHOT + '-mobile.png' })
  await click('Close Carlo')
  await page.setViewportSize({ width: 1400, height: 900 })
  await click('Projects')
  if (!process.env.SKIP_SPEECH) {
    await page.getByPlaceholder('Untitled').fill('Story')
    await click('Create project')
    const [file] = await Promise.all([page.waitForEvent('filechooser'), click('Import media')])
    await file.setFiles(voice)
    await page.locator('.edit-block.video').waitFor()
    await click('Captions')
    await page.getByText('Auto captions', { exact: true }).click()
    await click('Transcribe clip')
    await page
      .locator('.ar-notice,button:has-text("Replace captions in clip")')
      .first()
      .waitFor({ timeout: 120000 })
    await click('Replace captions in clip')
    const words = await page.locator('.cue-block').allInnerTexts()
    assert.ok(words.length)
    console.log('PASS real Whisper speech inference', words.length)
    await click('Undo')
    assert.equal(await page.locator('.cue-block').count(), 0)
    await click('Carlo')
    await click('Spoken word')
    await click('Plan edit')
    await page.locator('.carlo-transcript').waitFor({ timeout: 120000 })
    const approve = page.getByLabel(/Timed English captions/)
    const mark = page.getByLabel(/Word highlights/)
    assert.ok(await mark.isChecked())
    await approve.uncheck()
    assert.ok(await mark.isDisabled())
    await approve.check()
    assert.ok(await mark.isChecked())
    await click('Apply edits')
    const spoken = await plan()
    assert.ok(spoken.captions.some((q) => q.beats?.length) && spoken.highlight && spoken.clips[0].grade)
    assert.equal(spoken.clips[0].transition, 'dissolve')
    console.log('PASS end-to-end spoken edit with word timing, grading, transitions and highlights')
    await click('Projects')
  }
  await page.getByText('Start from a design template').click()
  await page.getByRole('button', { name: /Quote card/ }).click()
  await page.locator('.design-rail').waitFor()
  await click('Select layer Headline')
  await page
    .getByLabel('Font file')
    .setInputFiles('node_modules/@fontsource/inter/files/inter-latin-700-normal.woff2')
  await page.waitForFunction(() =>
    document.querySelector<HTMLSelectElement>('[aria-label=Typeface]')?.value.startsWith('Arlo'),
  )
  await page.getByText('Motion presets').click()
  await click('Save motion preset')
  await click('Triangle')
  await page.getByLabel('Blend mode').selectOption('multiply')
  await page.getByRole('switch', { name: 'Transparent PNG' }).click()
  if (process.env.ARLO_SCREENSHOT)
    await page.screenshot({ path: process.env.ARLO_SCREENSHOT + '-design.png' })
  await click('Export frame')
  const alpha = await page.locator('a[download]').evaluate(async (a) => {
    const stream = await fetch((a as HTMLAnchorElement).href)
    const img = await createImageBitmap(await stream.blob())
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return [img.width, img.height, ctx.getImageData(0, 0, 1, 1).data[3]]
  })
  assert.deepEqual(alpha, [1080, 1080, 0])
  console.log('PASS design template, imported font, saved preset, shape and transparent export')
  await click('Dismiss export')
  const [photo] = await Promise.all([page.waitForEvent('filechooser'), click('Import media')])
  await photo.setFiles(process.env.ARLO_PORTRAIT || 'demo/orbit.png')
  await page.getByLabel('Mask', { exact: true }).selectOption('circle')
  await page.getByText('Portrait cutout').click()
  await click('Remove background')
  await page.locator('.ar-notice,.cutout-preview').first().waitFor({ timeout: 65000 })
  if (process.env.ARLO_PORTRAIT) {
    const regions = await page.locator('.cutout-preview').evaluate(async (target) => {
      const img = target as HTMLImageElement
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 100
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, 100, 100)
      const data = ctx.getImageData(0, 0, 100, 100).data
      let clear = 0,
        solid = 0
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 30) clear++
        if (data[i] > 225) solid++
      }
      return { clear, solid }
    })
    console.log('Portrait alpha test', regions)
    assert.ok(regions.clear > 100 && regions.solid > 100)
  }
  await click('Apply cutout')
  await page.locator('.cutout-preview').waitFor({ state: 'hidden' })
  console.log('PASS MODNet inference and applying image output')
  assert.deepEqual(methods, [])
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-750))
  throw e
} finally {
  await b.close()
  server.httpServer.close()
}
