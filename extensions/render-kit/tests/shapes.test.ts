import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas, type Canvas } from '@napi-rs/canvas'
import { parsePlan, layer } from '../src/plan.ts'
import { draw } from '../src/graphics.ts'
import { shapes } from '../src/shapes.ts'
const base = {
  schema: 'arlo.render/1',
  name: 'Shapes',
  width: 200,
  height: 200,
  rate: { num: 30, den: 1 },
  clips: [
    { id: 's', kind: 'shape', shape: 'rectangle', w: 100, h: 100, color: '#ff0000', start: 0, frames: 1 },
  ],
}
function render(patch: Record<string, unknown>, source?: Canvas) {
  const p = parsePlan({ ...base, clips: [{ ...base.clips[0], ...patch }] })
  const canvas = createCanvas(200, 200),
    ctx = canvas.getContext('2d')
  draw(ctx, layer(p.clips[0], 0), p, source)
  return ctx
}
test('every shape produces filled pixels and an outline frame with an empty interior', () => {
  for (const shape of shapes) {
    const ctx = render({ shape }),
      pixels = ctx.getImageData(0, 0, 200, 200).data
    assert(
      pixels.some((v, i) => i % 4 === 3 && v > 0),
      shape,
    )
    const frame = render({ shape, outlineOnly: true, strokeWidth: 6 })
    assert.equal(
      frame.getImageData(shape === 'chevron' ? 125 : 100, 100, 1, 1).data[3],
      0,
      shape + ' frame',
    )
  }
})
test('stretch changes rendered geometry and gradients preserve both colors', () => {
  const ctx = render({ stretchX: 1.5, stretchY: 0.5, gradientColor: '#0000ff' })
  assert(ctx.getImageData(30, 100, 1, 1).data[3] > 0)
  assert.equal(ctx.getImageData(100, 60, 1, 1).data[3], 0)
  assert(ctx.getImageData(50, 100, 1, 1).data[0] > ctx.getImageData(150, 100, 1, 1).data[0])
})
test('photo frames clip real pixels and flips mirror asymmetric sources', () => {
  const photo = createCanvas(200, 200),
    ctx = photo.getContext('2d')
  ctx.fillStyle = '#ff0000'
  ctx.fillRect(0, 0, 100, 200)
  ctx.fillStyle = '#0000ff'
  ctx.fillRect(100, 0, 100, 200)
  const patch = {
    kind: 'image',
    src: 'image.png',
    shape: undefined,
    w: undefined,
    h: undefined,
    frameShape: 'ellipse',
  }
  const rendered = render(patch, photo),
    flipped = render({ ...patch, flipX: true }, photo)
  assert.equal(rendered.getImageData(0, 0, 1, 1).data[3], 0)
  assert(rendered.getImageData(50, 100, 1, 1).data[0] > 200)
  assert(flipped.getImageData(50, 100, 1, 1).data[2] > 200)
})
test('effects change pixels and invalid geometry is rejected', () => {
  const plain = render({}),
    glow = render({ visualEffect: 'glow', effectAmount: 20, effectColor: '#00ff00' })
  assert.equal(plain.getImageData(45, 100, 1, 1).data[3], 0)
  assert(glow.getImageData(45, 100, 1, 1).data[3] > 0)
  assert.throws(() => render({ stretchX: 0 }))
  assert.throws(() => render({ frameShape: 'invalid' }))
})
