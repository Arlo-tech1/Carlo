import { parsePlan, seconds, channels, clamp } from '../src/plan.ts'
import type { Clip, Plan } from '../src/plan.ts'
export function unique(p: Plan, label: string) {
  return uniqueLayerName(new Set(p.clips.map((c) => c.id)), label)
}
export function uniqueLayerName(ids: ReadonlySet<string>, label: string) {
  const base = label.slice(0, 175)
  let id = base,
    n = 2
  while (ids.has(id)) id = base + ' ' + n++
  return id
}
export function selectedSet(p: Plan, id: string, extra: string[] = []) {
  const ids = new Set([id, ...extra])
  const groups = new Set(p.clips.filter((c) => ids.has(c.id) && c.group).map((c) => c.group))
  return p.clips.filter((c) => ids.has(c.id) || (!!c.group && groups.has(c.group)))
}
export function moveClips(p: Plan, items: Clip[], delta: number) {
  if (items.some((c) => c.locked)) throw Error('Unlock the selected clips to move them.')
  const d = Math.max(-Math.min(...items.map((c) => c.start)), delta)
  return p.clips.map((c) => (items.includes(c) ? { ...c, start: c.start + d } : c))
}
export function checkLocks(p: Plan, clips: Clip[]) {
  for (const c of p.clips) {
    if (!c.locked) continue
    const other = clips.find((v) => v.id === c.id)
    if (!other || (other !== c && JSON.stringify(other) !== JSON.stringify(c)))
      throw Error('Unlock ' + c.id + ' before editing it.')
  }
}
export function retime(p: Plan, c: Clip, rates: number[]) {
  if (c.locked || !['video', 'audio'].includes(c.kind) || rates.length > c.frames || !rates.length)
    throw Error('Choose a longer, unlocked video or sound clip.')
  if (rates.some((v) => v < 0.25 || v > 4 || !Number.isFinite(v)))
    throw Error('Choose a speed between 0.25× and 4×.')
  const read = channels(c)
  const spans: Clip[] = []
  let start = c.start
  const group = rates.length > 1 ? c.group || crypto.randomUUID() : c.group
  for (const [i, speed] of rates.entries()) {
    const a = Math.round((i * c.frames) / rates.length),
      b = Math.round(((i + 1) * c.frames) / rates.length)
    const frames = Math.round(((b - a) * c.speed) / speed)
    if (frames < 1) throw Error('This shot is too short for that speed change.')
    const first = c.head + a,
      last = c.head + b
    const keys: Clip['keys'] = []
    for (const property of new Set(c.keys.map((k) => k.property))) {
      for (const at of new Set([
        first,
        ...c.keys.filter((k) => k.property === property && k.at >= first && k.at < last).map((k) => k.at),
        last - 1,
      ])) {
        const frame = clamp(Math.round(((at - first) * frames) / (b - a)), 0, frames - 1)
        if (keys.some((k) => k.at === frame && k.property === property)) continue
        keys.push({
          property,
          at: frame,
          value: read(property, at),
          ease: c.keys.find((k) => k.property === property && k.at === at)?.ease ?? 'linear',
        })
      }
    }
    const overlap = i
      ? 0
      : Math.min(frames, Math.round((Math.max(0, c.overlap - c.head) * c.speed) / speed))
    const fadeIn = i
      ? 0
      : Math.min(frames, Math.round((Math.max(0, c.fadeIn - c.head) * c.speed) / speed))
    spans.push({
      ...c,
      id: i
        ? unique({ ...p, clips: [...p.clips, ...spans] }, c.id.slice(0, 150) + ' ramp ' + (i + 1))
        : c.id,
      start,
      frames,
      speed,
      group,
      keys,
      head: 0,
      tail: 0,
      trim: c.trim + seconds(first, p.rate) * c.speed,
      overlap,
      transition: overlap < 2 ? 'cut' : c.transition,
      fadeIn,
      fadeOut:
        i === rates.length - 1
          ? Math.min(frames - fadeIn, Math.round((Math.max(0, c.fadeOut - c.tail) * c.speed) / speed))
          : 0,
    })
    start += frames
  }
  const clips = p.clips.toSpliced(p.clips.indexOf(c), 1, ...spans)
  try {
    return parsePlan({ ...p, clips }).clips
  } catch {
    throw Error('Shorten the last caption first or add a longer background.')
  }
}
