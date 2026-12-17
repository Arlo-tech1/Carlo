import { localFile } from './media.ts'
import { importMedia, snapshot } from './workspace.ts'
import { createServer } from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, rm, readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join, extname } from 'node:path'
import { z } from 'zod'
import { render } from './render.ts'
import type { Progress } from './render.ts'
import type { Plan } from './plan.ts'
import { optionsSchema, planSchema } from './plan.ts'
import { pipeline } from 'node:stream/promises'

const mimes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
}
type Result = Awaited<ReturnType<typeof render>>
type Task = {
  id: string
  status: 'working' | 'done' | 'failed' | 'cancelled'
  file: string
  controller: AbortController
  progress?: Progress
  result?: Result
  error?: string
  finished?: Promise<void>
}
const requestSchema = z.strictObject({ plan: planSchema, settings: optionsSchema })
export async function review(initial: Plan, root: string, port = 0) {
  const ui = fileURLToPath(new URL('../ui/dist/', import.meta.url))
  await stat(join(ui, 'index.html')).catch(() => {
    throw Error('Run npm run build before opening the panel')
  })
  const dir = await mkdtemp(join(tmpdir(), 'arlo-review-'))
  const prefix = '/' + randomBytes(24).toString('hex') + '/'
  const sources = new Set(initial.clips.map((c) => c.src).filter(Boolean))
  const draft = 'Draft-' + randomUUID()
  const tasks = new Map<string, Task>()
  let origin = ''
  const server = createServer(async (req, res) => {
    const json = (value: unknown, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(value))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    )
    if (
      !origin ||
      'http://' + req.headers.host !== origin ||
      !req.url?.startsWith(prefix) ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return json({ error: 'Unknown session' }, 403)
    const path = req.url.slice(prefix.length).split('?')[0]
    try {
      if (req.method === 'POST') {
        if (
          path === 'import' &&
          req.headers.origin === origin &&
          req.headers['content-type'] === 'application/octet-stream'
        ) {
          const media = await importMedia(req, root)
          sources.add(media.src)
          return json(media)
        }
        if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json')
          return json({ error: 'Invalid origin' }, 403)
        if (path.startsWith('release/')) {
          const id = path.slice(8),
            task = tasks.get(id)
          if (task && task.status !== 'working') {
            await rm(task.file, { force: true, maxRetries: 3 })
            tasks.delete(id)
          }
          return json({ ok: true })
        }
        if (path.startsWith('stop/')) {
          const task = tasks.get(path.slice(5))
          if (!task) return json({ error: 'No active render' }, 404)
          task.controller.abort()
          return json({ ok: true })
        }
        if (!['render', 'draft', 'save'].includes(path)) return json({ error: 'No route' }, 404)
        const data: Buffer[] = []
        let bytes = 0
        for await (const b of req) {
          bytes += b.length
          if (bytes > 16 * 1024 * 1024) return json({ error: 'Request too large' }, 413)
          data.push(b)
        }
        const payload = JSON.parse(Buffer.concat(data).toString())
        if (path !== 'render') {
          const filename = await snapshot(
            root,
            payload,
            sources,
            path === 'draft' ? draft : 'Edit-' + randomUUID(),
          )
          return json({ filename })
        }
        const { plan, settings } = requestSchema.parse(payload)
        if (plan.clips.some((c) => c.src && !sources.has(c.src)))
          return json({ error: 'Media outside this review session' }, 403)
        if ([...tasks.values()].some((t) => t.status === 'working'))
          return json({ error: 'Another render is active' }, 409)
        const id = randomUUID(),
          file = join(dir, id + '.' + settings.format)
        const task: Task = { id, status: 'working', file, controller: new AbortController() }
        tasks.set(id, task)
        task.finished = render(plan, {
          root,
          settings,
          output: file,
          signal: task.controller.signal,
          progress: (v) => {
            task.progress = v
          },
        })
          .then((result) => {
            task.result = result
            task.status = 'done'
          })
          .catch((e) => {
            task.status = task.controller.signal.aborted ? 'cancelled' : 'failed'
            task.error = String(e.message)
          })
        return json({ id }, 202)
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'Method not allowed' }, 405)
      if (path === 'plan') return json(initial)
      if (path.startsWith('job/')) {
        const task = tasks.get(path.slice(4))
        if (!task) return json({ error: 'Job expired' }, 404)
        const { id, status, progress, error, result } = task
        return json({ id, status, progress, error, result })
      }
      if (path.startsWith('media/') || path.startsWith('source/')) {
        let file: string, size: number
        if (path.startsWith('source/')) {
          const src = decodeURIComponent(path.slice(7))
          const ext = extname(src).toLowerCase()
          if (!sources.has(src) || !mimes[ext]?.match(/^(image|video|audio)\//))
            return json({ error: 'Unknown media' }, 404)
          file = await localFile(root, src)
          size = (await stat(file)).size
        } else {
          const task = tasks.get(path.slice(6))
          if (!task || task.status !== 'done') return json({ error: 'Render unavailable' }, 404)
          file = task.file
          size = task.result!.bytes
        }
        const header = req.headers.range
        const m = header?.match(/^bytes=(\d+)-(\d*)$/)
        const start = Number(m?.[1] || 0),
          end = Math.min(size - 1, Number(m?.[2] || size - 1))
        if (header && (!m || start > end)) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + size })
          res.end()
          return
        }
        res.writeHead(m ? 206 : 200, {
          'Content-Type': mimes[extname(file).toLowerCase()],
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          ...(m ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
        })
        if (req.method === 'HEAD') {
          res.end()
          return
        }
        await pipeline(createReadStream(file, { start, end }), res)
        return
      }
      const name = path || 'index.html'
      if (name !== 'index.html' && !/^assets\/[a-zA-Z0-9_-]+\.(css|js|woff2?)$/.test(name))
        return json({ error: 'No asset' }, 404)
      const data = await readFile(join(ui, name))
      res.writeHead(200, { 'Content-Type': mimes[extname(name)] })
      res.end(data)
    } catch (e) {
      if (res.headersSent) {
        res.destroy()
        return
      }
      const error =
        e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : String(e)
      json({ error }, 400)
    }
  })
  try {
    await new Promise<void>((ok, fail) => {
      server.once('error', fail)
      server.listen(port, '127.0.0.1', ok)
    })
  } catch (e) {
    await rm(dir, { recursive: true, force: true })
    throw e
  }
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error('Could not bind local review port')
  origin = 'http://127.0.0.1:' + addr.port
  return {
    url: origin + prefix,
    async close() {
      const stopped = new Promise<void>((ok) => {
        server.close(() => ok())
        server.closeAllConnections()
      })
      for (const task of tasks.values()) task.controller.abort()
      await Promise.all([stopped, ...Array.from(tasks.values(), (t) => t.finished)])
      await rm(dir, { recursive: true, force: true, maxRetries: 5 })
    },
  }
}
