import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlan, duration } from '../src/plan.ts'
import { adjust, adjustCue, lanes, snapDelta, splitCue, closeGap, positionClip } from '../ui/timeline.ts'
import demo from '../ui/demo.json' with { type: 'json' }
const plan = parsePlan(demo)
test('A transition shares a strip with its outgoing shot and simultaneous overlays stay accessible', () => {
  const rows = lanes(plan)
  assert.deepEqual(
    rows.map((r) => r.type),
    ['Visual', 'Overlay', 'Text', 'Captions', 'Audio'],
  )
  assert.equal(rows[0].items.length, 3)
  const raw = plan.clips.map((c) => ({ ...c, transition: 'cut' as const, overlap: 0 }))
  assert.ok(lanes({ ...plan, clips: raw }).filter((r) => r.type === 'Overlay').length >= 2)
})
test('Trimming preserves source time and stops at the media bounds', () => {
  const c = { ...plan.clips[0], kind: 'video' as const }
  const a = adjust(c, 'in', 15)
  assert.equal(a.head, 15)
  assert.equal(a.frames, c.frames - 15)
  assert.deepEqual(adjust(a, 'in', -100), c)
  const b = adjust(a, 'out', -4)
  assert.equal(adjust(b, 'out', 200).frames, a.frames)
  assert.equal(adjust(b, 'in', 500).frames, 1)
  assert.equal(adjust(b, '', -800).start, 0)
  assert.equal(adjust(plan.clips[0], 'out', 24).frames, c.frames + 24)
})
test('Snap handles both ends, prefers the nearest target and permits bypass', () => {
  assert.deepEqual(snapDelta([20, 50], [25, 58], 7, 3), { offset: 8, guide: 58 })
  assert.deepEqual(snapDelta([20, 50], [25, 58], 7, -1), { offset: 7, guide: undefined })
})
test('Caption edits stop at adjacent cues, remain non-empty and preserve words', () => {
  const [a, b, c] = plan.captions,
    n = duration(plan)
  assert.equal(adjustCue(plan, 1, 'in', -200, n).start, a.end)
  assert.equal(adjustCue(plan, 1, '', 200, n).end, c.start)
  assert.equal(adjustCue(plan, 1, 'out', -200, n).end, b.start + 1)
  assert.equal(adjustCue(plan, 2, 'out', 800, n).end, n)
  const parts = splitCue(b, b.start + 10)!
  assert.equal(parts[0].end, parts[1].start)
  assert.equal(parts.map((v) => v.text).join(' '), b.text)
  assert.equal(splitCue(b, b.end), undefined)
  assert.equal(splitCue({ ...b, text: 'Hi' }, b.start + 1), undefined)
})

test('Closing a gap shifts only later shots on the visual lane', () => {
  const clips = plan.clips.map((c, i) => (i === 2 ? { ...c, start: c.start + 36 } : c))
  const changed = { ...plan, clips }
  const closed = closeGap(changed, lanes(changed)[0], 2)
  assert.equal(closed.clips[2].start, 174)
  assert.equal(closed.clips[5], plan.clips[5])
  assert.equal(closed.captions, plan.captions)
  assert.deepEqual(closed.clips.slice(0, 2), plan.clips.slice(0, 2))
})
test('Dragging a title updates its position at the correct source frame and keeps other motion', () => {
  const c = plan.clips[3]
  const moving = {
    ...c,
    head: 10,
    start: 24,
    frames: c.frames - 10,
    keys: [...c.keys, { property: 'x' as const, at: 0, value: 0, ease: 'smooth' as const }],
  }
  const next = positionClip(moving, 30, 0.8, 0.4)
  assert.equal(next.y, 0.4)
  assert.equal(next.keys.at(-1)?.at, 16)
  assert.equal(next.keys.at(-1)?.value, 0.8)
  assert.equal(positionClip(next, 30, 0.7, 0.5).keys.length, next.keys.length)
  assert.deepEqual(next.keys.slice(0, -1), moving.keys)
})
