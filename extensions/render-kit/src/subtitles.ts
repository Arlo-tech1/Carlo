import { frames, seconds } from './plan.ts'
import type { Cue, Rate } from './plan.ts'

export function clock(n: number, r: Rate, sep = '.') {
  const t = Math.round(seconds(n, r) * 1000)
  const pad = (n: number, width = 2) => String(n).padStart(width, '0')
  return (
    [Math.floor(t / 3600000), Math.floor(t / 60000) % 60, Math.floor(t / 1000) % 60]
      .map((x) => pad(x))
      .join(':') +
    sep +
    pad(t % 1000, 3)
  )
}
function timestamp(s: string, r: Rate) {
  const m = /^(?:(\d+):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(s)
  if (!m) throw Error('Invalid subtitle time ' + s)
  return frames(Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000, r)
}
export function parseCues(input: string, r: Rate): Cue[] {
  const result: Cue[] = []
  for (const block of input
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .trim()
    .split(/\n[ \t]*\n+/)) {
    if (/^(WEBVTT|NOTE|STYLE|REGION)(\s|$)/.test(block)) continue
    const lines = block.split('\n')
    const i = lines.findIndex((l) => l.includes('-->'))
    if (i < 0 || i > 1) throw Error('Missing subtitle time at cue ' + (result.length + 1))
    const [a, b] = lines[i].split('-->').map((s) => s.trim().split(/\s/)[0])
    const start = timestamp(a, r),
      end = timestamp(b, r)
    const text = lines
      .slice(i + 1)
      .join('\n')
      .replace(/<\/?(i|b|u|c|v)([ .][^>]*)?>/gi, '')
      .replace(/&(lt|gt|amp);/g, (s) => (s === '&lt;' ? '<' : s === '&gt;' ? '>' : '&'))
      .trim()
    if (!text || end <= start || start < (result.at(-1)?.end ?? 0))
      throw Error('Empty, reversed or overlapping cue ' + (result.length + 1))
    result.push({ start, end, text })
  }
  if (!result.length) throw Error('No subtitle cues found')
  return result
}
export function writeCues(cues: Cue[], rate: Rate, format: 'srt' | 'vtt', from = 0, to = Infinity) {
  const vtt = format === 'vtt',
    stamp = (n: number) => clock(n - from, rate, vtt ? '.' : ',')
  return (
    (vtt ? 'WEBVTT\n\n' : '') +
    cues
      .filter((c) => c.end > from && c.start < to)
      .map((c, i) => {
        const text = c.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        return (
          (vtt ? '' : i + 1 + '\n') +
          stamp(Math.max(from, c.start)) +
          ' --> ' +
          stamp(Math.min(to, c.end)) +
          '\n' +
          text +
          '\n'
        )
      })
      .join('\n')
  )
}
