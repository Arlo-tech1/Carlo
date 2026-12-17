import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  channels,
  clamp,
  duration,
  ease,
  evaluator,
  frames,
  parsePlan,
  range,
  sample,
  seconds,
} from '../src/plan.ts'
import { parseCues, writeCues } from '../src/subtitles.ts'
import { gain } from '../src/audio.ts'
const rate = { num: 30000, den: 1001 }
const base = { schema: 'arlo.render/1', name: 'Trip', width: 320, height: 180, rate }
const a = { id: 'a', src: 'a.mp4', kind: 'video', start: 0, frames: 100 }
const b = {
  id: 'b',
  src: 'b.mp4',
  kind: 'video',
  start: 90,
  frames: 110,
  transition: 'iris',
  overlap: 10,
}
const p = parsePlan({
  ...base,
  clips: [a, b],
  captions: [
    { start: 0, end: 48, text: 'One' },
    { start: 48, end: 73, text: 'Two' },
  ],
})
test('rational time, four hours, adjacent sample boundaries', () => {
  for (const num of [24000, 30000, 60000]) {
    const r = { num, den: 1001 }
    let total = 0
    for (let i = 0; i < 400000; i++) total += sample(i + 1, r) - sample(i, r)
    assert.equal(total, sample(400000, r))
    assert.equal(frames(seconds(934823, r), r), 934823)
  }
})
test('schema rejects absolute paths, NT devices, parent traversal and functions', () => {
  for (const src of [
    '/abs',
    '../file',
    'file:bad',
    'C:/bad',
    'LPT3',
    'con.mp4',
    'dir\\b',
    'dir//bad',
    'https://bad',
    'x./a',
  ]) {
    assert.throws(() => parsePlan({ ...base, clips: [{ ...a, src }] }))
  }
  assert.throws(() => parsePlan({ ...base, clips: [{ ...a, js: 'run()' }] }))
})
test('schema rejects invalid keys, overlaps, dimensions and unknown versions', () => {
  for (const change of [
    { width: 321 },
    { schema: 2 },
    { clips: [a, a] },
    { clips: [{ ...b, overlap: 1 }] },
    { clips: [{ ...a, keys: [{ property: 'opacity', value: 2, at: 9 }] }] },
    { captions: [{ start: 0, end: 300, text: 'Long' }] },
  ])
    assert.throws(() => parsePlan({ ...p, ...change }))
})
test('timeline uses exclusive ends, sorted depth, random seeks and exact transitions', () => {
  const at = evaluator(p)
  assert.equal(duration(p), 200)
  assert.equal(at(89).layers.length, 1)
  assert.equal(at(90).layers[1].transition, 0)
  assert.equal(at(99).layers[1].transition, 1)
  assert.deepEqual(
    at(100).layers.map((l) => l.clip.id),
    ['b'],
  )
  assert.equal(at(200).layers.length, 0)
  assert.equal(at(48).cue?.text, 'Two')
  assert.equal(at(47).cue?.text, 'One')
  assert.equal(at(73).cue, undefined)
  assert.equal(at(95).layers.length, 2)
})
test('keyframes sort by channel and clamp, interpolate using outgoing easing', () => {
  const c = parsePlan({
    ...base,
    clips: [
      {
        ...a,
        keys: [
          { property: 'x', value: 1, at: 50 },
          { property: 'x', value: 0, at: 30, ease: 'in' },
          { property: 'opacity', value: 0.7, at: 1 },
        ],
      },
    ],
  }).clips[0]
  const get = channels(c)
  assert.deepEqual(
    [get('x', 0), get('x', 40), get('x', 60), get('opacity', 40), get('y', 40)],
    [0, 0.25, 1, 0.7, 0.5],
  )
  assert.equal(ease(0.9, 'hold'), 0)
  assert.equal(ease(0.5, 'out'), 0.75)
  assert.equal(clamp(10, 0, 5), 5)
})
test('selected range, PNG at last frame and output scaling', () => {
  assert.equal(range(p, { format: 'png', from: 199 }).to, 200)
  assert.equal(range(p, { from: 30, to: 42, scale: 0.5 }).width, 160)
  for (const invalid of [
    { from: 200 },
    { from: 4, to: 4 },
    { from: -1 },
    { scale: 0.77 },
    { format: 'exe' },
  ])
    assert.throws(() => range(p, invalid))
})
test('SRT and VTT round trips with UTF-8, escaped markup, multiline text and offsets', () => {
  const cues = [
    { start: 7, end: 32, text: 'One & <two>\nỌ̀run' },
    { start: 32, end: 98, text: 'Second' },
  ]
  for (const fmt of ['srt', 'vtt'] as const) {
    const s = writeCues(cues, rate, fmt)
    assert.deepEqual(parseCues('\uFEFF' + s.replaceAll('\n', '\r\n'), rate), cues)
    assert.deepEqual(parseCues(writeCues(cues, rate, fmt, 19, 52), rate), [
      { ...cues[0], start: 0, end: 13 },
      { ...cues[1], start: 13, end: 33 },
    ])
  }
})
test('VTT settings, invalid and overlapping cue rejection', () => {
  assert.equal(
    parseCues('WEBVTT\n\nNOTE source\n\n00:01.000 --> 00:02.001 align:start\n<b>Hello</b>', rate)[0].text,
    'Hello',
  )
  for (const s of [
    '1\ninvalid',
    '00:02.000 --> 00:01.000\nX',
    '00:00.000 --> 00:01.000\nA\n\n00:00.500 --> 00:02.000\nB',
  ])
    assert.throws(() => parseCues(s, rate))
})
test('per-sample fades and keyframed gain', () => {
  const c = { ...p.clips[0], fadeIn: 5, fadeOut: 9, start: 10, volume: 0.5 }
  const level = gain(c, p)
  assert.equal(level(sample(10, rate)), 0)
  assert.equal(level(sample(15, rate)), 0.5)
  assert.equal(level(sample(110, rate) - 1), 0)
  const keyed = gain(
    {
      ...c,
      keys: [
        { property: 'volume', ease: 'linear', at: 0, value: 0 },
        { property: 'volume', ease: 'linear', at: 20, value: 1 },
      ],
    },
    p,
  )
  assert.ok(Math.abs(keyed(sample(20, rate)) - 0.5) < 0.001)
})
