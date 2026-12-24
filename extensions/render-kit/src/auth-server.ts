import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

type Configuration = { email?: string; salt?: string; hash?: string }
export function createAuthHandler(config: Configuration) {
  const sessions = new Map<string, number>()
  const attempts = new Map<string, { count: number; until: number }>()
  const lifetime = 8 * 60 * 60 * 1000
  return async function auth(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    const respond = (status: number, data: unknown) => {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    const now = Date.now()
    for (const [token, expiry] of sessions) if (expiry <= now) sessions.delete(token)
    for (const [ip, attempt] of attempts) if (attempt.until <= now) attempts.delete(ip)
    if (!config.email || !config.salt || !/^[a-f0-9]{128}$/.test(config.hash || ''))
      return respond(503, { error: 'Local sign-in has not been configured.' })
    const token =
      req.headers.cookie
        ?.split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith('carlo_session='))
        ?.slice(14) ?? ''
    if (req.method === 'GET')
      return respond(
        200,
        sessions.has(token) ? { authenticated: true, email: config.email } : { authenticated: false },
      )
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST')
      return respond(405, { error: 'Method not allowed.' })
    }
    let origin: URL
    try {
      origin = new URL(req.headers.origin || '')
    } catch {
      return respond(403, { error: 'Request origin is required.' })
    }
    if (origin.host !== req.headers.host || !['http:', 'https:'].includes(origin.protocol))
      return respond(403, { error: 'Request origin is not allowed.' })
    if (!req.headers['content-type']?.startsWith('application/json'))
      return respond(415, { error: 'Use JSON.' })
    const secure = origin.protocol === 'https:' ? '; Secure' : ''
    const cookie = (value: string, age: number) =>
      res.setHeader(
        'Set-Cookie',
        'carlo_session=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + secure,
      )
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk.toString()
        if (Buffer.byteLength(raw) > 2048) return respond(413, { error: 'Request too large.' })
      }
      const body = JSON.parse(raw)
      if (body.action === 'logout') {
        sessions.delete(token)
        cookie('', 0)
        return respond(200, { authenticated: false })
      }
      if (body.action !== 'login' || typeof body.email !== 'string' || typeof body.password !== 'string')
        return respond(400, { error: 'Enter your email and password.' })
      const ip = req.socket.remoteAddress || 'local'
      const attempt = attempts.get(ip) ?? { count: 0, until: now + 15 * 60 * 1000 }
      if (attempt.count >= 5) {
        res.setHeader('Retry-After', String(Math.ceil((attempt.until - now) / 1000)))
        return respond(429, { error: 'Too many attempts. Try again in 15 minutes.' })
      }
      const actual = scryptSync(body.password, config.salt, 64)
      const expected = Buffer.from(config.hash!, 'hex')
      const valid =
        timingSafeEqual(actual, expected) &&
        body.email.trim().toLowerCase() === config.email.toLowerCase()
      if (!valid) {
        attempt.count++
        attempts.set(ip, attempt)
        return respond(401, { error: 'Email or password is incorrect.' })
      }
      attempts.delete(ip)
      sessions.delete(token)
      if (sessions.size >= 100) sessions.delete(sessions.keys().next().value!)
      const session = randomBytes(32).toString('hex')
      sessions.set(session, now + lifetime)
      cookie(session, lifetime / 1000)
      return respond(200, { authenticated: true, email: config.email })
    } catch {
      return respond(400, { error: 'Could not process sign-in. Please try again.' })
    }
  }
}
