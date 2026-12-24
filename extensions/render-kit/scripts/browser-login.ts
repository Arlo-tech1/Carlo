import type { Page } from 'playwright-core'
export async function login(page: Page) {
  await page.waitForSelector('.auth-page, .ar-picture canvas')
  if (!(await page.locator('.auth-page').count())) return
  if (!process.env.ARLO_LOGIN_PASSWORD)
    throw Error('Set ARLO_LOGIN_PASSWORD to run web tests with the local login.')
  await page.getByLabel('Email address').fill(process.env.ARLO_LOGIN_EMAIL || 'carlo@app.com')
  await page.getByLabel('Password', { exact: true }).fill(process.env.ARLO_LOGIN_PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.locator('.ar-picture canvas').waitFor()
}
