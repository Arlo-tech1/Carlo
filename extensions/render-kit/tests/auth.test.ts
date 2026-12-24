import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { scryptSync } from 'node:crypto'
import { createAuthHandler } from '../src/auth-server.mjs'

test('Single-account login validates credentials, protects cookies and revokes logout sessions', async () => {
  const password = 'local-test-password'
  const handler = createAuthHandler({
    email: 'owner@example.test',
    salt: 'test-salt',
    hash: scryptSync(password, 'test-salt', 64).toString('hex'),
  })
  const server = createServer((req, res) => {
    void handler(req, res)
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const address = server.address()
  assert(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const post = (body: unknown, cookie = '', origin = url) =>
    fetch(url, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body),
    })
  try {
    assert.deepEqual(await (await fetch(url)).json(), { authenticated: false })
    assert.equal(
      (
        await post(
          { action: 'login', email: 'owner@example.test', password },
          '',
          'https://other.example',
        )
      ).status,
      403,
    )
    assert.equal(
      (await post({ action: 'login', email: 'owner@example.test', password: 'wrong' })).status,
      401,
    )
    const loggedIn = await post({ action: 'login', email: 'owner@example.test', password })
    assert.equal(loggedIn.status, 200)
    const header = loggedIn.headers.get('set-cookie')!
    assert.match(header, /HttpOnly/)
    assert.match(header, /SameSite=Strict/)
    assert(!header.includes(password))
    const cookie = header.split(';')[0]
    assert.deepEqual(await (await fetch(url, { headers: { Cookie: cookie } })).json(), {
      authenticated: true,
      email: 'owner@example.test',
    })
    assert.equal((await post({ action: 'logout' }, cookie)).status, 200)
    assert.deepEqual(await (await fetch(url, { headers: { Cookie: cookie } })).json(), {
      authenticated: false,
    })
    for (let n = 0; n < 5; n++)
      assert.equal(
        (await post({ action: 'login', email: 'owner@example.test', password: 'wrong' })).status,
        401,
      )
    assert.equal((await post({ action: 'login', email: 'owner@example.test', password })).status, 429)
  } finally {
    await new Promise<void>((ok, fail) => server.close((e) => (e ? fail(e) : ok())))
  }
})

test('Hosted cookies survive separate function instances and clear on sign-out', async () => {
  const email = 'owner@example.test'
  const password = 'hosted-test-password'
  const salt = 'test-salt'
  const config = {
    email,
    salt,
    hash: scryptSync(password, salt, 64).toString('hex'),
    hosted: true,
    sessionSecret: 'ab'.repeat(32),
  }
  const instances = ['auth', 'fresh'].map(() => createAuthHandler(config))
  const unconfigured = createAuthHandler({ ...config, sessionSecret: undefined })
  const server = createServer((req, res) => {
    const handler =
      req.url === '/auth' ? instances[0] : req.url === '/fresh' ? instances[1] : unconfigured
    void handler(req, res)
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const address = server.address()
  assert(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const origin = url.replace('http:', 'https:')
  const post = (path: string, body: unknown, cookie = '') =>
    fetch(url + path, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body),
    })

  try {
    assert.equal((await fetch(url + '/unconfigured')).status, 503)
    const login = await post('/auth', { action: 'login', email, password })
    assert.equal(login.status, 200)
    const header = login.headers.get('Set-Cookie')!
    assert.match(header, /^__Host-carlo_session=/)
    assert.match(header, /; Secure/)
    const cookie = header.split(';')[0]
    const status = (value: string) =>
      fetch(url + '/fresh', { headers: { Cookie: value } }).then((r) => r.json())
    assert.deepEqual(await status(cookie), { authenticated: true, email })
    const modifiedCookie = cookie.slice(0, -1) + (cookie.endsWith('a') ? 'b' : 'a')
    assert.deepEqual(await status(modifiedCookie), { authenticated: false })
    const logout = await post('/fresh', { action: 'logout' }, cookie)
    assert.equal(logout.status, 200)
    assert.match(logout.headers.get('Set-Cookie')!, /Max-Age=0/)
    assert.deepEqual(await status(''), { authenticated: false })
  } finally {
    await new Promise<void>((ok, fail) => server.close((e) => (e ? fail(e) : ok())))
  }
})
