import test from 'node:test'
import assert from 'node:assert/strict'
import { readCube, applyGrade, looks } from '../src/color.ts'
test('3D LUT interpolation follows red-fastest cube order and retains alpha', () => {
  const lines = ['LUT_3D_SIZE 2']
  for (let z = 0; z <= 1; z++)
    for (let y = 0; y <= 1; y++) for (let x = 0; x <= 1; x++) lines.push([z, y, x].join(' '))
  const lut = readCube(lines.join('\n'), 'swap.cube')
  const data = new Uint8ClampedArray([20, 110, 206, 210, 0, 10, 255, 255])
  applyGrade(data, { lut })
  assert.deepEqual([...data], [206, 110, 20, 210, 255, 10, 0, 255])
  assert.throws(() => readCube(lines.slice(0, -1).join('\n'), 'invalid.cube'))
})
test('Grading respects bypass, colour, contrast and exposure', () => {
  const pixels = Uint8ClampedArray.of(37, 67, 105, 255)
  applyGrade(pixels, { ...looks.Cinema, intensity: 0 })
  assert.deepEqual([...pixels], [37, 67, 105, 255])
  applyGrade(pixels, { exposure: 1 })
  assert.deepEqual([...pixels], [74, 134, 210, 255])
  applyGrade(pixels, looks.Mono)
  assert.equal(pixels[0], pixels[2])
})
