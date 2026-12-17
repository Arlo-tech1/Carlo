import { applyGrade } from './color.ts'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { draw, drawCue } from './graphics.ts'
import type { Canvas } from '@napi-rs/canvas'
import { fileURLToPath } from 'node:url'
import { evaluator, seconds } from './plan.ts'
import type { Layer, Plan, Range } from './plan.ts'
import { base, byteReader, ffmpeg, input, processFor } from './media.ts'
import type { Asset, Assets } from './media.ts'

for (const weight of [500, 700, 900]) {
  const location = new URL(
    '../node_modules/@fontsource/inter/files/inter-latin-' + weight + '-normal.woff2',
    import.meta.url,
  )
  if (!GlobalFonts.registerFromPath(fileURLToPath(location), 'ArloInter' + weight))
    throw Error('Missing bundled Inter font')
}
function decoder(l: Layer, a: Asset, p: Plan, o: Range, signal: AbortSignal) {
  const c = l.clip,
    still = c.kind === 'image'
  const count = still ? 1 : Math.min(c.start + c.frames, o.to) - c.start - l.at + c.head
  const seek = c.trim + seconds(l.at, p.rate) * c.speed
  const downsample = Math.min(
    1,
    Math.max(o.width / a.width, o.height / a.height) *
      Math.max(c.scale, ...c.keys.filter((k) => k.property === 'scale').map((k) => k.value)),
  )
  const w = Math.max(1, Math.round(a.width * downsample)),
    h = Math.max(1, Math.round(a.height * downsample))
  const filters = still
    ? []
    : [`fps=fps=${p.rate.num}/${p.rate.den}/${c.speed}:round=up:start_time=0:eof_action=pass`]
  filters.push('scale=' + w + ':' + h + ':flags=bicubic', 'setsar=1', 'format=rgba')
  const job = processFor(
    ffmpeg,
    [
      ...base,
      ...(!still && seek > 0 ? ['-noaccurate_seek', '-ss', seek.toFixed(9)] : []),
      ...input(a.path),
      '-an',
      '-map',
      '0:V:0',
      '-vf',
      filters.join(','),
      '-frames:v',
      String(count),
      '-fps_mode',
      'passthrough',
      '-threads',
      '2',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    signal,
  )
  job.proc.stdin.end()
  const read = byteReader(job.proc.stdout)
  const canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d'),
    pixels = ctx.createImageData(w, h)
  const buffer = Buffer.from(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength)
  let number = 0
  async function next() {
    if (still && number) return canvas
    const received = await read(buffer)
    if (received !== buffer.length) {
      await job.check()
      throw Error('Source ended early at frame ' + (l.at + number) + ' · ' + c.src)
    }
    if (c.grade) applyGrade(pixels.data, c.grade)
    ctx.putImageData(pixels, 0, 0)
    if (++number === count) {
      job.proc.stdout.resume()
      await job.check()
    }
    return canvas
  }
  return { job, next }
}
// Synchronous paint order is preserved even for concurrently decoded layers.
export async function paint(
  p: Plan,
  o: Range,
  assets: Assets,
  signal: AbortSignal,
  accept: (canvas: Canvas, n: number) => Promise<void>,
) {
  const canvas = createCanvas(o.width, o.height),
    ctx = canvas.getContext('2d')
  const evaluate = evaluator(p),
    pool = new Map<string, ReturnType<typeof decoder>>()
  try {
    for (let n = o.from; n < o.to; n++) {
      signal.throwIfAborted()
      const { layers, cue } = evaluate(n)
      const visible = layers.filter((l) => !l.clip.hidden && l.clip.kind !== 'audio')
      const ids = new Set(visible.map((l) => l.clip.id))
      for (const id of pool.keys()) if (!ids.has(id)) pool.delete(id)
      const sources = await Promise.all(
        visible.map((l) => {
          const c = l.clip
          if (!c.src) return undefined
          if (!pool.has(c.id)) pool.set(c.id, decoder(l, assets.get(c.src)!, p, o, signal))
          return pool.get(c.id)!.next()
        }),
      )
      ctx.save()
      ctx.scale(o.width / p.width, o.height / p.height)
      ctx.fillStyle = p.background
      if (p.transparent && o.format === 'png') ctx.clearRect(0, 0, p.width, p.height)
      else ctx.fillRect(0, 0, p.width, p.height)
      visible.forEach((l, i) => draw(ctx, l, p, sources[i]))
      drawCue(ctx, p, cue, n)
      ctx.restore()
      await accept(canvas, n)
    }
  } finally {
    for (const d of pool.values()) d.job.cancel()
    await Promise.all(Array.from(pool.values(), (d) => d.job.closed))
  }
}
