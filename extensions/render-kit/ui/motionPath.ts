import { channels, clamp, positionAt } from '../src/plan.ts'
import type { Clip, Key } from '../src/plan.ts'

export type MotionPoint = { at: number; x: number; y: number }
const axes = ['x', 'y'] as const

export function isMotionLayer(clip: Clip) {
  return !clip.hidden && clip.kind !== 'audio' && clip.id !== 'Blank canvas'
}

export function motionTimes(clip: Clip) {
  return [
    ...new Set(
      clip.keys.filter((key) => key.property === 'x' || key.property === 'y').map((key) => key.at),
    ),
  ].sort((a, b) => a - b)
}

export function motionPointKeys(clip: Clip, point: MotionPoint): Key[] | undefined {
  const { at, x, y } = point
  if (clip.locked || !isMotionLayer(clip) || at < clip.head || at >= clip.head + clip.frames) return
  const current = channels(clip)
  const times = motionTimes(clip)
  const previous = times.findLast((time) => time < at)
  const next = times.find((time) => time > at)
  const keys = clip.keys.map((key) => {
    if (key.at !== at || (key.property !== 'x' && key.property !== 'y')) return key
    return { ...key, value: clamp(key.property === 'x' ? x : y, -4, 5) }
  })
  for (const axis of axes) {
    const positions = clip.keys.filter((key) => key.property === axis)
    if (positions.some((key) => key.at === at)) continue
    // Starting a second axis should keep the neighboring points where they were.
    if (!positions.length) {
      const value = current(axis, at)
      for (const anchor of [previous, next]) {
        if (anchor !== undefined) keys.push({ property: axis, at: anchor, value, ease: 'linear' })
      }
    }
    const prior = positions.reduce<Key | undefined>(
      (best, key) => (key.at < at && (!best || key.at > best.at) ? key : best),
      undefined,
    )
    keys.push({ property: axis, at, value: clamp(point[axis], -4, 5), ease: prior?.ease ?? 'linear' })
  }
  return keys.length <= 10000 ? keys : undefined
}

export function motionTrace(clip: Clip) {
  const times = motionTimes(clip)
  if (!times.length) return ''
  const first = clip.head
  const last = first + clip.frames - 1
  const anchors = [first, ...times.filter((at) => at > first && at < last), last]
  const current = channels(clip)
  const sample = (at: number) => {
    const { x, y } = positionAt(clip, at, current)
    return x.toFixed(5) + ' ' + y.toFixed(5)
  }
  const subdivisions = Math.max(1, Math.min(8, Math.floor(1024 / anchors.length)))
  const points = [sample(first)]
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1]
    const length = anchors[i] - a
    const steps = Math.min(length, subdivisions)
    for (let j = 1; j <= steps; j++) points.push(sample(a + (length * j) / steps))
  }
  return 'M' + points.join('L')
}
