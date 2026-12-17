import { stat, mkdtemp, link, rm, writeFile, access } from 'node:fs/promises'
import { dirname, join, extname, resolve } from 'node:path'
import { setMaxListeners } from 'node:events'
import { performance } from 'node:perf_hooks'
import { mix } from './audio.ts'
import { base, collect, ffmpeg, input, inspect, probe, processFor, write } from './media.ts'
import { parsePlan, range, seconds } from './plan.ts'
import type { Plan, Range } from './plan.ts'
import { paint } from './compositor.ts'

export type Progress = {
  phase: 'checking' | 'mixing' | 'rendering' | 'verifying' | 'complete'
  frames: number
  encoded: number
  total: number
  seconds: number
  fraction: number
}
export type Request = {
  root: string
  output: string
  settings?: unknown
  signal?: AbortSignal
  progress?: (p: Progress) => void
}
function codecs(o: Range) {
  const proof = o.quality === 'proof',
    master = o.quality === 'master'
  if (o.format === 'webm')
    return [
      '-c:v',
      'libvpx-vp9',
      '-row-mt',
      '1',
      '-cpu-used',
      proof ? '7' : '4',
      '-b:v',
      '0',
      '-crf',
      proof ? '38' : master ? '18' : '28',
      '-c:a',
      'libopus',
      '-b:a',
      '160k',
    ]
  return [
    '-c:v',
    'libx264',
    '-preset',
    proof ? 'ultrafast' : master ? 'medium' : 'veryfast',
    '-crf',
    proof ? '25' : master ? '14' : '19',
    '-c:a',
    'aac',
    '-b:a',
    master ? '256k' : '192k',
    '-movflags',
    '+faststart',
  ]
}
export async function verify(path: string, p: Plan, o: Range, hasAudio: boolean, signal: AbortSignal) {
  const png = o.format === 'png'
  const file = await probe(path, signal, true)
  const v = file.v,
    a = file.a,
    n = o.to - o.from,
    d = seconds(n, p.rate)
  if (!v || v.width !== o.width || v.height !== o.height || Number(v.nb_read_frames) !== n)
    throw Error('Frame count or resolution failed verification')
  if (v.codec_name !== (png ? 'png' : o.format === 'webm' ? 'vp9' : 'h264'))
    throw Error('Unexpected video codec')
  if (!!a !== hasAudio) throw Error('Incorrect audio stream count')
  if (!png) {
    const [num, den] = v.avg_frame_rate.split('/').map(Number)
    if (
      Math.abs(num / den - p.rate.num / p.rate.den) > 0.001 ||
      Math.abs(file.duration - d) > Math.max(0.045, seconds(1, p.rate))
    )
      throw Error('Frame rate or duration failed verification')
    if (
      a &&
      (a.channels !== 2 ||
        Number(a.sample_rate) !== 48000 ||
        !Number(a.nb_read_frames) ||
        Math.abs(Number(a.duration ?? file.duration) - d) > 0.06)
    )
      throw Error('Audio duration or format mismatch')
  }
  await collect(
    ffmpeg,
    [...base, ...input(path), '-map', '0:V:0', '-map', '0:a?', '-f', 'null', '-'],
    signal,
  )
  return {
    frames: n,
    width: v.width,
    height: v.height,
    video: v.codec_name,
    audioCodec: a?.codec_name,
    seconds: png ? 0 : file.duration,
    bytes: (await stat(path)).size,
  }
}
export async function render(value: unknown, request: Request) {
  const p = parsePlan(value),
    o = range(p, request.settings ?? {})
  const target = resolve(request.output),
    total = o.to - o.from
  if (extname(target).toLowerCase() !== '.' + o.format)
    throw Error('Output extension must be .' + o.format)
  await access(target).then(
    () => {
      throw Error('Output already exists. Choose a new filename.')
    },
    (e) => {
      if (e.code !== 'ENOENT') throw e
    },
  )
  const controller = new AbortController(),
    signal = controller.signal
  setMaxListeners(0, signal)
  const abort = () => controller.abort(request.signal?.reason)
  request.signal?.throwIfAborted()
  request.signal?.addEventListener('abort', abort, { once: true })
  const started = performance.now()
  let frames = 0,
    encoded = 0,
    temp: string | undefined
  function update(phase: Progress['phase'], fraction: number) {
    request.progress?.({
      phase,
      frames,
      encoded,
      total,
      seconds: (performance.now() - started) / 1000,
      fraction,
    })
  }
  try {
    update('checking', 0)
    const assets = await inspect(p, request.root, o, signal)
    temp = await mkdtemp(join(dirname(target), '.arlo-'))
    const output = join(temp, 'render.' + o.format),
      audio = join(temp, 'mix.flac')
    const sound =
      o.format === 'png'
        ? { audio: false, peaks: [], clipped: 0 }
        : await mix(p, o, assets, audio, signal, (k) => update('mixing', k))
    signal.throwIfAborted()
    if (o.format === 'png') {
      await paint(p, o, assets, signal, async (canvas) => {
        await writeFile(output, await canvas.encode('png'))
        encoded = frames = 1
      })
    } else {
      const args = [
        ...base,
        '-progress',
        'pipe:2',
        '-stats_period',
        '0.2',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-video_size',
        o.width + 'x' + o.height,
        '-framerate',
        p.rate.num + '/' + p.rate.den,
        '-i',
        'pipe:0',
        ...(sound.audio ? ['-i', audio, '-map', '0:v', '-map', '1:a'] : ['-an']),
        '-vf',
        'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        ...codecs(o),
        '-threads',
        '4',
        output,
      ]
      const job = processFor(ffmpeg, args, signal, (n) => {
        encoded = n
        update('rendering', encoded / total)
      })
      job.proc.stdout.resume()
      try {
        await paint(p, o, assets, signal, async (canvas) => {
          try {
            await write(job.proc.stdin, canvas.data())
          } catch (e) {
            await job.check()
            throw e
          }
          frames++
          update('rendering', encoded / total)
        })
        job.proc.stdin.end()
        await job.check()
      } finally {
        job.cancel()
        await job.closed
      }
    }
    update('verifying', 0)
    const result = await verify(output, p, o, sound.audio, signal)
    signal.throwIfAborted()
    await link(output, target)
    update('complete', 1)
    return { ...result, ...sound, elapsed: (performance.now() - started) / 1000 }
  } finally {
    request.signal?.removeEventListener('abort', abort)
    controller.abort()
    if (temp) await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
