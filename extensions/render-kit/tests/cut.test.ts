import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlan } from '../src/plan.ts'
import { retime, selectedSet, moveClips, checkLocks } from '../ui/cut.ts'
import { changeLayer } from '../src/edits.ts'
const p = parsePlan({
  schema: 'arlo.render/1',
  width: 1280,
  height: 720,
  rate: { num: 30, den: 1 },
  name: 'Performance',
  clips: [
    { kind: 'video', id: 'shot', src: 'first.mp4', frames: 120, start: 0, head: 15, group: 'scene' },
    { kind: 'audio', id: 'speech', src: 'voice.wav', frames: 120, start: 10, group: 'scene' },
    { kind: 'text', id: 'title', text: 'Chapter', frames: 60, start: 0, locked: true },
  ],
})
test('Removing the final picture leaves an empty canvas ready for new media', () => {
  const one = parsePlan({ ...p, clips: [p.clips[0]], captions: [] })
  const empty = changeLayer(one, 'shot', { type: 'delete' }).plan
  assert.equal(empty.clips[0].id, 'Blank canvas')
  assert.equal(empty.clips[0].hidden, true)
  assert.equal(empty.clips[0].src, undefined)
  assert.equal(changeLayer(empty, 'Blank canvas', { type: 'delete' }).plan, empty)
  assert.equal(
    changeLayer(empty, 'Blank canvas', { type: 'title', text: 'New', at: 0 }).plan.clips.length,
    1,
  )
})
test('Speed ramps preserve the source clock and cut away from existing trim', () => {
  const [a, b] = retime(p, p.clips[0], [0.5, 2])
  assert.deepEqual([a.start, a.trim, a.frames, b.start, b.trim, b.frames], [0, 0.5, 120, 120, 2.5, 30])
  assert.equal(b.group, a.group)
  assert.equal(retime(p, p.clips[0], [0.5])[0].frames, 240)
})
test('Group movement preserves offsets and locks protect all edit paths', () => {
  const clips = selectedSet(p, 'shot')
  assert.equal(clips.length, 2)
  const result = moveClips(p, clips, 30)
  assert.deepEqual(
    result.map((c) => c.start),
    [30, 40, 0],
  )
  checkLocks(p, result)
  assert.throws(() => checkLocks(p, result.slice(0, -1)))
  assert.throws(() => moveClips(p, p.clips, 1))
})
