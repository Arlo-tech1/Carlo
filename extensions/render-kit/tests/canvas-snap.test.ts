import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snapAxis } from '../ui/canvasSnap.ts'

test('canvas snapping uses nearby layer centers and can be bypassed for precise placement', () => {
  assert.deepEqual(snapAxis(0.303, 1000, [0.3]), { position: 0.3, guide: 0.3 })
  assert.deepEqual(snapAxis(0.303, 1000, [0.3], true), { position: 0.303 })
  assert.deepEqual(snapAxis(0.5, 1000, [0.3]), { position: 0.5, guide: 0.5 })
  assert.deepEqual(snapAxis(0.311, 1000, [0.3]), { position: 0.311, guide: undefined })
})
