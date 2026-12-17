import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm, readdir, symlink, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import {
  changeLayer,
  render,
  readPlan,
  savePlan,
  parsePlan,
  range,
  inspect,
  animations,
  effects,
} from '../src/index.ts'
import type { Plan } from '../src/plan.ts'
import { base, collect, ffmpeg, input } from '../src/media.ts'
import { paint } from '../src/compositor.ts'
import { assemble } from '../src/assemble.ts'
const parent = await mkdtemp(join(tmpdir(), 'arlo-test-')),
  root = join(parent, 'fixtures')
const file = (s: string) => join(root, s)
const rate = { num: 24, den: 1 },
  header = { name: 'Local fixture', schema: 'arlo.render/1', width: 160, height: 90, rate }
const v = { id: 'A', kind: 'video', start: 0, frames: 48, src: 'moving sample.mp4' }
const score = { id: 'Music', kind: 'audio', start: 12, frames: 24, src: 'tone.wav' }
const still = { id: 'B', kind: 'image', start: 0, frames: 20, src: 'white.png' }
const title = { id: 'T', kind: 'text', text: 'Arlo', size: 24, start: 0, frames: 20, intro: 12 }
const p = parsePlan({ ...header, clips: [v, score] })
before(async () => {
  await mkdir(root)
  await collect(ffmpeg, [
    ...base,
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=160x90:rate=24:duration=2',
    '-c:v',
    'libx264',
    '-g',
    '18',
    '-crf',
    '12',
    file(v.src),
  ])
  await collect(ffmpeg, [
    ...base,
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=880:duration=2:sample_rate=44100',
    file(score.src),
  ])
  const pic = createCanvas(160, 90),
    ctx = pic.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 160, 90)
  await writeFile(file('white.png'), await pic.encode('png'))
})
after(async () => rm(parent, { recursive: true, force: true }))
async function pixels(p: Plan, from: number, to: number) {
  const o = range(p, { from, to }),
    assets = await inspect(p, root, o)
  const result: Buffer[] = []
  await paint(p, o, assets, new AbortController().signal, async (canvas) => {
    result.push(Buffer.from(canvas.data()))
  })
  return result
}
const luma = (b: Buffer) => {
  let sum = 0
  for (let i = 0; i < b.length; i += 4) sum += b[i]
  return sum / (b.length / 4)
}
test('non-destructive save, reopen and assemble two shots with a dissolve', async () => {
  const out = file('demo.render.json')
  const plan = await assemble(out, [file(v.src), file(v.src)], {
    rate: '24',
    dissolve: '6',
    size: '160x90',
    music: file(score.src),
    overlay: file('white.png'),
    title: 'Hello',
  })
  assert.equal(plan.clips[1].start, 42)
  assert.equal(plan.clips.length, 5)
  assert.deepEqual(await readPlan(out), plan)
  await assert.rejects(savePlan(out, p))
  assert.deepEqual(await readPlan(out), plan)
})
test('preview, isolated seek and retimed subrange use identical source frames', async () => {
  for (const [speed, rate] of [
    [1, 24],
    [0.5, 24],
    [1.5, 24],
    [0.75, 30],
  ]) {
    const custom = parsePlan({
      ...header,
      rate: { num: rate, den: 1 },
      clips: [{ ...v, trim: 0.125, speed, frames: 24 }],
    })
    const full = await pixels(custom, 0, 24),
      part = await pixels(custom, 9, 18)
    for (let i = 0; i < part.length; i++)
      assert.ok(part[i].equals(full[i + 9]), 'mismatch at ' + (i + 9) + ' speed ' + speed)
    assert.ok(!full[0].equals(full[21]))
  }
})
test('all transition masks enter from the background and finish fully visible', async () => {
  for (const transition of effects.slice(1)) {
    const t = parsePlan({
      ...header,
      background: '#000000',
      clips: [{ ...still, transition, overlap: 5 }],
    })
    const y = (await pixels(t, 0, 5)).map(luma)
    assert.ok(y[0] === 0 && y[2] > 5 && y[2] < 250 && y[4] > 254, transition + ': ' + y.join(','))
  }
})
test('animated type and subtitle boundaries change actual pixels', async () => {
  for (const animation of animations.slice(1)) {
    const t = parsePlan({ ...header, background: '#000000', clips: [{ ...title, animation }] })
    const b = await pixels(t, 0, 14)
    assert.ok(luma(b[0]) === 0 && luma(b[13]) > 1 && !b[5].equals(b[13]), animation)
  }
  const t = parsePlan({
    ...header,
    clips: [{ ...title, hidden: true }],
    captions: [{ start: 1, end: 3, text: 'Subtitle' }],
    captionSize: 12,
  })
  const b = await pixels(t, 0, 4)
  assert.ok(b[0].equals(b[3]) && !b[0].equals(b[1]) && b[1].equals(b[2]))
})
test('position, scale, rotation, opacity, visibility, grading and layer order', async () => {
  const t = parsePlan({
    ...header,
    background: '#000000',
    clips: [{ ...still, rotation: 90, x: 0.25, scale: 0.5, opacity: 0.5 }],
  })
  const [b] = await pixels(t, 0, 1)
  const pix = (x: number, y: number) => b[(y * 160 + x) * 4]
  assert.ok(pix(40, 45) >= 126 && pix(40, 45) <= 129)
  assert.equal(pix(78, 45), 0)
  assert.ok(pix(40, 10) > 100)
  const stacked = parsePlan({ ...header, clips: [still, { ...still, id: 'dark', brightness: 0.2 }] })
  const [dark] = await pixels(stacked, 0, 1)
  assert.ok(Math.abs(luma(dark) - 51) < 2)
  assert.ok(luma((await pixels({ ...stacked, clips: stacked.clips.toReversed() }, 0, 1))[0]) > 254)
})
test('MP4 contains timed stereo audio, exact length and decoded video frames', async () => {
  const output = file('timing.mp4')
  const stages: string[] = []
  const r = await render(p, { root, output, progress: (s) => stages.push(s.phase) })
  assert.equal(r.frames, 48)
  assert.equal(r.audioCodec, 'aac')
  assert.equal(r.clipped, 0)
  assert.ok(Math.max(...r.peaks) > 0.05)
  assert.ok(stages.includes('mixing') && stages.includes('verifying') && stages.at(-1) === 'complete')
  const raw = await collect(ffmpeg, [
    ...base,
    ...input(output),
    '-vn',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-f',
    'f32le',
    'pipe:1',
  ])
  const signal = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  const level = (second: number) => Math.max(...signal.slice(second * 48000, second * 48000 + 4000))
  assert.ok(level(0.2) < 0.001 && level(0.6) > 0.05 && level(1.3) > 0.05 && level(1.6) < 0.001)
  await assert.rejects(render(p, { root, output }), /already exists/)
})
test('PNG, MOV and WebM exports for partial ranges with and without audio', async () => {
  for (const format of ['png', 'mov', 'webm']) {
    const r = await render(p, {
      root,
      output: file('part.' + format),
      settings: { format, from: 14, to: 29, scale: 0.5, audio: format === 'webm' },
    })
    assert.equal(r.frames, format === 'png' ? 1 : 15)
    assert.equal(r.width, 80)
    assert.equal(r.audio, format === 'webm')
  }
})
test('missing, truncated and invalid sources do not publish a file', async () => {
  await writeFile(file('bad.mp4'), 'not a movie')
  for (const src of ['missing.mkv', 'bad.mp4', v.src]) {
    await assert.rejects(
      render({ ...p, clips: [{ ...v, src, frames: 99 }] }, { root, output: file('failed.mp4') }),
    )
  }
  assert.ok(!(await readdir(root)).includes('failed.mp4'))
})
test('symlink outside the project is refused', { skip: process.platform === 'win32' }, async () => {
  await writeFile(join(parent, 'secret.png'), 'no')
  await symlink(join(parent, 'secret.png'), file('link.png'))
  await assert.rejects(
    render({ ...p, clips: [{ ...still, src: 'link.png' }] }, { root, output: file('invalid.mp4') }),
    /outside/,
  )
})
test('cancellation of a running encoder removes every staging file', async () => {
  const ac = new AbortController()
  await assert.rejects(
    render(p, {
      root,
      output: file('cancelled.mp4'),
      signal: ac.signal,
      progress: (s) => {
        if (s.frames >= 3) ac.abort()
      },
    }),
    /abort/i,
  )
  assert.ok(!(await readdir(root)).some((s) => s === 'cancelled.mp4' || s.startsWith('.arlo-')))
})

test('split and trim preserve every moving pixel, keyframe and audio sample position', async () => {
  const plan = parsePlan({
    ...header,
    clips: [
      {
        ...v,
        frames: 32,
        trim: 0.042,
        speed: 0.8,
        transition: 'iris',
        overlap: 18,
        keys: [
          { at: 1, property: 'scale', value: 1, ease: 'smooth' },
          { at: 30, property: 'scale', value: 1.4 },
        ],
      },
      { ...title, frames: 30, animation: 'tracking', intro: 25 },
      { ...score, start: 0, frames: 32, fadeIn: 22, fadeOut: 8 },
    ],
  })
  const original = await pixels(plan, 0, 32)
  let edited = plan
  for (const id of ['A', 'T', 'Music']) edited = changeLayer(edited, id, { type: 'split', at: 13 }).plan
  const sliced = await pixels(edited, 0, 32)
  for (let i = 0; i < 32; i++) assert.ok(sliced[i].equals(original[i]), 'frame ' + i)
  const trimmed = changeLayer(plan, 'A', { type: 'trim', from: 8, to: 21 }).plan
  const reduced = await pixels(trimmed, 8, 21)
  for (let i = 0; i < 13; i++) assert.ok(reduced[i].equals(original[i + 8]))
  assert.deepEqual(changeLayer(trimmed, 'A', { type: 'restore' }).plan, plan)
  const a = await render(plan, { root, output: file('pre.mp4') })
  const b = await render(edited, { root, output: file('post.mp4') })
  assert.deepEqual(a.peaks, b.peaks)
})
test('move, title, duplicate and delete preserve the input and keep unique IDs', () => {
  const titled = changeLayer(p, 'A', { type: 'title', text: 'New', at: 4 })
  const cloned = changeLayer(titled.plan, titled.selected, { type: 'duplicate' })
  assert.equal(cloned.plan.clips.at(-1)?.start, 48)
  const moved = changeLayer(cloned.plan, cloned.selected, { type: 'move', start: 9 })
  assert.equal(moved.plan.clips.at(-1)?.start, 9)
  assert.deepEqual(changeLayer(moved.plan, moved.selected, { type: 'delete' }).plan, titled.plan)
  assert.equal(p.clips.length, 2)
  assert.throws(() => changeLayer(p, 'A', { type: 'split', at: 0 }))
})
test('NTSC fractional frame rate with silent video and 2x source audio', async () => {
  const plan = parsePlan({
    ...header,
    rate: { num: 30000, den: 1001 },
    clips: [
      { ...v, frames: 29 },
      { ...score, start: 1, frames: 27, speed: 2 },
    ],
  })
  const r = await render(plan, { root, output: file('fractional.mp4') })
  assert.equal(r.frames, 29)
  assert.ok(Math.abs(r.seconds - (29 * 1001) / 30000) < 0.001)
  assert.ok(Math.max(...r.peaks) > 0.05)
})
test('portrait, embedded audio, mux rotation and silent override', async () => {
  await collect(ffmpeg, [
    ...base,
    '-display_rotation:v:0',
    '90',
    ...input(file(v.src)),
    ...input(file(score.src)),
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    file('rotate.mp4'),
  ])
  const portrait = parsePlan({
    ...header,
    width: 90,
    height: 160,
    clips: [{ ...v, src: 'rotate.mp4', frames: 15, trim: 0.25 }],
  })
  const a = await inspect(portrait, root, range(portrait, {}))
  assert.equal(a.get('rotate.mp4')?.width, 90)
  const r = await render(portrait, { root, output: file('vertical.mp4') })
  assert.equal(r.width, 90)
  assert.equal(r.height, 160)
  assert.equal(r.audio, true)
  const silent = await render(portrait, { root, output: file('mute.mp4'), settings: { audio: false } })
  assert.equal(silent.audio, false)
})
