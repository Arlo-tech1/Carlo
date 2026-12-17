import type { Clip, Cue } from '../src/plan.ts'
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
