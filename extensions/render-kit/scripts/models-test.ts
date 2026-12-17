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
  await click('Projects')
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
  assert.deepEqual(methods, [])
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-750))
  throw e
} finally {
  await b.close()
  server.httpServer.close()
}
