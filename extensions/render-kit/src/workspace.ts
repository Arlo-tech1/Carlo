import type { IncomingMessage } from 'node:http'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { unlink, rename, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { probe } from './media.ts'
import { parsePlan } from './plan.ts'
export async function importMedia(req: IncomingMessage, root: string) {
  const ext = extname(decodeURIComponent(String(req.headers['x-asset-name']))).toLowerCase()
  if (!/^\.(mp4|mov|webm|mkv|avi|png|jpg|jpeg|webp|bmp|mp3|m4a|wav|aac|ogg|flac)$/.test(ext))
    throw Error('Unsupported file extension')
  const src = 'media-' + randomUUID() + ext,
    file = join(root, src)
  try {
    await pipeline(req, createWriteStream(file, { flags: 'wx' }))
    const a = await probe(file)
    const kind = /^\.(png|jpg|jpeg|webp|bmp)$/.test(ext) ? 'image' : a.v ? 'video' : 'audio'
    if ((kind === 'audio' ? !a.a : !a.v) || (kind !== 'image' && !(a.duration > 0)))
      throw Error('No usable stream or duration')
    return { src, kind, seconds: a.duration }
  } catch (e) {
    await unlink(file).catch(() => {})
    throw e
  }
}
export async function snapshot(
  root: string,
  data: unknown,
  allowed: Set<string | undefined>,
  draft: string,
) {
  const p = parsePlan(data)
  if (p.clips.some((c) => c.src && !allowed.has(c.src))) throw Error('Unlinked media')
  const name = draft + '.render.json',
    tmp = join(root, '.' + randomUUID() + '.tmp')
  try {
    await writeFile(tmp, JSON.stringify(p, null, 2), { flag: 'wx', flush: true })
    await rename(tmp, join(root, name))
  } finally {
    await unlink(tmp).catch(() => {})
  }
  return name
}
