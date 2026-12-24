import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { scryptSync } from 'node:crypto'
import { createAuthHandler } from '../src/auth-server.ts'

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
