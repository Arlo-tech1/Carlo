import { splitCue, mergeCues } from '../ui/timeline.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlan } from '../src/plan.ts'
import { checkedEdit, propose, understand, phrases } from '../ui/assistantPlan.ts'
import { looks } from '../src/color.ts'
const p = parsePlan({
  schema: 'arlo.render/1',
  name: 'Spoken word',
  width: 1920,
  height: 1080,
  rate: { num: 24, den: 1 },
  clips: [
    { kind: 'video', src: 'act.mp4', id: 'a', start: 0, frames: 100 },
    { kind: 'image', src: 'cover.png', id: 'b', start: 100, frames: 4, locked: true },
    {
      kind: 'image',
      src: 'photo.png',
      id: 'c',
      start: 80,
      frames: 100,
      head: 10,
      keys: [{ property: 'scale', at: 15, value: 1.1 }],
    },
    { kind: 'audio', src: 'voice.wav', id: 'd', start: 10, frames: 70 },
    { kind: 'text', id: 'e', start: 10, frames: 2, text: 'A title' },
    { kind: 'image', src: 'small.png', id: 'f', start: 0, frames: 1, scale: 0.1 },
  ],
  captions: [
    { start: 0, end: 30, text: 'From here' },
    { start: 60, end: 115, text: 'Until there' },
  ],
})
test('A multi-part direction resolves to distinct, reviewable changes', () => {
  const ask =
    'Make this video cinematic, synchronise the subtitles with the speaker, add emotional transitions and colour-grade everything.'
  assert.deepEqual(understand(ask), ['cinema', 'dissolve', 'speech'])
  assert.deepEqual(understand('Warm cinematic look, punchy transitions, no subtitles'), ['amber', 'zoom'])
  assert.deepEqual(understand('Skip the transitions, keep the captions unchanged'), [])
  const scores = phrases.map((v) => (v.includes('golden') ? 0.6 : 0))
  assert.deepEqual(understand('sunlit landscape', scores), ['amber'])
  assert.deepEqual(understand('Don’t change the look', scores), [])
  assert.deepEqual(
    understand(
      'make something',
      phrases.map((v) => (v.includes('speaker') ? 0.85 : 0)),
    ),
    [],
  )
})
test('Proposals respect clip locks, existing scale keys, shot length, overlays and scope', () => {
  const next = checkedEdit({ p }, ['cinema', 'dissolve', 'push', 'rise', 'sound', 'highlight'])
  const [a, b, c, d, e, f] = next.clips
  assert.equal(a.grade, looks.Cinema)
  assert.equal(a.transition, 'dissolve')
  assert.deepEqual(
    a.keys.map((k) => k.at),
    [0, 99],
  )
  assert.equal(b, p.clips[1])
  assert.equal(c.keys, p.clips[2].keys)
  assert.equal(c.transition, 'cut')
  assert.equal(d.fadeIn, 11)
  assert.equal(e.intro, 2)
  assert.equal(f, p.clips[5])
  assert.equal(p.clips[0].grade, undefined)
  const one = checkedEdit({ p, ids: new Set(['f']) }, ['amber', 'wipe'])
  assert.equal(one.clips[0], p.clips[0])
  assert.equal(one.clips[5].grade, looks.Amber)
  assert.equal(one.clips[5].transition, 'cut')
  assert.throws(() => checkedEdit({ p, ids: new Set(['b']) }, ['amber']))
})
test('Only approved speech replacements change the captions inside the chosen clip', () => {
  const scope = {
    p,
    voice: p.clips[3],
    speech: [{ start: 12, end: 51, text: 'hello world', beats: [0, 0.7] }],
  }
  const { next } = propose(scope, ['speech', 'highlight'])
  assert.deepEqual(
    next.captions.map((c) => [c.start, c.end]),
    [
      [0, 10],
      [12, 51],
      [80, 115],
    ],
  )
  assert.deepEqual(next.captions[1].beats, [0, 0.7])
  assert.equal(checkedEdit(scope, ['highlight']).captions, p.captions)
  assert.throws(() => checkedEdit({ p }, ['speech']))
})

test('Measured word times survive splitting a caption and merging it again', () => {
  const cue = { start: 20, end: 120, text: 'one two three four', beats: [0, 0.1, 0.16, 0.8] }
  const [left, right] = splitCue(cue, 45)!
  assert.equal(left.text, 'one two three')
  const merged = mergeCues(left, right)
  assert.equal(merged.text, cue.text)
  assert.deepEqual(
    merged.beats?.map((v) => Math.round(100 * v)),
    [0, 10, 16, 80],
  )
  assert.deepEqual(understand('add dissolves, highlight captions'), ['dissolve', 'highlight'])
  assert.deepEqual(understand('Add soft transitions and highlight subtitles'), ['dissolve', 'highlight'])
  assert.deepEqual(understand('Add a slow push-in and sync the subtitles'), ['push', 'speech'])
})
