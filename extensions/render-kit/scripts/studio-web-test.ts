import { login } from './browser-login.ts'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root = await mkdtemp(join(tmpdir(), 'studio-web-'))
const app = await preview({
  root: 'ui',
  mode: 'web',
  preview: { host: '127.0.0.1', port: 4292, strictPort: true },
})
const b = await chromium.launch({ executablePath: process.env.ARLO_BROWSER })
const page = await b.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7000)
const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
const el = (s: string) => page.locator(s)
try {
  await page.goto('http://127.0.0.1:4292/')
  await login(page)
  await page.getByText('Colour grade', { exact: true }).click()
  const colour = () => {
    const c = document.querySelector<HTMLCanvasElement>('.ar-picture canvas')!,
      d = c.getContext('2d')!.getImageData(300, 300, 1, 1).data
    return Math.abs(d[0] - d[2])
  }
  await page.waitForFunction(colour)
  await click('Mono')
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>('.ar-picture canvas')!,
      d = c.getContext('2d')!.getImageData(300, 300, 1, 1).data
    return d[0] === d[2]
  })
  await click('Compare original colours')
  await page.waitForFunction(colour)
  await click('Compare original colours')
  await click('Undo')
  console.log('PASS grade, comparison and undo')
  await click('Transform on canvas')
  await el('.move-title').waitFor()
  const box = (await el('[data-mode=scale]').boundingBox())!
  await page.mouse.move(box.x + 9, box.y + 9)
  await page.mouse.down()
  await page.mouse.move(box.x - 85, box.y - 55, { steps: 4 })
  await page.mouse.up()
  assert.ok(Number(await page.getByLabel('Scale percentage').inputValue()) < 95)
  await click('Undo')
  await click('Transform on canvas')
  await click('Select multiple')
  await el('.edit-block.audio').click()
  await click('Group clips')
  await click('Lock clips')
  assert.equal(await el('.edit-block.locked').count(), 2)
  await click('Unlock clips')
  await click('Ungroup clips')
  const cdp = await page.context().newCDPSession(page)
  const ruler = (await el('.ruler').boundingBox())!
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: number[]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((x, i) => ({ x, y: ruler.y + 11, id: i })),
    })
  await touch('touchStart', [500, 630])
  await touch('touchMove', [410, 740])
  await touch('touchEnd', [])
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLInputElement>('[aria-label="Timeline zoom"]')!.value) > 0.1,
  )
  await click('Fit timeline')
  console.log('PASS canvas scale, groups, locks and two-finger zoom')
  const voice = join(root, 'voice.mp4')
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-i',
    'demo/sky-1.mp4',
    '-i',
    'demo/score.wav',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-shortest',
    voice,
  ])
  await click('Projects')
  await page.getByPlaceholder('Untitled').fill('Voice')
  await click('Create project')
  const [files] = await Promise.all([page.waitForEvent('filechooser'), click('Import media')])
  await files.setFiles(process.env.ARLO_VOICE || voice)
  await click('Extract audio')
  await el('.edit-block.audio').waitFor()
  await el('.edit-block.video').click()
  assert.equal(
    await page.getByRole('switch', { name: 'Mute', exact: true }).getAttribute('aria-checked'),
    'true',
  )
  await page.getByText('Speed & curves', { exact: true }).click()
  await click('Slow focus')
  await click('Apply speed curve')
  assert.equal(await el('.edit-block.video').count(), 7)
  await click('Undo')
  console.log('PASS audio extraction and ramp editing')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors, (await el('body').innerText()).slice(-620))
  throw e
} finally {
  await b.close()
  app.httpServer.close()
  await rm(root, { recursive: true, force: true })
}
