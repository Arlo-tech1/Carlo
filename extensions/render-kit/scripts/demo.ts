// Procedural fixtures. No network, third-party footage, stock music or AI model required.
import { createCanvas } from '@napi-rs/canvas'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { base, processFor, ffmpeg, write } from '../src/media.ts'
import { parsePlan, readPlan, savePlan, writeCues } from '../src/index.ts'
import assert from 'node:assert/strict'

const root = resolve(process.argv[2] ?? 'demo')
await mkdir(root, { recursive: true })
const dest = (file: string) => join(root, file)
const planFile = dest('Afterglow.render.json')
if (await stat(planFile).catch(() => null)) {
  console.log('Keeping existing ' + planFile)
  process.exit(0)
}
const w = 1920,
  h = 1080
const canvas = createCanvas(w, h),
  ctx = canvas.getContext('2d')
const palettes = [
  ['#291941', '#954668', '#ec7554', '#ffc276', '#faa664', '#973e56', '#502847', '#211b39', '#120f28'],
  ['#171336', '#593568', '#bc5771', '#ffa376', '#dc7580', '#602951', '#361e48', '#181833', '#0d0d21'],
  ['#030f22', '#132d50', '#235877', '#67919e', '#4e8198', '#183356', '#122441', '#0d1932', '#070e20'],
]
const hash = (k: number) => {
  const f = Math.sin(k * 237.531 + 1.23) * 34981.156
  return f - Math.floor(f)
}
function disc(x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
function landscape(shot: number, frame: number) {
  const p = palettes[shot],
    t = frame / 96
  const line = h * 0.62,
    sky = ctx.createLinearGradient(0, 0, 0, line)
  p.slice(0, 4).forEach((c, i) => sky.addColorStop(i / 3, c))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, line + 2)
  for (let i = 0; i < 360; i++) {
    const alpha = (0.15 + hash(i * 33) * 0.5) * (0.65 + 0.35 * Math.sin(i + t * 4))
    ctx.globalAlpha = alpha
    disc(w * hash(i * 8 + 1), h * hash(i + 4) * 0.38, hash(i + 3) * 1.8, '#fff8f3')
  }
  ctx.globalAlpha = 1
  const x = w * [0.68, 0.345, 0.62][shot] - t * 42,
    y = h * [0.415, 0.39, 0.27][shot] + t * 38,
    r = [152, 188, 92][shot]
  const glow = ctx.createRadialGradient(x, y, r * 0.74, x, y, r * 3.6)
  glow.addColorStop(0, shot === 2 ? '#98ebff6a' : '#ffb856bc')
  glow.addColorStop(1, '#ffa67700')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, line)
  disc(x, y, r, shot === 2 ? '#d6f5fb' : '#fff0bb')
  if (shot === 2) {
    const trail = ctx.createLinearGradient(0, 0, 245, 90)
    trail.addColorStop(0, '#ffffff00')
    trail.addColorStop(1, '#ffffffaa')
    ctx.save()
    ctx.translate(t * 840 - 250, 50 + 310 * t)
    ctx.strokeStyle = trail
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(245, 90)
    ctx.stroke()
    ctx.restore()
  }
  for (let i = 0; i < 34; i++) {
    ctx.fillStyle = shot === 2 ? '#a0c1d00c' : '#ffe4ad19'
    ctx.beginPath()
    ctx.ellipse(
      w * hash(i + 300) - t * 120,
      230 + hash(i + 40) * 350,
      260 * hash(i) + 88,
      1 + hash(i + 88) * 5,
      -0.018,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }
  const sea = ctx.createLinearGradient(0, line, 0, h)
  sea.addColorStop(0, p[4])
  sea.addColorStop(0.28, p[5])
  sea.addColorStop(1, p[7])
  ctx.fillStyle = sea
  ctx.fillRect(0, line, w, h - line)
  for (let j = 0; j < 3800; j++) {
    const d = hash(j + 64) ** 1.4,
      s = hash(j * 29) - 0.5
    const px = j % 2 ? x + s * (145 + 540 * d) : w * hash(j + 1)
    const py = line + 3 + d * (h - line) + Math.sin(6 * t + j) * d * 9
    const light = Math.abs(x - px) < (68 + 320 * d) * (0.65 + 0.35 * Math.cos(j + t * 3))
    ctx.fillStyle = light ? (shot === 2 ? '#dffbff5c' : '#ffdb8bb5') : j % 3 ? '#26193437' : '#f7bed121'
    ctx.fillRect(px + Math.sin(14 * t + j) * 14 * d, py, hash(j * 7) * (22 + 82 * d), 1 + 4 * d)
  }
  for (let layer = 0; layer < 5; layer++) {
    ctx.beginPath()
    const shore = line + layer * layer * 25
    ctx.moveTo(0, shore)
    for (let i = 0; i <= w; i += 3) {
      const u = i + layer * 368 + t * (20 + layer * 33) + shot * 734
      const edge = Math.abs(i / w - [0.63, 0.36, 0.58][shot])
      const ridge =
        60 * Math.sin(u * 0.008) +
        27 * Math.cos(u * 0.016) +
        12 * Math.sin(u * 0.038) +
        6 * Math.cos(u * 0.084) +
        3 * Math.cos(u * 0.26)
      const py = shore - Math.max(0, (edge - 0.19 - layer * 0.032) * 670 + ridge + 85 - 37 * layer)
      ctx.lineTo(i, py)
    }
    ctx.lineTo(w, shore)
    ctx.closePath()
    ctx.fillStyle = p[4 + layer]
    ctx.fill()
  }
  for (let i = 0; i < 7; i++) {
    const bx = 215 + hash(i + 533) * 490 + 350 * t,
      by = 165 + hash(i + 76) * 155 - 70 * t
    const dy = 11 * Math.sin(13 * t + 9 * i)
    ctx.beginPath()
    ctx.moveTo(bx - 18, by - dy)
    ctx.quadraticCurveTo(bx - 7, by - 6, bx, by)
    ctx.quadraticCurveTo(bx + 7, by - 6, bx + 18, by - dy)
    ctx.strokeStyle = '#21172fde'
    ctx.lineWidth = 2.5
    ctx.stroke()
  }
  const vignette = ctx.createRadialGradient(960, 530, 250, 960, 560, 1150)
  vignette.addColorStop(0, '#06031800')
  vignette.addColorStop(1, '#05041d77')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, w, h)
}
for (let i = 0; i < 3; i++) {
  const job = processFor(ffmpeg, [
    ...base,
    '-n',
    '-f',
    'rawvideo',
    '-pixel_format',
    'rgba',
    '-video_size',
    w + 'x' + h,
    '-framerate',
    '24',
    '-i',
    'pipe:0',
    '-pix_fmt',
    'yuv420p',
    '-c:v',
    'libx264',
    '-threads',
    '4',
    '-crf',
    '16',
    '-preset',
    'veryfast',
    dest('sky-' + (i + 1) + '.mp4'),
  ])
  job.proc.stdout.resume()
  try {
    for (let n = 0; n < 96; n++) {
      landscape(i, n)
      await write(job.proc.stdin, canvas.data())
    }
    job.proc.stdin.end()
    await job.check()
  } finally {
    job.cancel()
    await job.closed
  }
  console.log('Created scene ' + (i + 1))
}
const logo = createCanvas(256, 256),
  b = logo.getContext('2d')
b.strokeStyle = '#fff6d9'
b.lineWidth = 5
b.beginPath()
b.arc(128, 128, 110, 0, Math.PI * 2)
b.stroke()
b.beginPath()
b.ellipse(128, 128, 46, 110, 0.61, 0, Math.PI * 2)
b.stroke()
b.beginPath()
b.ellipse(128, 128, 46, 110, -0.61, 0, Math.PI * 2)
b.stroke()
b.fillStyle = '#fff6d9'
b.beginPath()
b.arc(128, 128, 18, 0, Math.PI * 2)
b.fill()
await writeFile(dest('orbit.png'), await logo.encode('png'), { flag: 'wx' })
const music = Buffer.alloc(48000 * 4 * 11)
const note = [220, 329.63, 440, 493.88, 587.33, 440, 329.63, 246.94]
for (let k = 0; k < music.length / 4; k++) {
  const t = k / 48000,
    bar = Math.floor(t / 0.5)
  let value = 0
  for (let i = Math.max(0, bar - 6); i <= bar; i++) {
    const dt = t - i * 0.5,
      f = note[i % 8] * (i % 3 === 0 ? 0.5 : 1)
    const a = (1 - Math.exp(-dt * 80)) * Math.exp(-dt * 1.8)
    value += a * (0.18 * Math.sin(2 * Math.PI * f * dt) + 0.03 * Math.sin(2 * Math.PI * f * 2.001 * dt))
  }
  music.writeFloatLE(value + 0.06 * Math.sin(t * 2 * Math.PI * 110) * Math.sin(t * 1.57) ** 2, k * 4)
}
const sound = processFor(ffmpeg, [
  ...base,
  '-n',
  '-f',
  'f32le',
  '-ar',
  '48000',
  '-ac',
  '1',
  '-i',
  'pipe:0',
  dest('score.wav'),
])
sound.proc.stdout.resume()
sound.proc.stdin.end(music)
await sound.check()
const p = parsePlan({
  schema: 'arlo.render/1',
  name: 'Afterglow',
  width: w,
  height: h,
  rate: { num: 24, den: 1 },
  clips: [
    {
      id: 'Golden hour',
      kind: 'video',
      src: 'sky-1.mp4',
      frames: 96,
      start: 0,
      saturation: 1.15,
      keys: [
        { property: 'scale', at: 0, value: 1, ease: 'smooth' },
        { property: 'scale', at: 95, value: 1.09 },
      ],
    },
    {
      id: 'Blue hour',
      kind: 'video',
      src: 'sky-2.mp4',
      frames: 96,
      start: 78,
      transition: 'dissolve',
      overlap: 18,
    },
    {
      id: 'Nightfall',
      kind: 'video',
      src: 'sky-3.mp4',
      frames: 96,
      start: 156,
      transition: 'tear',
      overlap: 18,
    },
    {
      id: 'Opening title',
      kind: 'text',
      text: 'AFTERGLOW',
      size: 158,
      color: '#fff3de',
      tracking: 10,
      start: 0,
      frames: 84,
      animation: 'rise',
      intro: 19,
      y: 0.515,
      keys: [
        { property: 'opacity', at: 63, value: 1, ease: 'smooth' },
        { property: 'opacity', at: 83, value: 0 },
      ],
    },
    {
      id: 'Orbit mark',
      kind: 'image',
      src: 'orbit.png',
      start: 0,
      frames: 84,
      y: 0.31,
      scale: 0.112,
      keys: [
        { property: 'rotation', at: 0, value: -38, ease: 'smooth' },
        { property: 'rotation', at: 83, value: 48 },
        { property: 'opacity', at: 65, value: 1 },
        { property: 'opacity', at: 83, value: 0 },
      ],
    },
    {
      id: 'Score',
      kind: 'audio',
      src: 'score.wav',
      start: 0,
      frames: 252,
      volume: 1.3,
      fadeIn: 5,
      fadeOut: 32,
    },
  ],
  captions: [
    { start: 18, end: 76, text: 'We stayed until the light grew quiet.' },
    { start: 91, end: 151, text: 'The water held it a little longer.' },
    { start: 170, end: 242, text: 'Then the sky belonged to the stars.' },
  ],
})
await writeFile(dest('captions.srt'), writeCues(p.captions, p.rate, 'srt'), { flag: 'wx' })
await savePlan(planFile, p)
assert.deepEqual(await readPlan(planFile), p)
console.log('Saved and reopened ' + planFile)
