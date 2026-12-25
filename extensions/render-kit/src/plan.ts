import { gradeSchema } from './color.ts'
import { z } from 'zod'

const index = z.int().min(0).max(2147483647)
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const ratio = z.number().min(0).max(1)
const id = z.string().trim().min(1).max(200)
const file = z
  .string()
  .max(1024)
  .refine(
    (p) =>
      p
        .split('/')
        .every(
          (segment) =>
            segment &&
            segment !== '.' &&
            segment !== '..' &&
            !/[\\<>:"|?*\p{Cc}]/u.test(segment) &&
            !/[ .]$/.test(segment) &&
            !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(segment),
        ),
    'Use a relative media path with forward slashes',
  )
export const effects = ['cut', 'dissolve', 'wipe', 'slide', 'iris', 'zoom', 'tear'] as const
export const animations = ['none', 'fade', 'rise', 'pop', 'typewriter', 'tracking', 'slide'] as const
export const easings = ['linear', 'hold', 'in', 'out', 'smooth'] as const
export const properties = ['x', 'y', 'scale', 'rotation', 'opacity', 'volume'] as const
export type Property = (typeof properties)[number]
const ranges = {
  x: z.number().min(-4).max(5),
  y: z.number().min(-4).max(5),
  scale: z.number().min(0.001).max(20),
  rotation: z.number().min(-36000).max(36000),
  opacity: ratio,
  volume: z.number().min(0).max(4),
}
const motion = z
  .strictObject({
    property: z.enum(properties),
    at: index,
    value: z.number(),
    ease: z.enum(easings).default('linear'),
  })
  .refine((k) => ranges[k.property].safeParse(k.value).success, 'Keyframe value out of bounds')
const media = z
  .strictObject({
    id,
    kind: z.enum(['video', 'image', 'audio', 'text', 'shape']),
    shape: z.enum(['rectangle', 'triangle', 'ellipse']).optional(),
    w: z.int().min(1).max(16384).optional(),
    h: z.int().min(1).max(16384).optional(),
    blend: z
      .enum([
        'source-over',
        'multiply',
        'screen',
        'overlay',
        'soft-light',
        'darken',
        'lighten',
        'difference',
      ])
      .optional(),
    mask: z.enum(['none', 'circle', 'rounded', 'diamond', 'oval']).optional(),
    src: file.optional(),
    text: z.string().max(5000).optional(),
    start: index,
    frames: index.positive(),
    head: index.default(0),
    tail: index.default(0),
    group: id.optional(),
    locked: z.boolean().optional(),
    trim: z.number().min(0).max(1e8).default(0),
    speed: z.number().min(0.125).max(8).default(1),
    x: ranges.x.default(0.5),
    y: ranges.y.default(0.5),
    scale: ranges.scale.default(1),
    rotation: ranges.rotation.default(0),
    opacity: ratio.default(1),
    fit: z.enum(['contain', 'cover']).default('contain'),
    crop: z
      .object({
        x: ratio,
        y: ratio,
        width: z.number().min(0.05).max(1),
        height: z.number().min(0.05).max(1),
      })
      .refine(
        (c) => c.x + c.width <= 1.000001 && c.y + c.height <= 1.000001,
        'Crop extends outside source',
      )
      .optional(),
    volume: ranges.volume.default(1),
    pan: z.number().min(-1).max(1).default(0),
    mute: z.boolean().default(false),
    hidden: z.boolean().default(false),
    fadeIn: index.default(0),
    fadeOut: index.default(0),
    grade: gradeSchema.optional(),
    brightness: z.number().min(0).max(3).default(1),
    contrast: z.number().min(0).max(3).default(1),
    saturation: z.number().min(0).max(3).default(1),
    fontFile: file.optional(),
    fontLabel: z.string().max(140).optional(),
    font: z
      .string()
      .max(100)
      .regex(/^[A-Za-z0-9 _-]+$/)
      .optional(),
    color: color.default('#ffffff'),
    size: z.number().min(1).max(2000).default(86),
    lineHeight: z.number().min(0.5).max(3).optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
    tracking: z.number().min(-50).max(200).default(0),
    animation: z.enum(animations).default('none'),
    intro: index.default(0),
    transition: z.enum(effects).default('cut'),
    overlap: index.default(0),
    keys: z.array(motion).max(10000).default([]),
  })
  .superRefine((clip, ctx) => {
    function fail(message: string) {
      ctx.addIssue({ code: 'custom', message: clip.id + ' · ' + message })
    }
    if (clip.kind === 'shape') {
      if (!clip.shape || !clip.w || !clip.h || clip.src) fail('Invalid shape')
    } else if (clip.kind === 'text' ? !clip.text?.trim() || clip.src !== undefined : !clip.src)
      fail('Missing text or invalid source')
    const span = clip.frames + clip.head + clip.tail
    if (clip.overlap > span || clip.intro > span || clip.fadeIn + clip.fadeOut > span)
      fail('Effect or fade exceeds clip')
    if (clip.transition !== 'cut' && clip.overlap < 2) fail('A transition needs at least two frames')
    const seen = new Set<string>()
    for (const key of clip.keys) {
      const name = key.property + key.at
      if (key.at >= span || seen.has(name)) fail('Duplicate or out-of-range keyframe')
      seen.add(name)
    }
  })
export const planSchema = z
  .strictObject({
    schema: z.literal('arlo.render/1'),
    name: id,
    width: z.int().min(2).max(8192).multipleOf(2),
    height: z.int().min(2).max(8192).multipleOf(2),
    rate: z
      .strictObject({ num: z.int().min(1).max(240000), den: z.int().min(1).max(10000) })
      .refine((r) => r.num / r.den >= 1 && r.num / r.den <= 240, 'Invalid frame rate'),
    design: z.boolean().optional(),
    motionGraphics: z.boolean().optional(),
    transparent: z.boolean().optional(),
    background: color.default('#101014'),
    clips: z.array(media).min(1).max(50000),
    captions: z
      .array(
        z.strictObject({
          start: index,
          end: index,
          text: z.string().trim().min(1).max(4000),
          beats: z.array(ratio).max(4000).optional(),
        }),
      )
      .max(100000)
      .default([]),
    captionStyle: z.enum(['cinema', 'boxed', 'bold', 'gold']).default('cinema'),
    highlight: z.boolean().optional(),
    accent: color.optional(),
    captionSize: z.number().min(4).max(600).optional(),
    burn: z.boolean().default(true),
    master: z.number().min(0).max(2).default(1),
  })
  .superRefine((p, ctx) => {
    const ids = new Set<string>()
    let length = 0
    for (const c of p.clips) {
      if (ids.has(c.id)) ctx.addIssue({ code: 'custom', message: 'Duplicate layer ID ' + c.id })
      ids.add(c.id)
      length = Math.max(length, c.start + c.frames)
    }
    let previous = 0
    for (const [i, c] of p.captions.entries()) {
      if (c.start < previous || c.end <= c.start || c.end > length)
        ctx.addIssue({
          code: 'custom',
          message: 'Cue ' + (i + 1) + ' overlaps or is outside the timeline',
        })
      previous = c.end
    }
  })
export type Plan = z.infer<typeof planSchema>
export type Clip = Plan['clips'][number]
export type Cue = Plan['captions'][number]
export type Rate = Plan['rate']
export type Key = Clip['keys'][number]
export const parsePlan = (input: unknown): Plan => planSchema.parse(input)
export function duration(p: Plan) {
  return p.clips.reduce((n, c) => Math.max(n, c.start + c.frames), 0)
}
export const seconds = (n: number, r: Rate) => (n * r.den) / r.num
export const frames = (s: number, r: Rate) => Math.round((s * r.num) / r.den)
export const sample = (n: number, r: Rate) => Math.round((n * r.den * 48000) / r.num)
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function ease(t: number, mode: Key['ease']) {
  switch (mode) {
    case 'hold':
      return t >= 1 ? 1 : 0
    case 'in':
      return t * t
    case 'out':
      return 1 - (1 - t) ** 2
    case 'smooth':
      return t * t * (3 - 2 * t)
    default:
      return t
  }
}
export function tween(keys: Key[], at: number, fallback: number) {
  if (!keys.length) return fallback
  if (at <= keys[0].at) return keys[0].value
  let left = 0,
    right = keys.length
  while (right - left > 1) {
    const m = (left + right) >> 1
    if (keys[m].at <= at) left = m
    else right = m
  }
  const a = keys[left],
    b = keys[right]
  return b ? a.value + (b.value - a.value) * ease((at - a.at) / (b.at - a.at), a.ease) : a.value
}
export function channels(clip: Clip) {
  const groups: Partial<Record<Property, Key[]>> = {}
  for (const k of clip.keys) (groups[k.property] ??= []).push(k)
  for (const list of Object.values(groups)) list.sort((a, b) => a.at - b.at)
  return (key: Property, at: number) => (groups[key] ? tween(groups[key], at, clip[key]) : clip[key])
}
export function layer(c: Clip, n: number, get = channels(c)) {
  const at = n - c.start + c.head
  const value = (key: Property) => get(key, at)
  return {
    clip: c,
    at,
    x: value('x'),
    y: value('y'),
    rotation: value('rotation'),
    scale: value('scale'),
    opacity: value('opacity'),
    volume: value('volume'),
    transition: c.transition === 'cut' ? 1 : ease(clamp(at / (c.overlap - 1)), 'smooth'),
    intro: c.intro < 2 ? 1 : clamp(at / (c.intro - 1)),
  }
}
export type Layer = ReturnType<typeof layer>
export function cueAt(cues: Cue[], n: number) {
  let i = 0,
    j = cues.length
  while (i < j) {
    const m = (i + j) >> 1
    if (cues[m].end <= n) i = m + 1
    else j = m
  }
  return cues[i]?.start <= n ? cues[i] : undefined
}
// A monotonic cursor only scans new and active clips. A backwards seek rebuilds the active set.
export function evaluator(p: Plan) {
  const order = p.clips.map((c, i) => ({ c, i, get: channels(c) })).sort((a, b) => a.c.start - b.c.start)
  let next = 0,
    previous = -1,
    active: typeof order = []
  return (n: number) => {
    if (n < previous) {
      next = 0
      active = []
    }
    previous = n
    active = active.filter(({ c }) => n < c.start + c.frames)
    while (next < order.length && order[next].c.start <= n) {
      const item = order[next++]
      if (n < item.c.start + item.c.frames) active.push(item)
    }
    return {
      layers: active.sort((a, b) => a.i - b.i).map(({ c, get }) => layer(c, n, get)),
      cue: p.burn ? cueAt(p.captions, n) : undefined,
    }
  }
}
export const optionsSchema = z.strictObject({
  format: z.enum(['mp4', 'webm', 'mov', 'png']).default('mp4'),
  from: index.default(0),
  to: index.optional(),
  scale: z.union([z.literal(1), z.literal(0.5), z.literal(0.25), z.literal(2)]).default(1),
  quality: z.enum(['proof', 'balanced', 'master']).default('balanced'),
  audio: z.boolean().default(true),
})
export type Settings = z.infer<typeof optionsSchema>
export function dimensions(p: Plan, scale: number) {
  const dim = (x: number) => Math.max(2, Math.round((x * scale) / 2) * 2)
  return { width: dim(p.width), height: dim(p.height) }
}
export function range(p: Plan, settings: unknown) {
  const o = optionsSchema.parse(settings),
    to = o.format === 'png' ? o.from + 1 : (o.to ?? duration(p))
  if (o.from >= to || to > duration(p)) throw Error('Choose a non-empty range inside the composition')
  const size = dimensions(p, o.scale)
  if (Math.max(size.width, size.height) > 8192)
    throw Error('Output exceeds the supported 8192 px dimension')
  return { ...o, ...size, to }
}
export type Range = ReturnType<typeof range>
