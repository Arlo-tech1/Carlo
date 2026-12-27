import test from 'node:test'
import assert from 'node:assert/strict'
import { PreviewQueue } from '../ui/previewQueue.ts'

test('Only one filmstrip runs and playback can suspend it between seeks', async () => {
  const queue = new PreviewQueue()
  const { signal } = new AbortController()
  const order: string[] = []
  const first = queue.enqueue(signal, async () => {
    order.push('poster')
    queue.pause(true)
    await queue.checkpoint(signal)
    order.push('strip')
  })
  const second = queue.enqueue(signal, async () => {
    order.push('second')
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  assert.deepEqual(order, ['poster'])
  queue.pause(false)
  await Promise.all([first, second])
  assert.deepEqual(order, ['poster', 'strip', 'second'])
})

test('Removing a paused source cancels it without blocking future thumbnails', async () => {
  const queue = new PreviewQueue()
  const first = new AbortController()
  const next = new AbortController()
  queue.pause(true)
  const cancelled = queue.enqueue(first.signal, async () => assert.fail('removed video was decoded'))
  const order: string[] = []
  const second = queue.enqueue(next.signal, async () => {
    order.push('ready')
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  first.abort()
  await assert.rejects(cancelled, { name: 'AbortError' })
  assert.deepEqual(order, [])
  queue.pause(false)
  await second
  assert.deepEqual(order, ['ready'])
})

test('A codec failure and a cancelled waiting job do not poison the decoder queue', async () => {
  const queue = new PreviewQueue()
  const { signal } = new AbortController()
  const broken = queue.enqueue(signal, async () => {
    throw Error('Unsupported codec')
  })
  const removed = queue.enqueue(AbortSignal.abort(), async () => assert.fail('cancelled job started'))
  let completed = false
  const valid = queue.enqueue(signal, async () => {
    completed = true
  })
  await assert.rejects(broken, /Unsupported codec/)
  await assert.rejects(removed, { name: 'AbortError' })
  await valid
  assert.equal(completed, true)
})
