import test from 'node:test'
import assert from 'node:assert/strict'
import { wordIndex } from '../src/graphics.ts'
test('Spoken word follows the measured beats and stretches with the caption', () => {
  const caption = { text: 'one two three', start: 90, end: 190, beats: [0, 0.18, 0.8] }
  assert.equal(wordIndex(caption, 110), 1)
  assert.equal(wordIndex(caption, 169), 1)
  assert.equal(wordIndex(caption, 170), 2)
  assert.equal(wordIndex({ ...caption, start: 0, end: 50 }, 40), 2)
  assert.equal(wordIndex({ ...caption, beats: undefined }, 110), 0)
})
