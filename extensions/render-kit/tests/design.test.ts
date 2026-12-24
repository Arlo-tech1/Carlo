import assert from 'node:assert/strict'
import test from 'node:test'
import { designPlan, templates } from '../ui/design.ts'
import { createCanvas } from '@napi-rs/canvas'
import { draw } from '../src/graphics.ts'
import { layer, parsePlan } from '../src/plan.ts'
test('Text alignment and line height affect rendered lines', () => {
  function bounds(align: 'left' | 'center' | 'right', lineHeight: number) {
    const p = parsePlan({
      ...designPlan(templates[0].id, ''),
      width: 320,
      height: 240,
      clips: [
        {
          id: 'Title',
          kind: 'text',
          text: 'MMMMMM\nI',
          size: 24,
          start: 0,
          frames: 1,
          align,
          lineHeight,
        },
      ],
    })
    const ctx = createCanvas(p.width, p.height).getContext('2d')
    draw(ctx, layer(p.clips[0], 0), p)
    const pixels = ctx.getImageData(0, 0, p.width, p.height).data
    const top = { left: p.width, right: 0, y: p.height }
    const bottom = { left: p.width, right: 0, y: 0 }
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < p.width; x++) {
        const i = (y * p.width + x) * 4
        if (pixels[i] < 200 || pixels[i + 3] < 128) continue
        const row = y < p.height / 2 ? top : bottom
        row.left = Math.min(row.left, x)
        row.right = Math.max(row.right, x)
        row.y = row === top ? Math.min(row.y, y) : Math.max(row.y, y)
      }
    return { top, bottom }
  }
  const left = bounds('left', 1.5),
    right = bounds('right', 1.5),
    center = bounds('center', 1.5)
  assert.ok(left.top.right > left.top.left && left.bottom.right > left.bottom.left)
  assert.ok(Math.abs(left.top.left - left.bottom.left) < 5, 'Left edges align')
  assert.ok(Math.abs(right.top.right - right.bottom.right) < 5, 'Right edges align')
  assert.ok(
    Math.abs(center.top.left + center.top.right - center.bottom.left - center.bottom.right) < 5,
    'Centers align',
  )
  const tight = bounds('center', 1),
    loose = bounds('center', 2)
  assert.ok(
    loose.bottom.y - loose.top.y > tight.bottom.y - tight.top.y + 20,
    'Line height changes spacing',
  )
})

test('Source cropping selects the intended pixels without changing the original image', () => {
  const source = createCanvas(100, 100),
    sourceContext = source.getContext('2d')
  sourceContext.fillStyle = '#ff0000'
  sourceContext.fillRect(0, 0, 50, 100)
  sourceContext.fillStyle = '#0000ff'
  sourceContext.fillRect(50, 0, 50, 100)
  const p = parsePlan({
    ...designPlan(templates[0].id, ''),
    width: 100,
    height: 100,
    clips: [
      {
        id: 'Photo',
        kind: 'image',
        src: 'photo.png',
        start: 0,
        frames: 1,
        crop: { x: 0.5, y: 0, width: 0.5, height: 1 },
      },
    ],
  })
  const ctx = createCanvas(100, 100).getContext('2d')
  draw(ctx, layer(p.clips[0], 0), p, source)
  assert.deepEqual(Array.from(ctx.getImageData(50, 50, 1, 1).data), [0, 0, 255, 255])
  assert.equal(ctx.getImageData(10, 50, 1, 1).data[3], 0, 'Cropped aspect ratio is fitted')
  assert.deepEqual(Array.from(sourceContext.getImageData(10, 50, 1, 1).data), [255, 0, 0, 255])
  assert.throws(() =>
    parsePlan({ ...p, clips: [{ ...p.clips[0], crop: { x: 0.8, y: 0, width: 0.5, height: 1 } }] }),
  )
})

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
