import { clamp, layer, seconds, duration } from '../src/plan.ts'
import type { Clip, Plan, Cue, Key, Rate } from '../src/plan.ts'
import { positionClip } from './timeline.ts'

export const distinct = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)
export function jumpTo(value: string, rate: Rate, frame: number, count: number) {
  const val = value.trim()
  if (!/^[+-]?(?:\d+:){0,2}\d+(?:\.\d+)?s?$/i.test(val))
    throw Error('Use frame 30, 1.5s or 01:15.500. Prefix + or − for a relative jump.')
  const time = /[:.s]/i.test(val)
  const units = val
    .replace(/^[+-]|s$/gi, '')
    .split(':')
    .map(Number)
  if (units.slice(1).some((n) => n >= 60)) throw Error('Minutes and seconds must be less than 60.')
  const raw = units.reduce((n, v) => n * 60 + v, 0)
  const offset = Math.round(time ? (raw * rate.num) / rate.den : raw)
  const next = val.startsWith('-') ? frame - offset : val.startsWith('+') ? frame + offset : offset
  if (!Number.isSafeInteger(next) || next < 0 || next >= count)
    throw Error('Use a position between frames 0 and ' + (count - 1) + '.')
  return next
}
export function tapGrid(rate: Rate, start: number, end: number, bpm: number) {
  if (!Number.isFinite(bpm) || bpm < 20 || bpm > 400) throw Error('Enter a tempo between 20 and 400 BPM.')
  const every = (60 * rate.num) / rate.den / bpm
  const count = Math.ceil((end - start) / every)
  if (count > 10000) throw Error('Shorten the range to keep under 10,000 markers.')
  return distinct(
    Array.from({ length: count }, (_, i) => start + Math.round(i * every)).filter((n) => n < end),
  )
}
export function layout(clips: Clip[], frame: number, mode: string) {
  if (clips.length < 2) throw Error('Choose at least two visible layers.')
  const a = mode.endsWith('X') ? 'x' : 'y'
  const poses = clips.map((c) => ({ c, v: layer(c, frame) })).sort((p, q) => p.v[a] - q.v[a])
  const min = poses[0].v[a],
    max = poses.at(-1)!.v[a]
  return poses.map(({ c, v }, i) => {
    const n = mode.startsWith('Space')
      ? min + ((max - min) * i) / (poses.length - 1)
      : mode.startsWith('Min')
        ? min
        : mode.startsWith('Max')
          ? max
          : (min + max) / 2
    return positionClip(c, frame, a === 'x' ? n : v.x, a === 'y' ? n : v.y)
  })
}
export function replaceLiteral(content: string, find: string, replacement: string, matchCase: boolean) {
  if (!find) throw Error('Enter a search term first.')
  return content.replace(
    new RegExp(find.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&'), matchCase ? 'gu' : 'giu'),
    () => replacement,
  )
}
export const textActions: Record<string, (s: string) => string> = {
  Uppercase: (s) => s.toLocaleUpperCase(),
  Lowercase: (s) => s.toLocaleLowerCase(),
  'Sentence case': (s) => s.toLocaleLowerCase().replace(/(^|[.!?]\s+)\p{L}/gu, (s) => s.toLocaleUpperCase()),
  'Capitalize words': (s) => s.replace(/(^|\s)\p{L}/gu, (s) => s.toLocaleUpperCase()),
  'Clean spacing': (s) =>
    s
      .trim()
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ *\n */g, '\n'),
  'Remove empty lines': (s) =>
    s
      .split('\n')
      .filter((line) => line.trim())
      .join('\n'),
  'Join lines': (s) => s.replace(/\s*\n\s*/g, ' '),
  'One word per line': (s) => s.trim().split(/\s+/).join('\n'),
  'Fix punctuation spacing': (s) =>
    s.replace(/[ \t]+([,.;:!?])/g, '$1').replace(/([,;!?])(?=\p{L})/gu, '$1 '),
}
export function asLines(text: string) {
  const words = text.trim().split(/\s+/)
  if (words.length < 2) return text
  const mid = text.length / 2
  let best = 1,
    delta = Infinity,
    len = 0
  for (let i = 1; i < words.length; i++) {
    len += words[i - 1].length + 1
    if (Math.abs(len - mid) < delta) {
      best = i
      delta = Math.abs(len - mid)
    }
  }
  return words.slice(0, best).join(' ') + '\n' + words.slice(best).join(' ')
}
export function cueText(c: Cue, text: string): Cue {
  if (!text.trim()) throw Error('A caption would be empty. Change your replacement.')
  if (c.text === text) return c
  return {
    ...c,
    text,
    beats: c.text.trim().split(/\s+/).length === text.trim().split(/\s+/).length ? c.beats : undefined,
  }
}
export function cueIssues(c: Cue, i: number, cues: Cue[], rate: Rate) {
  const length = seconds(c.end - c.start, rate),
    lines = c.text.split('\n')
  const reasons: string[] = []
  if (length < 0.8) reasons.push('Very short')
  if (length > 7) reasons.push('Long duration')
  if (c.text.replace(/\s/g, '').length > 20 * length) reasons.push('Fast reading')
  if (lines.some((line) => line.length > 42)) reasons.push('Long line')
  if (lines.length > 2) reasons.push('More than two lines')
  if (i && cues[i - 1].text.trim().toLowerCase() === c.text.trim().toLowerCase())
    reasons.push('Repeated text')
  if (i && c.start - cues[i - 1].end === 1) reasons.push('One-frame gap')
  if (c.text.trim() !== c.text || /[ \t]{2,}/.test(c.text)) reasons.push('Extra spaces')
  return reasons
}
export function reverseKeys(c: Clip) {
  const keys: Key[] = []
  for (const prop of new Set(c.keys.map((k) => k.property))) {
    const group = c.keys.filter((k) => k.property === prop).sort((a, b) => a.at - b.at)
    const first = group[0].at,
      last = group.at(-1)!.at
    group.forEach((k, i) => {
      const incoming = group[i - 1]
      const e = incoming?.ease ?? 'linear',
        b = incoming?.curve
      keys.push({
        ...k,
        at: first + last - k.at,
        pathIn: k.pathOut,
        pathOut: k.pathIn,
        ease: e === 'in' ? 'out' : e === 'out' ? 'in' : e,
        curve: b ? { x1: 1 - b.x2, y1: 1 - b.y2, x2: 1 - b.x1, y2: 1 - b.y1 } : undefined,
      })
    })
  }
  return keys.sort((a, b) => a.at - b.at)
}
export function retime(c: Clip, factor: number, offset = 0) {
  const start = Math.min(...c.keys.map((k) => k.at))
  const keys = c.keys.map((k) => ({ ...k, at: start + Math.round((k.at - start) * factor) + offset }))
  if (
    keys.some((k) => k.at < 0 || k.at >= c.head + c.frames + c.tail) ||
    new Set(keys.map((k) => k.property + ':' + k.at)).size !== keys.length
  )
    throw Error('These keys would overlap or leave the source. Try a smaller change.')
  return keys
}
export function contrast(a: string, b: string) {
  const luminance = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((v, w, i) => {
      const n = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
      return v + w * (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
    }, 0)
  const one = luminance(a) + 0.05,
    two = luminance(b) + 0.05
  return Math.max(one, two) / Math.min(one, two)
}
export function blendHex(a: string, b: string, amount: number) {
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - amount) + parseInt(b.slice(i, i + 2), 16) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function review(p: Plan) {
  const length = duration(p)
  const audio = p.clips.filter((c) => c.kind === 'audio' || c.kind === 'video')
  const problems: { id?: string; label: string; n: number }[] = []
  const warn = (label: string, c?: Clip) =>
    problems.push({ label, id: c?.id, n: clamp(c?.start ?? 0, 0, length - 1) })
  if (
    audio.length &&
    (!p.master ||
      audio.every((c) => c.mute || (!c.volume && !c.keys.some((k) => k.property === 'volume' && k.value))))
  )
    warn('All source audio is muted or at zero')
  if (p.captions.length && !p.burn) warn('Captions will be separate')
  if (p.transparent && !p.design) warn('Real-time video may flatten transparency')
  if (p.beatMarkers?.some((n) => n >= length)) warn('Markers beyond the end')
  for (const c of p.clips) {
    if (c.id === 'Blank canvas') continue
    if (c.kind === 'audio' || c.kind === 'video') {
      if (!c.mute && c.volume * p.master > 1) warn('Gain above unity · listen for clipping', c)
      if (!c.mute && c.speed !== 1) warn('Retimed sound · use real-time export', c)
    }
    if (c.kind === 'audio') continue
    if (c.hidden) warn('Hidden layer', c)
    else if (!c.opacity && !c.keys.some((k) => k.property === 'opacity' && k.value))
      warn('Invisible layer', c)
    if (c.x < 0 || c.x > 1 || c.y < 0 || c.y > 1) warn('Center outside canvas', c)
    if (c.kind === 'text' && contrast(c.color, p.background) < 3) warn('Low contrast against base color', c)
    if (c.kind === 'text' && /^(your (text|title|name)|lorem ipsum|add (title|heading))/i.test(c.text ?? ''))
      warn('Possible placeholder', c)
    if (c.keys.some((k) => k.at < c.head || k.at >= c.head + c.frames)) warn('Keys outside visible trim', c)
  }
  return problems
}
