import { test } from 'node:test'
import assert from 'node:assert/strict'
import { previewMove, snapAxis, snapCanvas } from '../ui/canvasSnap.ts'
import { designPlan } from '../ui/design.ts'

test('canvas snapping uses nearby layer centers and can be bypassed for precise placement', () => {
  assert.deepEqual(snapAxis(0.303, 1000, [0.3]), { position: 0.3, guide: 0.3 })
  assert.deepEqual(snapAxis(0.303, 1000, [0.3], true), { position: 0.303 })
  assert.deepEqual(snapAxis(0.5, 1000, [0.3]), { position: 0.5, guide: 0.5 })
  assert.deepEqual(snapAxis(0.311, 1000, [0.3]), { position: 0.311, guide: undefined })
})

test('group drag previews all selected visible layers and ignores their centers when snapping', () => {
  const p = designPlan('cover', 'Group test')
  const [first, second, other] = p.clips
  first.x = 0.2
  first.y = 0.3
  second.x = 0.4
  second.y = 0.6
  other.x = 0.8
  const preview = previewMove(p, [first.id, second.id], first, 0, 0.3, 0.4)
  assert.deepEqual(
    preview.map((v) => [v.id, v.x, v.y]),
    [
      [first.id, 0.3, 0.4],
      [second.id, 0.5, 0.7],
    ],
  )
  assert.deepEqual(previewMove(p, [first.id, second.id], first, 150, 0.3, 0.4), [])
  const snap = snapCanvas(p, first, 0, 0.404, 0.3, 1000, 1000, false, [first.id, second.id])
  assert.equal(snap.x, 0.404)
  assert.equal(snap.guideX, undefined)
})
