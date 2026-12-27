// Run with node scripts/workspace-test.ts. Uses two isolated browser contexts
// and an in-memory test endpoint. No Carlo credentials or cloud writes.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import type { Page } from 'playwright-core'
import { realpathSync } from 'node:fs'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import { fixture } from '../ui/scenery.ts'

const url = 'http://127.0.0.1:4287'
process.env.VITE_SUPABASE_URL = url + '/mock'
process.env.VITE_SUPABASE_ANON_KEY = 'local-test'
const server = await createServer({
  root: 'ui',
  mode: 'hosted',
  envFile: false,
  server: {
    host: '127.0.0.1',
    port: 4287,
    strictPort: true,
    fs: { allow: [process.cwd(), realpathSync('node_modules')] },
  },
})
const browser = await chromium.launch({ executablePath: process.env.ARLO_BROWSER })
const errors: string[] = []
const user = { id: '00000000-0000-0000-0000-000000000001', email: 'studio@example.test' }
type Project = { id: string; name: string; plan: Plan & { _carloSyncing?: boolean }; updated_at: string }
const rows = new Map<string, Project>()
const media = new Map<string, Buffer>()
let downloaded = 0
let writes = 0
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function login(page: Page) {
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/mock/**', async (route) => {
    const r = route.request()
    const path = new URL(r.url()).pathname
    if (path.endsWith('/token'))
      return route.fulfill({ json: { access_token: 'test', refresh_token: 'test', user } })
    if (path.endsWith('/user')) return route.fulfill({ json: user })
    if (path.endsWith('/carlo_projects')) {
      if (r.method() === 'GET') return route.fulfill({ json: [...rows.values()] })
      writes++
      const data = r.postDataJSON()
      rows.set(data.id, { ...rows.get(data.id), ...data })
      return route.fulfill({ json: {} })
    }
    if (path.includes('/storage/')) {
      const key = path.split('/carlo-project-media/')[1]
      if (r.method() === 'POST') {
        media.set(key, r.postDataBuffer()!)
        return route.fulfill({ json: {} })
      }
      downloaded++
      return route.fulfill({
        status: media.has(key) ? 200 : 404,
        body: media.get(key),
        contentType: key.endsWith('.wav') ? 'audio/wav' : 'image/webp',
      })
    }
    return route.fulfill({ status: 404 })
  })
  await page.goto(url)
  await page.fill('#login-email', user.email)
  await page.fill('#login-password', 'local-only')
  await button(page, 'Sign in').click()
  await page.waitForSelector('.ch-presets')
}
async function checkSound() {
  const src = 'media-soundcheck.wav'
  const id = 'soundcheck'
  const plan = parsePlan({
    schema: 'arlo.render/1',
    name: 'Phone audio',
    width: 320,
    height: 180,
    rate: { num: 24, den: 1 },
    clips: [{ id: 'Track', kind: 'audio', src, start: 0, frames: 240 }],
  })
  rows.set(id, { id, name: plan.name, plan, updated_at: new Date().toISOString() })
  media.set(user.id + '/' + id + '/' + src, Buffer.from(await (await fixture('chimes.wav')).arrayBuffer()))
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const before = writes
  await login(phone)
  await phone.locator('.ch-draft').filter({ hasText: plan.name }).tap()
  await phone.waitForSelector('.workspace-header')
  assert.equal(await phone.locator('.ar-notice').count(), 0, 'Synced tracks need no local backup reminder')

  // Reproduce a phone refusing individual play() requests. Measure the actual preview mix.
  const peak = await phone.evaluateHandle(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      if (!this.muted) return Promise.reject(new DOMException('Blocked', 'NotAllowedError'))
      return play.call(this)
    }
    let analyser: AnalyserNode | undefined
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, node: AudioNode, args) {
        if (args[0] instanceof AudioDestinationNode && node.context instanceof AudioContext) {
          analyser = node.context.createAnalyser()
          Reflect.apply(connect, node, [analyser])
        }
        return Reflect.apply(connect, node, args)
      },
    })
    const samples = new Float32Array(2048)
    return () => {
      analyser?.getFloatTimeDomainData(samples)
      return Math.max(...samples)
    }
  })
  // Hold one audio startup to exercise a second tap on a slow phone.
  const unblock = await phone.evaluateHandle(() => {
    const resume = AudioContext.prototype.resume
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    AudioContext.prototype.resume = function () {
      AudioContext.prototype.resume = resume
      return resume.call(this).then(() => gate)
    }
    return release
  })
  const initial = await phone.locator('.ruler').getAttribute('aria-valuenow')
  await button(phone, 'Play').tap()
  await button(phone, 'Pause').tap()
  await unblock.evaluate((release) => release())
  await button(phone, 'Play').waitFor()
  assert.equal(await phone.locator('.ruler').getAttribute('aria-valuenow'), initial)

  for (const action of ['Play', 'Mute preview', 'Unmute preview', 'Pause', 'Play']) {
    await button(phone, action).tap()
    const audible = action === 'Play' || action === 'Unmute preview'
    await phone.waitForFunction(
      ({ read, audible }) => (audible ? read() > 0.01 : read() === 0),
      { read: peak, audible },
      { timeout: 4000 },
    )
  }
  await button(phone, 'Pause').tap()
  assert.equal(writes, before, 'Preview and monitor mute must not alter the saved project')
  await button(phone, 'More').tap()
  await button(phone, 'Editing tools').tap()
  await phone.getByLabel('Tool section').selectOption('Audio mixer')
  await phone.locator('.tool-track').getByText('Mute', { exact: true }).tap()
  await phone.locator('.tool-track').getByText('Enable', { exact: true }).waitFor()
  await phone.locator('dialog.carlo-tools').getByRole('button', { name: 'Undo' }).tap()
  await phone.locator('.tool-track').getByText('Mute', { exact: true }).waitFor()
  await phone.close()
}
async function checkTools(phone: Page) {
  await button(phone, 'More').tap()
  await button(phone, 'Editing tools').tap()
  const tools = phone.getByRole('dialog', { name: 'Editing tools' })
  await tools.waitFor()
  const section = tools.getByLabel('Tool section')
  const labels = await section.locator('option').allTextContents()
  assert.equal(labels.length, 14)
  for (const width of [320, 390, 1366]) {
    await phone.setViewportSize({ width, height: width < 600 ? 750 : 820 })
    for (const label of labels) {
      await section.selectOption({ label })
      const safe = await tools.evaluate((el) => {
        const area = el.querySelector('.tool-body')!
        return (
          area.scrollWidth <= area.clientWidth + 1 &&
          el.scrollWidth <= el.clientWidth + 1 &&
          el.getBoundingClientRect().bottom <= window.innerHeight + 1
        )
      })
      assert.ok(safe, label + ' overflow at ' + width)
    }
  }
  await phone.setViewportSize({ width: 390, height: 844 })
  await section.selectOption('Canvas guides')
  await tools.getByText('Rule of thirds', { exact: true }).tap()
  assert.equal(await phone.locator('svg.preview-guides line').count(), 4)
  await section.selectOption('Time & markers')
  await tools.getByText('Mark playhead', { exact: true }).tap()
  await tools.getByText('Remove marker here', { exact: true }).waitFor()
  await tools.getByRole('button', { name: 'Undo', exact: true }).tap()
  await tools.getByText('Mark playhead', { exact: true }).waitFor()
  await section.selectOption('Type cleanup')
  await tools.getByText('All text layers on this canvas').tap()
  await tools.getByLabel('Find text').fill('Your title')
  await tools.getByLabel('Replace with').fill('From Lagos')
  await tools.getByRole('button', { name: 'Replace all', exact: true }).tap()
  await section.selectOption('Layer navigator')
  await tools.getByLabel('Search project layers').fill('From Lagos')
  await tools.locator('.tool-row').filter({ hasText: 'Animated title' }).tap()
  await phone.waitForSelector('dialog.carlo-tools', { state: 'detached' })
}
async function checkDrafts(phone: Page, project: Project) {
  await button(phone, 'Projects').tap()
  await phone.locator('.device-info summary').tap()
  await button(phone, 'Check local media').tap()
  await phone.getByText('All referenced files are present on this device.').waitFor()
  const actions = button(phone, 'Actions for ' + project.name)
  await actions.tap()
  await button(phone, 'Star on this device').tap()
  await phone.getByLabel('Filter drafts').selectOption('Starred')
  await phone.fill('.home-search input', '1080 × 1350 Lagos')
  await phone.locator('.ch-draft:enabled').waitFor()
  await button(phone, 'Clear filters').tap()
  await actions.tap()
  await button(phone, 'Make a copy').tap()
  await phone.waitForSelector('.workspace-header')
  const copy = [...rows.values()].find((item) => item.name === project.name + ' copy')
  assert.ok(copy && copy.id !== project.id)
  assert.deepEqual(copy.plan.clips, project.plan.clips)
  await button(phone, 'Home').tap()
  await phone.waitForSelector('.ch-presets')
  await button(phone, 'Custom size').tap()
  const dimensions = phone.locator('dialog[open]')
  await dimensions.getByLabel('Lock ratio').check()
  await dimensions.getByLabel('Width (px)').fill('1280')
  assert.equal(await dimensions.getByLabel('Height (px)').inputValue(), '720')
  await button(phone, 'Swap sides').tap()
  assert.equal(await dimensions.getByLabel('Width (px)').inputValue(), '720')
  await dimensions.getByLabel('Close', { exact: true }).tap()
}
async function checkInteractivePreview() {
  const id = 'playback-test'
  const shape = {
    kind: 'shape',
    shape: 'rectangle',
    w: 500,
    h: 360,
    start: 0,
    frames: 360,
    x: 0.5,
    y: 0.5,
    keys: [
      { property: 'opacity', at: 0, value: 1 },
      { property: 'opacity', at: 60, value: 0.8 },
    ],
  }
  const plan = parsePlan({
    schema: 'arlo.render/1',
    name: 'Playback test',
    width: 1920,
    height: 1080,
    rate: { num: 30, den: 1 },
    clips: [
      { ...shape, id: 'Back' },
      { ...shape, id: 'Front' },
    ],
    captions: [
      { text: 'One', start: 0, end: 45 },
      { text: 'Two', start: 45, end: 150 },
    ],
    beatMarkers: Array.from({ length: 60 }, (_, i) => i * 6),
  })
  rows.set(id, { id, name: plan.name, plan, updated_at: new Date().toISOString() })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await login(page)
  const before = writes
  await page.locator('.ch-draft').filter({ hasText: plan.name }).tap()
  const canvas = page.locator('canvas[aria-label="Live composition"]')
  await canvas.waitFor()
  assert.equal(await canvas.getAttribute('width'), '1200')
  await button(page, 'Play').tap()
  await page.waitForFunction(
    () => document.querySelector<HTMLCanvasElement>('.ar-picture canvas')!.width < 1200,
  )
  await page.waitForFunction(
    () => Number(document.querySelector('.ruler')!.getAttribute('aria-valuenow')) > 46,
  )
  await button(page, 'Pause').tap()
  await page.locator('canvas[aria-label="Live composition"][width="1200"]').waitFor()
  assert.equal(writes, before, 'Changing playback resolution must not edit the project')
  const box = (await canvas.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + box.width * 0.2, y, { steps: 6 })
  await page.mouse.up()
  await page.locator('[aria-label="Front keyframes"]').waitFor()
  assert.equal(
    await page.locator('.timeline-keyframes').count(),
    1,
    'Mobile only builds the selected keyframes',
  )
  for (const [at, text] of [
    [0, 'One'],
    [60, 'Two'],
  ] as const) {
    await page.locator('[data-keyframe-at="' + at + '"]').tap()
    await page.locator('.ruler[aria-valuenow="' + at + '"]').waitFor()
    assert.equal(await page.locator('.cue-live').textContent(), text)
    assert.equal(
      await page.locator('.timeline-key[aria-current="time"]').getAttribute('data-keyframe-at'),
      String(at),
    )
  }
  await button(page, 'Next frame').tap()
  await page.locator('.ruler[aria-valuenow="61"]').waitFor()
  assert.equal(await page.locator('.timeline-key[aria-current="time"]').count(), 0)
  await button(page, 'Home').tap()
  await page.locator('.ch-draft').first().waitFor()
  const saved = rows.get(id)!.plan
  assert.equal(saved.clips[0].x, 0.5)
  assert.ok(Math.abs(saved.clips[1].x - 0.7) < 0.01, 'The last drag position must be saved on the top layer')
  assert.equal(saved.width, 1920)
  assert.equal(saved.height, 1080)
  await page.close()
}

async function checkEditing() {
  const id = 'batch-actions'
  const plan = parsePlan({
    schema: 'arlo.render/1',
    name: 'Batch tools',
    width: 720,
    height: 1280,
    rate: { num: 30, den: 1 },
    clips: [
      {
        id: 'First',
        kind: 'text',
        text: 'Title',
        start: 0,
        frames: 150,
        group: 'test',
        x: 0.2,
        color: '#ffffff',
        keys: [
          { property: 'opacity', at: 0, value: 0.2 },
          { property: 'opacity', at: 60, value: 1 },
        ],
      },
      {
        id: 'Second',
        kind: 'text',
        text: 'Heading',
        start: 0,
        frames: 150,
        group: 'test',
        x: 0.6,
        color: '#ffffff',
      },
      {
        id: 'Protected',
        kind: 'text',
        text: 'Copyright',
        start: 0,
        frames: 150,
        locked: true,
        color: '#101010',
      },
    ],
    captions: [
      { text: 'Just a test', start: 0, end: 13 },
      { text: 'Just a test', start: 14, end: 72 },
    ],
  })
  rows.set(id, { id, name: plan.name, plan, updated_at: new Date().toISOString() })
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  await login(page)
  await page.locator('.ch-draft').filter({ hasText: plan.name }).click()
  await page.waitForSelector('.workspace-header')
  await page.keyboard.press('Control+/')
  const tools = page.locator('dialog.carlo-tools')
  const section = tools.getByLabel('Tool section')
  const action = (name: string) => tools.getByRole('button', { name, exact: true })
  await section.selectOption('Layer navigator')
  await tools.locator('.tool-row').filter({ hasText: 'First' }).click()
  await page.keyboard.press('Control+/')
  await section.selectOption('Arrange selection')
  await action('Leftmost center').click()
  await section.selectOption('Motion tools')
  await action('Double speed').click()
  await section.selectOption('Color palette')
  await action('Fill selection').click()
  await section.selectOption('Type cleanup')
  await tools.getByText('All text layers on this canvas').click()
  await action('Uppercase').click()
  await tools.getByText('Unlock the affected layers first.').waitFor()
  await section.selectOption('Caption cleanup')
  await action('Merge repeated cues').click()
  await section.selectOption('Time & markers')
  await action('Add beats').click()
  await action('Done').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('l')
  await page.keyboard.press('m')
  await button(page, 'Home').click()
  await page.waitForSelector('.ch-draft')
  const saved = rows.get(id)!.plan
  assert.equal(saved.clips[1].x, 0.2)
  assert.equal(saved.clips[1].color, '#3654ef')
  assert.equal(saved.clips[0].keys[1].at, 30)
  assert.equal(saved.clips[0].text, 'Title')
  assert.equal(saved.clips[2].color, '#101010')
  assert.equal(saved.captions.length, 1)
  assert.equal(saved.captions[0].end, 72)
  assert.deepEqual(saved.beatMarkers, [0, 15, 45, 60, 75, 90, 105, 120, 135])
  await page.close()
}
async function checkWidths(page: Page, selector: string) {
  for (const width of [320, 375, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: width < 768 ? 750 : 820 })
    const result = await page.locator(selector).evaluate((header) => {
      const items = Array.from(header.querySelectorAll('button,input'))
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0)
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        outside: items.some((r) => r.left < -0.5 || r.right > window.innerWidth + 0.5),
        overlap: items.some((a, i) =>
          items
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) > Math.max(a.left, b.left) + 0.5 &&
                Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 0.5,
            ),
        ),
      }
    })
    assert.deepEqual(
      result,
      { overflow: 0, outside: false, overlap: false },
      selector + ' at ' + width + 'px ' + JSON.stringify(result),
    )
  }
}
try {
  await server.listen()
  const desktop = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  await login(desktop)
  await checkWidths(desktop, '.ch-header')
  await desktop.click('.ch-templates button:first-child')
  await desktop.waitForSelector('.workspace-header')
  assert.equal(rows.size, 1)
  assert.equal(media.size, 1)
  await desktop.locator('.project-name').click()
  await desktop.locator('input.project-name').fill('Athletics — a very long project title for mobile')
  await desktop.locator('input.project-name').press('Enter')
  await button(desktop, 'Home').click()
  await desktop.waitForSelector('.ch-draft:enabled')
  const project = [...rows.values()][0]
  assert.match(project.name, /Athletics/)
  const before = writes
  project.plan._carloSyncing = true
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await login(phone)
  const card = phone.locator('.ch-draft')
  await card.waitFor()
  assert(await card.isDisabled())
  delete project.plan._carloSyncing
  await phone.waitForSelector('.ch-draft:enabled', { timeout: 26000 })
  await card.tap()
  await phone.waitForSelector('.workspace-header')
  assert.equal(downloaded, 1)
  assert.equal(writes, before, 'Opening a synced project must never republish it')
  await checkWidths(phone, '.workspace-header')
  await phone.setViewportSize({ width: 390, height: 844 })
  await button(phone, 'Export frame').tap()
  await phone.getByText('Export ready', { exact: true }).waitFor()
  await phone.waitForSelector('a[download]')
  await button(phone, 'Home').tap()
  await phone.waitForSelector('.ch-draft:enabled')
  assert.equal(writes, before)
  await phone.fill('.home-search input', 'missing')
  await button(phone, 'Clear filters').tap()
  await card.tap()
  await phone.waitForSelector('.workspace-header')
  assert.equal(downloaded, 1, 'Reopening cached media should not download it again')
  await button(phone, 'Home').tap()
  await checkDrafts(phone, project)
  await button(phone, 'Motion Graphics').tap()
  await button(phone, 'Create project').tap()
  await phone.waitForSelector('.timeline-key-tools')
  await checkTools(phone)
  await button(phone, 'Hide timeline').tap()
  assert.equal(await phone.locator('.ar-timeline').isVisible(), false)
  await button(phone, 'Show timeline').tap()
  await button(phone, 'More').tap()
  await button(phone, 'Find tools').tap()
  const search = phone.getByRole('combobox', { name: 'Search features' })
  await search.fill('upload')
  await search.press('Enter')
  await phone.waitForSelector('.library[aria-label="Media library"]')
  await checkSound()
  await checkEditing()
  await checkInteractivePreview()
  assert.deepEqual(errors, [])
  console.log('Workspace, phone handoff, audio preview, export and 6 responsive header sizes passed.')
} finally {
  await browser.close()
  await server.close()
}
