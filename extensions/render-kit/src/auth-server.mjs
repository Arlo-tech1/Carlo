// @ts-check
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
/**
 * @typedef {object} Configuration
 * @property {string} [email]
 * @property {string} [salt]
 * @property {string} [hash]
 * @property {boolean} [hosted]
 * @property {string} [sessionSecret]
 */
const lifetime = 8 * 60 * 60 * 1000

/** @param {string} secret @param {string} account */
function signedSessions(secret, account) {
  /** @param {string} payload */
  const sign = (payload) =>
    createHmac('sha256', Buffer.from(secret, 'hex'))
      .update(account + ':' + payload)
      .digest()

  return {
    /** @param {number} now */
    issue(now) {
      const payload = now + lifetime + '.' + randomBytes(32).toString('hex')
      return payload + '.' + sign(payload).toString('hex')
    },
    /** @param {string} token @param {number} now */
    valid(token, now) {
      if (!/^\d{13}\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return false
      const signatureOffset = token.lastIndexOf('.')
      const payload = token.slice(0, signatureOffset)
      const expiry = Number(payload.slice(0, payload.indexOf('.')))
      return (
        expiry > now &&
        timingSafeEqual(sign(payload), Buffer.from(token.slice(signatureOffset + 1), 'hex'))
      )
    },
  }
}

/** @param {Configuration} config */
export function createAuthHandler(config) {
  /** @type {Map<string, number>} */
  const sessions = new Map()
  /** @type {Map<string, { count: number, until: number }>} */
  const attempts = new Map()
  const email = config.email?.trim().toLowerCase()
  const salt = config.salt
  const hash = config.hash?.trim()
  const expected = hash && /^[a-f0-9]{128}$/.test(hash) ? Buffer.from(hash, 'hex') : undefined
  const signingKey = config.sessionSecret?.trim() ?? ''
  const signed =
    config.hosted && /^[a-f0-9]{64}$/.test(signingKey) && email && hash && salt
      ? signedSessions(signingKey, JSON.stringify([email, salt, hash]))
      : undefined
  const cookieName = config.hosted ? '__Host-carlo_session=' : 'carlo_session='
  /**
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   */
  return async function auth(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    /** @param {number} status @param {unknown} data */
    const respond = (status, data) => {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    const now = Date.now()
    for (const [token, expiry] of sessions) if (expiry <= now) sessions.delete(token)
    for (const [ip, attempt] of attempts) if (attempt.until <= now) attempts.delete(ip)
    if (!email || !salt || !expected || (config.hosted && !signed))
      return respond(503, { error: 'Carlo sign-in needs to be configured on this server.' })
    const token =
      req.headers.cookie
        ?.split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(cookieName))
        ?.slice(cookieName.length) ?? ''
    if (req.method === 'GET')
      return respond(
        200,
        (signed ? signed.valid(token, now) : sessions.has(token))
          ? { authenticated: true, email }
          : { authenticated: false },
      )
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST')
      return respond(405, { error: 'Method not allowed.' })
    }
    let origin
    try {
      origin = new URL(req.headers.origin || '')
    } catch {
      return respond(403, { error: 'Request origin is required.' })
    }
    const allowedProtocols = config.hosted ? ['https:'] : ['http:', 'https:']
    if (origin.host !== req.headers.host || !allowedProtocols.includes(origin.protocol))
      return respond(403, { error: 'Request origin is not allowed.' })
    if (!req.headers['content-type']?.startsWith('application/json'))
      return respond(415, { error: 'Use JSON.' })
    const secure = origin.protocol === 'https:' ? '; Secure' : ''
    /** @param {string} value @param {number} age */
    const cookie = (value, age) =>
      res.setHeader(
        'Set-Cookie',
        cookieName + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + secure,
      )
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk.toString()
        if (Buffer.byteLength(raw) > 2048) return respond(413, { error: 'Request too large.' })
      }
      const body = JSON.parse(raw)
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return respond(400, { error: 'Enter your email and password.' })
      if (body.action === 'logout') {
        sessions.delete(token)
        cookie('', 0)
        return respond(200, { authenticated: false })
      }
      if (body.action !== 'login' || typeof body.email !== 'string' || typeof body.password !== 'string')
        return respond(400, { error: 'Enter your email and password.' })
      const forwarded = config.hosted ? req.headers['x-vercel-forwarded-for'] : undefined
      const ip = (typeof forwarded === 'string' && forwarded) || req.socket.remoteAddress || 'local'
      const attempt = attempts.get(ip) ?? { count: 0, until: now + 15 * 60 * 1000 }
      if (attempt.count >= 5) {
        res.setHeader('Retry-After', String(Math.ceil((attempt.until - now) / 1000)))
        return respond(429, { error: 'Too many attempts. Try again in 15 minutes.' })
      }
      const actual = scryptSync(body.password, salt, 64)
      const valid = timingSafeEqual(actual, expected) && body.email.trim().toLowerCase() === email
      if (!valid) {
        attempt.count++
        attempts.set(ip, attempt)
        return respond(401, { error: 'Email or password is incorrect.' })
      }
      attempts.delete(ip)
      sessions.delete(token)
      const session = signed ? signed.issue(now) : randomBytes(32).toString('hex')
      if (!signed) {
        if (sessions.size >= 100) sessions.delete(/** @type {string} */ (sessions.keys().next().value))
        sessions.set(session, now + lifetime)
      }
      cookie(session, lifetime / 1000)
      return respond(200, { authenticated: true, email })
    } catch {
      return respond(400, { error: 'Could not process sign-in. Please try again.' })
    }
  }
}
