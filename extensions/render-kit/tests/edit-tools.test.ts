import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlan, layer } from '../src/plan.ts'
import { positionClip } from '../ui/timeline.ts'
import {
  layout,
  retime,
  reverseKeys,
  contrast,
  blendHex,
  review,
  replaceLiteral,
  asLines,
  textActions,
  cueText,
  cueIssues,
  jumpTo,
  tapGrid,
  distinct,
} from '../ui/editTools.ts'
import { matchesWords } from '../ui/preferences.ts'
const rate = { num: 30, den: 1 }
const plan = parsePlan({
  schema: 'arlo.render/1',
  name: 'Workshop',
  width: 1080,
  height: 1920,
  rate,
  clips: [
    {
      kind: 'text',
      id: 'A',
      text: 'Your title',
      start: 0,
      frames: 90,
      color: '#101014',
      x: 0.2,
      keys: [
        { property: 'x', at: 0, value: 0.2, ease: 'in' },
        { property: 'x', at: 60, value: 0.8 },
      ],
    },
    { kind: 'text', id: 'B', text: 'Caption', start: 0, frames: 90, x: 0.35 },
    { kind: 'text', id: 'C', text: 'Demo', start: 0, frames: 90, x: 0.9 },
    { kind: 'audio', id: 'voice', src: 'demo.wav', start: 0, frames: 60, mute: true },
  ],
})
const a = plan.clips[0]
test('Timecode and relative jumps validate the whole requested position', () => {
  assert.equal(jumpTo('1:03.5', rate, 0, 2000), 1905)
  assert.equal(jumpTo('+1s', rate, 2, 100), 32)
  assert.equal(jumpTo('-2', rate, 4, 100), 2)
  assert.equal(jumpTo('30', rate, 50, 100), 30)
  assert.equal(jumpTo('1s', { num: 30000, den: 1001 }, 0, 60), 30)
  for (const value of ['1:67', '-10s', '1.2.3', '', '80']) assert.throws(() => jumpTo(value, rate, 0, 80))
})
test('Tempo grid is phase-locked to the range and never includes its end', () => {
  assert.deepEqual(tapGrid(rate, 9, 69, 120), [9, 24, 39, 54])
  assert.deepEqual(tapGrid({ num: 24000, den: 1001 }, 0, 100, 128), [0, 11, 22, 34, 45, 56, 67, 79, 90])
  assert.deepEqual(distinct([2, 1, 9, 2]), [1, 2, 9])
  assert.throws(() => tapGrid(rate, 0, 100, 0))
  assert.throws(() => tapGrid(rate, 0, 1e7, 300))
})
test('Literal replace treats patterns, special replacement strings and case as content', () => {
  assert.equal(replaceLiteral('A.+[b] a.+[B]', 'a.+[b]', '$&', false), '$& $&')
  assert.equal(replaceLiteral('One one', 'one', 'two', true), 'One two')
  assert.throws(() => replaceLiteral('abc', '', '', true))
  assert.ok(matchesWords('Lagos café de Carlo', 'CARLO cafe'))
  assert.equal(textActions['Clean spacing'](' Long  lines \n  stay '), 'Long lines\nstay')
  assert.equal(textActions['Sentence case']('hELLO. NEXT!'), 'Hello. Next!')
  assert.equal(asLines('Design meets the world').replace('\n', ' '), 'Design meets the world')
})
test('Caption transforms keep valid word timing and reject empty cues', () => {
  const c = { start: 0, end: 13, text: 'Go now', beats: [0, 0.4] }
  assert.deepEqual(cueText(c, 'Go today').beats, c.beats)
  assert.equal(cueText(c, 'Go there today').beats, undefined)
  assert.throws(() => cueText(c, '  '))
  const next = { ...c, start: 14, end: 25 }
  assert.deepEqual(cueIssues(next, 1, [c, next], rate), ['Very short', 'Repeated text', 'One-frame gap'])
})
test('Layout works on the evaluated frame and preserves keys on other frames', () => {
  const aligned = layout(plan.clips.slice(0, 3), 10, 'MaxX')
  const first = aligned.find((c) => c.id === 'A')!
  assert.equal(layer(first, 10).x, 0.9)
  assert.equal(layer(first, 60).x, 0.8)
  assert.equal(layer(first, 0).x, 0.2)
  assert.equal(a.keys.length, 2)
  const result = layout(plan.clips.slice(0, 3), 0, 'SpaceX')
  assert.equal(layer(result[1], 0).x, 0.55)
  assert.throws(() => layout([a], 0, 'CenterX'))
  assert.equal(positionClip(a, 10, 0.5, 0.3).keys.length, 3)
})
test('Reversal reflects easing and timing, and retiming rejects collisions', () => {
  const keys = reverseKeys(a)
  assert.equal(keys[0].ease, 'out')
  for (const at of [0, 10, 30, 60])
    assert.ok(Math.abs(layer({ ...a, keys }, at).x - layer(a, 60 - at).x) < 1e-6)
  assert.deepEqual(
    retime(a, 0.5, 5).map((k) => k.at),
    [5, 35],
  )
  assert.throws(() => retime(a, 0))
  assert.throws(() => retime(a, 1, -1))
  assert.throws(() => retime(a, 2))
})
test('Project checks report the relevant layer and silent mix without changing the plan', () => {
  const before = JSON.stringify(plan)
  const list = review(plan)
  assert.ok(list.some((n) => n.label.includes('muted')))
  assert.ok(list.some((n) => n.id === 'A' && n.label.includes('contrast')))
  assert.ok(list.some((n) => n.id === 'A' && n.label.includes('placeholder')))
  assert.equal(JSON.stringify(plan), before)
  assert.equal(contrast('#000000', '#ffffff'), 21)
  assert.equal(contrast('#fafafa', '#fafafa'), 1)
  assert.equal(blendHex('#ffffff', '#000000', 0.5), '#808080')
})
