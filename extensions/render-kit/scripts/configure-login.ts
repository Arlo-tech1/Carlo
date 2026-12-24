import { randomBytes, scryptSync } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
const email = process.env.CARLO_LOGIN_EMAIL?.trim().toLowerCase()
const password = process.env.CARLO_LOGIN_PASSWORD
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 8)
  throw Error('Set CARLO_LOGIN_EMAIL and CARLO_LOGIN_PASSWORD (at least 8 characters).')
const path = new URL('../ui/.env.local', import.meta.url)
let current = ''
try {
  current = await readFile(path, 'utf8')
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
}
const salt = randomBytes(24).toString('hex')
const hash = scryptSync(password, salt, 64).toString('hex')
const kept = current
  .split(/\r?\n/)
  .filter((line) => !/^CARLO_(LOGIN_EMAIL|PASSWORD_SALT|PASSWORD_HASH)=/.test(line))
  .join('\n')
  .trim()
await writeFile(
  path,
  [kept, 'CARLO_LOGIN_EMAIL=' + email, 'CARLO_PASSWORD_SALT=' + salt, 'CARLO_PASSWORD_HASH=' + hash, '']
    .filter((v, i) => i || v)
    .join('\n'),
  { mode: 0o600 },
)
console.log('Local login configured. Restart the local web server to apply changes.')
