import type { Clip, Plan, Rate, Cue } from '../src/plan.ts'
import { clamp, seconds, frames } from '../src/plan.ts'
import { decodeSound } from './audioTools.ts'
import { infer } from './inference.ts'
export type Token = { text: string; timestamp: [number, number | null] }
export function assembleWords(words: Token[], c: Clip, rate: Rate) {
  const cues: Cue[] = []
  const end = c.start + c.frames
  let group: { text: string; start: number; end: number }[] = []
  function flush() {
    if (!group.length) return
    const start = group[0].start,
      until = Math.max(start + 1, group.at(-1)!.end)
    cues.push({
      start,
      end: until,
      text: group.map((w) => w.text).join(' '),
      beats: group.map((w) => (w.start - start) / (until - start)),
    })
    group = []
  }
  const local = (s: number) => c.start + frames(s / c.speed, rate)
  for (const w of words ?? []) {
    const text = w.text.trim()
    if (!text || !Number.isFinite(w.timestamp[0])) continue
    const start = clamp(local(w.timestamp[0]), c.start, end)
    if (start >= end) break
    const prev = group.at(-1)
    if (
      prev &&
      start > prev.start &&
      (group.length >= 6 || start - prev.end > frames(0.48, rate) || /[.?!]$/.test(prev.text))
    ) {
      prev.end = clamp(prev.end, prev.start + 1, start)
      flush()
    }
    const at = Math.max(start, cues.at(-1)?.end ?? 0, group.at(-1)?.start ?? 0)
    if (at >= end) break
    group.push({
      text,
      start: at,
      end: clamp(local(w.timestamp[1] ?? w.timestamp[0] + 0.35), at + 1, end),
    })
  }
  flush()
  if (!cues.length) throw Error('No words detected. Try a clearer recording.')
  return cues
}
export async function transcribe(p: Plan, c: Clip, signal: AbortSignal, status: (s: string) => void) {
  status('Decoding audio…')
  const buffer = await decodeSound(c, 16000)
  signal.throwIfAborted()
  const start = Math.round((c.trim + seconds(c.head, p.rate) * c.speed) * 16000)
  const length = Math.min(Math.round(seconds(c.frames, p.rate) * c.speed * 16000), buffer.length - start)
  if (length < 1600) throw Error('Select a longer recording.')
  const samples = new Float32Array(length)
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const input = buffer.getChannelData(ch)
    for (let i = 0; i < length; i++) samples[i] += input[i + start] / buffer.numberOfChannels
  }
  status('Opening Whisper…')
  const words = await infer<Token[]>({ task: 'speech', samples }, signal, status)
  return assembleWords(words, c, p.rate)
}
export function spliceCues(cues: Cue[], c: Clip, generated: Cue[]) {
  const last = c.start + c.frames
  const keep = cues.flatMap((q) => {
    if (q.end <= c.start || q.start >= last) return [q]
    return [
      ...(q.start < c.start ? [{ ...q, end: c.start, beats: undefined }] : []),
      ...(q.end > last ? [{ ...q, start: last, beats: undefined }] : []),
    ]
  })
  return [...keep, ...generated].sort((a, b) => a.start - b.start)
}
