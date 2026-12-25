import { compositionClips } from './plan.ts'
import { base, byteReader, ffmpeg, input, processFor, write } from './media.ts'
import type { Plan, Range, Clip } from './plan.ts'
import { channels, clamp, sample } from './plan.ts'
import type { Assets } from './media.ts'

function tempo(speed: number) {
  const filters: string[] = []
  while (speed < 0.5) {
    filters.push('atempo=0.5')
    speed *= 2
  }
  while (speed > 2) {
    filters.push('atempo=2')
    speed /= 2
  }
  if (speed !== 1) filters.push('atempo=' + speed)
  return filters
}
export function gain(c: Clip, p: Plan) {
  const level = channels(c)
  const start = sample(c.start - c.head, p.rate),
    end = sample(c.start + c.frames + c.tail, p.rate)
  const fadeIn = sample(c.start - c.head + c.fadeIn, p.rate) - start
  const fadeOut = end - sample(c.start + c.frames + c.tail - c.fadeOut, p.rate)
  return (n: number) => {
    const f = ((n - start) * p.rate.num) / (48000 * p.rate.den)
    return (
      p.master *
      level('volume', f) *
      (fadeIn ? clamp((n - start) / fadeIn) : 1) *
      (fadeOut ? clamp((end - 1 - n) / fadeOut) : 1)
    )
  }
}
// The audio decoder sees the entire audible portion of a clip, keeping pitch when retimed.
// Slicing after tempo processing keeps partial exports on the same sample grid as the full mix.
export async function mix(
  p: Plan,
  o: Range,
  assets: Assets,
  path: string,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const origin = sample(o.from, p.rate),
    stop = sample(o.to, p.rate)
  const list = compositionClips(p)
    .filter((c) => !c.mute && c.src && assets.get(c.src)?.a && ['video', 'audio'].includes(c.kind))
    .map((c) => ({
      c,
      start: sample(c.start, p.rate),
      end: sample(c.start + c.frames, p.rate),
      level: gain(c, p),
    }))
    .filter((t) => t.start < stop && t.end > origin)
    .sort((a, b) => a.start - b.start)
  const peaks = Array.from({ length: Math.min(960, stop - origin) }, () => 0)
  if (!o.audio || !list.length) return { audio: false, peaks: [], clipped: 0 }
  const block = 4096
  const pending = new Map<
    string,
    { job: ReturnType<typeof processFor>; read: ReturnType<typeof byteReader> }
  >()
  const output = processFor(
    ffmpeg,
    [
      ...base,
      '-f',
      'f32le',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-i',
      'pipe:0',
      '-c:a',
      'flac',
      '-compression_level',
      '2',
      '-sample_fmt',
      's32',
      path,
    ],
    signal,
  )
  output.proc.stdout.resume()
  let clipped = 0,
    cursor = 0
  let active: typeof list = []
  const bytes = Buffer.alloc(block * 8),
    floats = new Float32Array(bytes.buffer, bytes.byteOffset, block * 2)
  const mixed = Buffer.alloc(block * 8),
    sum = new Float32Array(mixed.buffer, mixed.byteOffset, block * 2)
  try {
    for (let n = origin; n < stop; n += block) {
      signal.throwIfAborted()
      const limit = Math.min(n + block, stop)
      while (cursor < list.length && list[cursor].start < limit) active.push(list[cursor++])
      sum.fill(0)
      for (const { c, start, end, level } of active) {
        const first = Math.max(n, start),
          last = Math.min(limit, end)
        if (!pending.has(c.id)) {
          const file = assets.get(c.src!)!
          const sourceOrigin = sample(c.start - c.head, p.rate)
          const filters = [
            'aresample=48000:async=1:first_pts=0',
            ...tempo(c.speed),
            'atrim=start_sample=' +
              (first - sourceOrigin) +
              ':end_sample=' +
              (Math.min(end, stop) - sourceOrigin),
            'asetpts=PTS-STARTPTS',
          ]
          const job = processFor(
            ffmpeg,
            [
              ...base,
              '-ss',
              String(c.trim),
              ...input(file.path),
              '-map',
              '0:a:0',
              '-af',
              filters.join(','),
              '-ar',
              '48000',
              '-ac',
              '2',
              '-f',
              'f32le',
              'pipe:1',
            ],
            signal,
          )
          job.proc.stdin.end()
          pending.set(c.id, { job, read: byteReader(job.proc.stdout) })
        }
        const track = pending.get(c.id)!
        const count = await track.read(bytes.subarray(0, (last - first) * 8))
        if (count < (last - first) * 8) await track.job.check()
        for (let i = 0; i < count / 8; i++) {
          const at = (first + i - n) * 2,
            volume = level(first + i)
          sum[at] += floats[i * 2] * volume * (1 - Math.max(c.pan, 0))
          sum[at + 1] += floats[i * 2 + 1] * volume * (1 + Math.min(c.pan, 0))
        }
        if (last === Math.min(end, stop)) {
          track.job.proc.stdout.resume()
          await track.job.check()
          pending.delete(c.id)
        }
      }
      active = active.filter((t) => t.end > limit)
      for (let i = 0; i < (limit - n) * 2; i++) {
        const k = Math.floor(((n - origin + Math.floor(i / 2)) * peaks.length) / (stop - origin))
        if (!Number.isFinite(sum[i])) throw Error('Non-finite sample in source audio')
        if (Math.abs(sum[i]) > 1) clipped++
        sum[i] = clamp(sum[i], -1, 1)
        peaks[k] = Math.max(peaks[k], Math.abs(sum[i]))
      }
      await write(output.proc.stdin, mixed.subarray(0, (limit - n) * 8))
      progress((limit - origin) / (stop - origin))
    }
    output.proc.stdin.end()
    await output.check()
    return { audio: true, peaks, clipped }
  } finally {
    for (const track of pending.values()) track.job.cancel()
    output.cancel()
    await Promise.all([output.closed, ...Array.from(pending.values(), (t) => t.job.closed)])
  }
}
