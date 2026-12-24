import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const server = await preview({
  root: 'ui',
  mode: 'web',
  preview: { port: 4286, strictPort: true, host: '127.0.0.1' },
})
const browser = await chromium.launch({ executablePath: process.env.ARLO_BROWSER })
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
const screenshot = process.env.ARLO_AUTH_SCREENSHOT || join(tmpdir(), 'carlo-login.png')
try {
  assert(process.env.ARLO_LOGIN_PASSWORD, 'Set ARLO_LOGIN_PASSWORD for the local test account')
  await page.goto('http://127.0.0.1:4286/')
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  assert.equal(await page.locator('.editor').count(), 0)
  await page.getByLabel('Email address').fill(process.env.ARLO_LOGIN_EMAIL || 'carlo@app.com')
  await page.getByLabel('Password', { exact: true }).fill('incorrect-password')
  await page.getByRole('button', { name: 'Show password' }).click()
  assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('type'), 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('alert').getByText('Email or password is incorrect.').waitFor()
  await page.getByLabel('Password', { exact: true }).fill('')
  await page.screenshot({ path: screenshot })
  await page.setViewportSize({ width: 390, height: 844 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.screenshot({ path: screenshot + '-phone.png' })
  await page.getByLabel('Password', { exact: true }).fill(process.env.ARLO_LOGIN_PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('heading', { name: 'Start a project' }).waitFor()
  assert.equal(await page.locator('.editor').count(), 0)
  await page.getByRole('button', { name: 'Open sample' }).click()
  await page.locator('.ar-picture canvas').waitFor()
  await page.reload()
  await page.locator('.ar-picture canvas').waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.asset-art img').length >= 4)
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow at ' + width,
    )
    if (width === 1366) await page.screenshot({ path: screenshot + '-editor.png' })
  }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  assert.equal(await page.locator('.editor').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS invalid login, password visibility, valid login, session reload, sign out, desktop and mobile layouts',
  )
  console.log('Screenshots: ' + screenshot)
} finally {
  await browser.close()
  server.httpServer.close()
}
