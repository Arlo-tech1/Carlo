import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePlan } from '../src/plan.ts'
import { addPage, movePage, pageList, removePage, selectPage, syncPages } from '../ui/pages.ts'

const legacy = parsePlan({
  schema: 'arlo.render/1',
  name: 'Design',
  design: true,
  width: 320,
  height: 240,
  rate: { num: 30, den: 1 },
  clips: [{ id: 'Heading', kind: 'text', text: 'First page', start: 0, frames: 1 }],
  brand: { colors: ['#ff0000'], fonts: [], logos: [] },
})

test('legacy projects keep their active canvas and acquire pages without mutation', () => {
  const previous = structuredClone(legacy)
  assert.equal(pageList(legacy).length, 1)
  const next = addPage(legacy)
  assert.equal(next.pages?.length, 2)
  assert.equal(next.clips[0].hidden, true)
  assert.equal(selectPage(next, 'page-1').clips[0].text, 'First page')
  assert.deepEqual(legacy, previous)
  assert.equal(legacy.pages, undefined)
})

test('page edits, captions, dimensions and background stay isolated; brand stays global', () => {
  let next = addPage(legacy, true)
  const second = next.pageId!
  next = syncPages({
    ...next,
    width: 640,
    transparent: true,
    captions: [{ start: 0, end: 1, text: 'Only here' }],
    background: '#123456',
    clips: [{ ...next.clips[0], text: 'Second page' }],
    brand: { ...next.brand!, colors: ['#00ff00'] },
  })
  const first = selectPage(next, 'page-1')
  assert.equal(first.clips[0].text, 'First page')
  assert.equal(first.width, 320)
  assert.equal(first.transparent, undefined)
  assert.equal(first.captions.length, 0)
  assert.deepEqual(first.brand?.colors, ['#00ff00'])
  const restored = selectPage(first, second)
  assert.equal(restored.clips[0].text, 'Second page')
  assert.equal(restored.width, 640)
  assert.equal(restored.captions[0].text, 'Only here')
  assert.equal(restored.background, '#123456')
  assert(restored.pages!.every((page) => !page.canvas.brand))
})

test('reordering and deleting preserve stable IDs and the remaining canvas', () => {
  const next = addPage(legacy, true),
    second = next.pageId!
  const reordered = movePage(next, second, -1)
  assert.equal(reordered.pages![0].id, second)
  assert.equal(reordered.pageId, second)
  const deleted = removePage(reordered, second)
  assert.equal(deleted.pageId, 'page-1')
  assert.equal(deleted.clips[0].text, 'First page')
  assert.throws(() => removePage(deleted, 'page-1'))
  assert.equal(next.pages!.length, 2, 'Prior history snapshot remains undoable')
})

test('page validation rejects broken references, duplicate IDs and recursive pages', () => {
  const next = addPage(legacy)
  assert.throws(() => parsePlan({ ...next, pageId: 'missing' }))
  assert.throws(() => parsePlan({ ...next, pages: [next.pages![0], next.pages![0]] }))
  assert.throws(() => parsePlan({ ...next, pages: [{ ...next.pages![0], canvas: next }] }))
  assert.throws(() => parsePlan({ ...legacy, pageId: 'orphan' }))
})

test('video timelines do not acquire pages when saving or editing', () => {
  const video = parsePlan({ ...legacy, design: false })
  assert.equal(syncPages(video), video)
  assert.equal(syncPages(video).pages, undefined)
})
