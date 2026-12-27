// Run with node scripts/workspace-test.ts. Uses two isolated browser contexts
// and an in-memory test endpoint. No Carlo credentials or cloud writes.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import type { Page } from 'playwright-core'
import { realpathSync } from 'node:fs'
import type { Plan } from '../src/plan.ts'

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
        contentType: 'image/webp',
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
  await button(phone, 'Motion Graphics').tap()
  await button(phone, 'Create project').tap()
  await phone.waitForSelector('.timeline-key-tools')
  await button(phone, 'Hide timeline').tap()
  assert.equal(await phone.locator('.ar-timeline').isVisible(), false)
  await button(phone, 'Show timeline').tap()
  await button(phone, 'More').tap()
  await button(phone, 'Find tools').tap()
  const search = phone.getByRole('combobox', { name: 'Search features' })
  await search.fill('upload')
  await search.press('Enter')
  await phone.waitForSelector('.library[aria-label="Media library"]')
  assert.deepEqual(errors, [])
  console.log('Workspace, phone handoff, export and 6 responsive header sizes passed.')
} finally {
  await browser.close()
  await server.close()
}
