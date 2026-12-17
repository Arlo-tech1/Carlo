import assert from 'node:assert/strict'
import test from 'node:test'
import { designPlan, templates } from '../ui/design.ts'
import { createCanvas } from '@napi-rs/canvas'
import { draw } from '../src/graphics.ts'
import { layer } from '../src/plan.ts'
test('Every design template produces valid editable layers', () => {
  for (const template of templates) {
    const p = designPlan(template.id, '')
    assert.ok(p.design)
    assert.equal(p.clips.length, 7)
    assert.equal(p.width, template.width)
    const ctx = createCanvas(p.width, p.height).getContext('2d')
    draw(ctx, layer(p.clips[0], 0), p)
    assert.equal(ctx.getImageData(p.width * 0.5, p.height * 0.29, 1, 1).data[3], 255)
    assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0)
  }
})
