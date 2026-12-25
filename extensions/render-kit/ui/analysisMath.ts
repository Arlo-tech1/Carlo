import { seconds } from '../src/plan.ts'
import type { Clip, Rate } from '../src/plan.ts'
type Point = { x: number; y: number }

export function beatFrames(buffer: AudioBuffer, clip: Clip, rate: Rate) {
  const samples = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, ch) =>
    buffer.getChannelData(ch),
  )
  const hop = Math.round(buffer.sampleRate * 0.01)
  const from = Math.max(
    0,
    Math.floor((clip.trim + seconds(clip.head, rate) * clip.speed) * buffer.sampleRate),
  )
  const end = Math.min(
    buffer.length,
    from + Math.ceil(seconds(clip.frames, rate) * clip.speed * buffer.sampleRate),
  )
  const energy: number[] = []
  for (let i = from; i < end - hop; i += hop) {
    let sum = 0
    for (const channel of samples) for (let n = i; n < i + hop; n += 2) sum += channel[n] ** 2
    energy.push(Math.sqrt(sum / ((hop / 2) * samples.length)))
  }
  const novelty = energy.map((value, i) => Math.max(0, value - (energy[i - 3] ?? 0)))
  const beats: number[] = []
  let recent = 0
  let last = -Infinity
  for (let i = 0; i + 1 < novelty.length; i++) {
    const value = novelty[i]
    recent = recent * 0.96 + value * 0.04
    if (
      value < 0.008 ||
      value < recent * 2.8 ||
      value < (novelty[i - 1] ?? 0) ||
      value <= novelty[i + 1] ||
      ((i - last) * 0.01) / clip.speed < 0.22
    )
      continue
    const frame =
      clip.start + Math.round((((i * hop) / buffer.sampleRate / clip.speed) * rate.num) / rate.den)
    if (frame < clip.start + clip.frames) beats.push(frame)
    last = i
  }
  return [...new Set(beats)].slice(0, 10000)
}

export const patchRadius = 5
export function patch(gray: Float32Array, width: number, x: number, y: number) {
  const result: number[] = []
  for (let dy = -patchRadius; dy <= patchRadius; dy += 2)
    for (let dx = -patchRadius; dx <= patchRadius; dx += 2) result.push(gray[(y + dy) * width + x + dx])
  const mean = result.reduce((sum, n) => sum + n, 0) / result.length
  return result.map((v) => v - mean)
}

export function matchPoint(
  gray: Float32Array,
  width: number,
  height: number,
  point: Point,
  target: number[],
) {
  let best: (Point & { score: number }) | undefined
  const radius = 15
  const top = Math.max(patchRadius, point.y - radius),
    bottom = Math.min(height - patchRadius - 1, point.y + radius)
  const left = Math.max(patchRadius, point.x - radius),
    right = Math.min(width - patchRadius - 1, point.x + radius)
  const stride = patchRadius * 2 + 1
  const local = new Float32Array(stride * stride)
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      let i = 0,
        sum = 0
      for (let dy = -patchRadius; dy <= patchRadius; dy += 2)
        for (let dx = -patchRadius; dx <= patchRadius; dx += 2) {
          const value = gray[(y + dy) * width + x + dx]
          local[i++] = value
          sum += value
        }
      const mean = sum / i
      let cost = 0
      for (let j = 0; j < i; j++) cost += Math.abs(local[j] - mean - target[j])
      const score = cost / i + Math.hypot(x - point.x, y - point.y) * 0.08
      if (!best || score < best.score) best = { x, y, score }
    }
  return best
}
