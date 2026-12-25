import type { Clip, Plan, Cue, Property } from '../src/plan.ts'
import { clamp, properties } from '../src/plan.ts'
export type Lane = { type: 'Visual' | 'Overlay' | 'Text' | 'Audio' | 'Captions'; items: Clip[] }
export function keyframeProperties(clip: Clip) {
  return properties.filter((property) =>
    property === 'volume'
      ? clip.kind === 'audio' || clip.kind === 'video'
      : clip.kind !== 'audio' && (!property.startsWith('mask') || !!clip.motionMask),
  )
}

export function canAddKeyframe(clip: Clip, property: Property, at: number) {
  return (
    !clip.locked &&
    clip.id !== 'Blank canvas' &&
    at >= clip.head &&
    at < clip.head + clip.frames &&
    clip.keys.length < 10000 &&
    !clip.keys.some((key) => key.property === property && key.at === at)
  )
}

// Pack sequential clips together. Keep independent overlays in their own lanes.
export function lanes(p: Plan): Lane[] {
  const rows: Lane[] = []
  const ends: number[] = []
  for (const c of [...p.clips].sort((a, b) => a.start - b.start)) {
    const type = c.kind === 'text' ? 'Text' : c.kind === 'audio' ? 'Audio' : 'Visual'
    let i = rows.findIndex(
      (row, i) =>
        (row.type === type || (type === 'Visual' && row.type === 'Overlay')) &&
        (ends[i] <= c.start ||
          (c.transition !== 'cut' &&
            c.head === 0 &&
            ends[i] <= c.start + c.overlap &&
            ends[i] < c.start + c.frames &&
            row.items.at(-1)!.start < c.start)),
    )
    if (i < 0) {
      i = rows.length
      rows.push({
        type: type === 'Visual' && rows.some((l) => l.type === type) ? 'Overlay' : type,
        items: [],
      })
    }
    rows[i].items.push(c)
    ends[i] = c.start + c.frames
  }
  if (p.captions.length) rows.push({ type: 'Captions', items: [] })
  const order = ['Visual', 'Overlay', 'Text', 'Captions', 'Audio']
  return rows.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
}
export type Edge = 'in' | 'out' | ''
export function adjust(c: Clip, edge: Edge, d: number): Clip {
  const elastic = c.kind === 'shape' || c.kind === 'image' || c.kind === 'text'
  if (edge === 'in') {
    d = clamp(d, Math.max(-c.start, -c.head), c.frames - 1)
    return { ...c, start: c.start + d, head: c.head + d, frames: c.frames - d }
  }
  if (edge === 'out') {
    d = clamp(d, 1 - c.frames, elastic ? 1e7 : c.tail)
    return { ...c, frames: c.frames + d, tail: Math.max(0, c.tail - d) }
  }
  return { ...c, start: Math.max(0, c.start + d) }
}
export function snapDelta(edges: number[], targets: number[], delta: number, tolerance: number) {
  let nearest = tolerance,
    offset = delta,
    guide: number | undefined
  for (const edge of edges)
    for (const t of targets) {
      const distance = Math.abs(t - edge - delta)
      if (distance <= nearest) {
        nearest = distance
        offset = t - edge
        guide = t
      }
    }
  return { offset, guide }
}

// Keep both boundaries within the free space between adjacent captions.
export function adjustCue(p: Plan, i: number, edge: Edge, offset: number, count: number): Cue {
  const cue = p.captions[i]
  const min = p.captions[i - 1]?.end ?? 0,
    max = p.captions[i + 1]?.start ?? count
  const d = clamp(
    offset,
    edge === 'out' ? cue.start + 1 - cue.end : min - cue.start,
    edge === 'in' ? cue.end - cue.start - 1 : max - cue.end,
  )
  return {
    ...cue,
    start: edge === 'out' ? cue.start : cue.start + d,
    end: edge === 'in' ? cue.end : cue.end + d,
  }
}
export function splitCue(cue: Cue, frame: number) {
  const words = cue.text.trim().split(/\s+/)
  if (words.length < 2 || frame <= cue.start || frame >= cue.end) return
  const ratio = (frame - cue.start) / (cue.end - cue.start)
  const beats = cue.beats?.length === words.length ? cue.beats : undefined
  const at = clamp(
    beats ? beats.filter((t) => t < ratio).length : Math.round(words.length * ratio),
    1,
    words.length - 1,
  )
  return [
    {
      ...cue,
      beats: beats?.slice(0, at).map((t) => clamp(t / ratio)),
      end: frame,
      text: words.slice(0, at).join(' '),
    },
    {
      ...cue,
      beats: beats?.slice(at).map((t) => clamp((t - ratio) / (1 - ratio))),
      start: frame,
      text: words.slice(at).join(' '),
    },
  ]
}

export function mergeCues(a: Cue, b: Cue): Cue {
  const span = b.end - a.start
  function offsets(c: Cue) {
    const words = c.text.trim().split(/\s+/)
    const times = c.beats?.length === words.length ? c.beats : words.map((_, i) => i / words.length)
    return times.map((t) => clamp((c.start - a.start + t * (c.end - c.start)) / span))
  }
  return {
    ...a,
    text: a.text + ' ' + b.text,
    end: b.end,
    beats: a.beats || b.beats ? [...offsets(a), ...offsets(b)] : undefined,
  }
}

// A user can close a visual gap without rippling a voice track, overlays or subtitles.
export function closeGap(p: Plan, row: Lane, i: number) {
  const left = row.items[i - 1]
  const end = left ? left.start + left.frames : 0
  const gap = row.items[i].start - end
  if (row.type !== 'Visual' || gap <= 0) return p
  const moving = new Set(row.items.slice(i))
  return { ...p, clips: p.clips.map((c) => (moving.has(c) ? { ...c, start: c.start - gap } : c)) }
}

export function positionClip(c: Clip, frame: number, x: number, y: number) {
  const at = frame - c.start + c.head
  let keys = c.keys
  const patch: Partial<Clip> = {}
  for (const k of ['x', 'y'] as const) {
    const value = k === 'x' ? x : y
    if (!keys.some((key) => key.property === k)) {
      patch[k] = value
      continue
    }
    const current = keys.find((key) => key.at === at && key.property === k)
    keys = current
      ? keys.map((key) => (key === current ? { ...key, value } : key))
      : [...keys, { at, property: k, value, ease: 'smooth' }]
  }
  return { ...c, ...patch, keys }
}
