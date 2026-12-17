import { spawn } from 'node:child_process'
import { realpath, stat, readFile, link, unlink, writeFile } from 'node:fs/promises'
import { resolve, relative, isAbsolute, extname, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { parsePlan, seconds } from './plan.ts'
import type { Plan, Range } from './plan.ts'
import type { Readable, Writable } from 'node:stream'

export const ffmpeg = process.env.ARLO_FFMPEG || 'ffmpeg'
export const ffprobe = process.env.ARLO_FFPROBE || 'ffprobe'
const formats =
  'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,wav,mp3,flac,aac,ogg,avi,gif,png_pipe,jpeg_pipe,webp_pipe,bmp_pipe'
const images: Record<string, string> = {
  '.png': 'png_pipe',
  '.jpeg': 'jpeg_pipe',
  '.jpg': 'jpeg_pipe',
  '.webp': 'webp_pipe',
  '.bmp': 'bmp_pipe',
}
export function input(path: string) {
  const fmt = images[extname(path).toLowerCase()]
  return [
    '-protocol_whitelist',
    'file',
    '-format_whitelist',
    formats,
    ...(fmt ? ['-f', fmt] : []),
    '-threads',
    '2',
    '-i',
    path,
  ]
}
export const base = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-xerror', '-filter_threads', '2']
export function processFor(
  program: string,
  args: string[],
  signal?: AbortSignal,
  onFrame?: (n: number) => void,
) {
  signal?.throwIfAborted()
  const proc = spawn(program, args, { windowsHide: true, stdio: 'pipe', shell: false })
  let log = '',
    error: Error | undefined,
    tail = ''
  const cancel = () => {
    proc.stdin.destroy()
    proc.stdout.destroy()
    if (proc.exitCode === null) proc.kill('SIGKILL')
  }
  signal?.addEventListener('abort', cancel, { once: true })
  proc.on('error', (e) => {
    error = e
  })
  proc.stdin.on('error', (e) => {
    error ??= e
  })
  proc.stderr.setEncoding('utf8')
  proc.stderr.on('data', (data: string) => {
    log = (log + data).slice(-3000)
    if (!onFrame) return
    const lines = (tail + data).split('\n')
    tail = lines.pop() ?? ''
    for (const line of lines) if (line.startsWith('frame=')) onFrame(Number(line.slice(6)))
  })
  const closed = new Promise<number | null>((ok) =>
    proc.once('close', (code) => {
      signal?.removeEventListener('abort', cancel)
      ok(code)
    }),
  )
  async function check() {
    const code = await closed
    signal?.throwIfAborted()
    if (code !== 0 || error)
      throw Error(program + ' failed · ' + (log.trim() || error?.message || 'exit ' + code))
  }
  return { proc, cancel, closed, check }
}
export async function collect(exe: string, args: string[], signal?: AbortSignal) {
  const job = processFor(exe, args, signal)
  job.proc.stdin.end()
  const data: Buffer[] = []
  let count = 0
  try {
    for await (const chunk of job.proc.stdout) {
      count += chunk.length
      if (count > 8 * 1024 * 1024) throw Error('Unexpectedly large command output')
      data.push(chunk)
    }
    await job.check()
    return Buffer.concat(data)
  } finally {
    job.cancel()
    await job.closed
  }
}
export function write(stream: Writable, bytes: Buffer) {
  return new Promise<void>((ok, fail) => stream.write(bytes, (e) => (e ? fail(e) : ok())))
}
// Never buffer an entire clip. Keep at most one partial pipe read in addition to the target.
export function byteReader(stream: Readable) {
  const chunks = stream[Symbol.asyncIterator]()
  let part = Buffer.alloc(0) as Buffer
  return async (target: Buffer) => {
    let offset = 0
    while (offset < target.length) {
      if (!part.length) {
        const item = await chunks.next()
        if (item.done) break
        part = item.value
      }
      const n = part.copy(target, offset, 0, target.length - offset)
      offset += n
      part = part.subarray(n)
    }
    return offset
  }
}
export interface StreamInfo {
  codec_type: string
  codec_name: string
  width: number
  height: number
  duration?: string
  start_time?: string
  sample_aspect_ratio?: string
  avg_frame_rate: string
  nb_frames?: string
  nb_read_frames?: string
  sample_rate?: string
  channels?: number
  side_data_list?: { rotation?: number }[]
  disposition?: { attached_pic?: number }
}
export async function probe(path: string, signal?: AbortSignal, count = false) {
  const data = await collect(
    ffprobe,
    [
      '-v',
      'error',
      ...(count ? ['-count_frames'] : []),
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      ...input(path),
    ],
    signal,
  )
  const result = JSON.parse(data.toString()) as {
    streams: StreamInfo[]
    format: { duration?: string; start_time?: string; format_name: string }
  }
  const v = result.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
  const a = result.streams.find((s) => s.codec_type === 'audio')
  const rotate = Math.abs(v?.side_data_list?.find((t) => t.rotation)?.rotation ?? 0) % 180 === 90
  const [sn, sd] = (v?.sample_aspect_ratio ?? '1:1').split(':').map(Number)
  const w = Math.round((v?.width ?? 0) * (sn / sd || 1)),
    h = v?.height ?? 0
  return {
    path,
    v,
    a,
    width: rotate ? h : w,
    height: rotate ? w : h,
    duration: Number(v?.duration || result.format.duration || a?.duration) || 0,
    format: result.format.format_name,
  }
}
export type Asset = Awaited<ReturnType<typeof probe>>
export type Assets = Map<string, Asset>
export async function localFile(root: string, src: string) {
  const dir = await realpath(root)
  let path: string
  try {
    path = await realpath(resolve(dir, src))
  } catch {
    throw Error('Missing media · relink ' + src)
  }
  const delta = relative(dir, path)
  if (!delta || delta.startsWith('..') || isAbsolute(delta) || !(await stat(path)).isFile())
    throw Error('Media outside the project folder · ' + src)
  return path
}
export async function inspect(p: Plan, root: string, o: Range, signal?: AbortSignal) {
  const assets: Assets = new Map()
  for (const c of p.clips) {
    if (!c.src || c.start >= o.to || c.start + c.frames <= o.from) continue
    const audio = o.audio && o.format !== 'png' && !c.mute && (c.kind === 'audio' || c.kind === 'video')
    if (!audio && (c.hidden || c.kind === 'audio')) continue
    const path = await localFile(root, c.src)
    if (!assets.has(c.src)) {
      try {
        assets.set(c.src, await probe(path, signal))
      } catch (err) {
        signal?.throwIfAborted()
        throw Error('Cannot read ' + c.src + ' · ' + String(err))
      }
    }
    const a = assets.get(c.src)!
    if (c.kind === 'audio' ? !a.a : !a.v) throw Error('No ' + c.kind + ' stream in ' + c.src)
    if (c.kind !== 'audio' && (!a.width || !a.height || a.width * a.height > 100000000))
      throw Error('Invalid or excessive image dimensions · ' + c.src)
    const until = c.trim + seconds(c.head + Math.min(c.frames, o.to - c.start), p.rate) * c.speed
    if (c.kind !== 'image' && a.duration && until > a.duration + seconds(1, p.rate) * c.speed + 0.002)
      throw Error(c.id + ' extends beyond its source media')
  }
  return assets
}
export async function readPlan(path: string) {
  if ((await stat(path)).size > 16 * 1024 * 1024) throw Error('Render plan too large')
  return parsePlan(JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, '')))
}
// Publish only complete files. Hard links fail atomically when a target already exists.
export async function savePlan(path: string, p: Plan) {
  const temp = resolve(dirname(path), '.' + randomUUID() + '.partial')
  try {
    await writeFile(temp, JSON.stringify(parsePlan(p), null, 2) + '\n', { flag: 'wx', flush: true })
    await link(temp, path)
  } finally {
    await unlink(temp).catch(() => {})
  }
}
