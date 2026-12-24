import type { SKRSContext2D, Canvas } from '@napi-rs/canvas'
import type { Layer, Plan, Cue } from './plan.ts'
type Context = SKRSContext2D | CanvasRenderingContext2D
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })
const letters = (s: string) => Array.from(graphemes.segment(s), (v) => v.segment)
function wrap(ctx: Context, text: string, width: number) {
  const lines: string[] = []
  for (const row of text.split('\n')) {
    let line = ''
    for (const word of row.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word
      if (ctx.measureText(next).width <= width) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const letter of letters(word)) {
        if (line && ctx.measureText(line + letter).width > width) {
          lines.push(line)
          line = ''
        }
        line += letter
      }
    }
    lines.push(line)
  }
  return lines
}
export function captionScale(ctx: CanvasRenderingContext2D, plan: Plan, cue: Cue) {
  const size = plan.captionSize ?? Math.min(plan.height * 0.049, plan.width * 0.055)
  const bold = plan.captionStyle === 'bold'
  ctx.font = (bold ? '900 ' : '700 ') + size + 'px Inter, sans-serif'
  const lines = wrap(ctx, bold ? cue.text.toUpperCase() : cue.text, plan.width * 0.84)
  return Math.min(1, (plan.height * 0.34) / (lines.length * size * 1.24))
}
function type(
  ctx: Context,
  text: string,
  size: number,
  weight: number,
  fill: string,
  maxWidth: number,
  box = false,
  captionHeight = 0,
  font = 'Inter',
  active = -1,
  accent = '#ffd95a',
  lineHeight = 1.24,
  align: 'left' | 'center' | 'right' = 'center',
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font =
    'canvas' in ctx && typeof document !== 'undefined'
      ? weight + ' ' + size + 'px ' + font + ', sans-serif'
      : size + 'px ArloInter' + weight + ', sans-serif'
  const lines = wrap(ctx, text, maxWidth)
  const leading = size * lineHeight
  const blockWidth = Math.max(...lines.map((line) => ctx.measureText(line).width))
  if (captionHeight) {
    // Anchor the bottom line above the lower safe margin. Scale long cues to fit.
    const factor = Math.min(1, captionHeight / (lines.length * leading))
    ctx.scale(factor, factor)
    ctx.translate(0, (-leading * lines.length) / 2)
  }
  if (box) {
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size
    const h = leading * lines.length + size * 0.38
    ctx.fillStyle = 'rgba(8,8,12,.82)'
    ctx.beginPath()
    ctx.roundRect(-w / 2, -h / 2, w, h, size * 0.18)
    ctx.fill()
  }
  ctx.fillStyle = fill
  ctx.shadowColor = '#000000b0'
  ctx.shadowOffsetY = size * 0.045
  ctx.shadowBlur = size * 0.12
  let index = 0
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * leading
    if (active < 0) {
      ctx.textAlign = align
      ctx.fillText(
        line,
        align === 'left' ? -blockWidth / 2 : align === 'right' ? blockWidth / 2 : 0,
        y,
        maxWidth,
      )
      return
    }
    ctx.textAlign = 'left'
    const left = -ctx.measureText(line).width / 2
    for (const match of line.matchAll(/\S+/g)) {
      ctx.fillStyle = index++ === active ? accent : fill
      ctx.fillText(match[0], left + ctx.measureText(line.slice(0, match.index)).width, y)
    }
  })
}
function title(ctx: Context, l: Layer, p: Plan) {
  const c = l.clip,
    t = l.intro,
    e = 1 - (1 - t) ** 3
  let text = c.text!,
    spacing = c.tracking
  if (c.animation === 'typewriter') {
    const glyphs = letters(text)
    text = glyphs.slice(0, Math.ceil(t * glyphs.length)).join('')
  } else if (c.animation !== 'none') {
    ctx.globalAlpha *= Math.min(1, t * 2)
    if (c.animation === 'rise') ctx.translate(0, (1 - e) * c.size)
    if (c.animation === 'slide') ctx.translate(-(1 - e) * p.width * 0.25, 0)
    if (c.animation === 'tracking') spacing += (1 - e) * c.size * 0.25
    if (c.animation === 'pop') {
      const s = 0.6 + 0.4 * e + 0.13 * Math.sin(t * Math.PI)
      ctx.scale(s, s)
    }
    if (c.animation === 'fade')
      ctx.globalAlpha =
        l.opacity * t * (c.transition === 'dissolve' || c.transition === 'zoom' ? l.transition : 1)
  }
  ctx.letterSpacing = spacing + 'px'
  type(
    ctx,
    text,
    c.size,
    900,
    c.color,
    p.width * 0.92,
    false,
    0,
    c.font,
    -1,
    undefined,
    c.lineHeight,
    c.align,
  )
}
function entrance(ctx: Context, l: Layer, w: number, h: number) {
  const t = l.transition
  if (t === 1) return
  switch (l.clip.transition) {
    case 'zoom':
    case 'dissolve':
      ctx.globalAlpha *= t
      break
    case 'slide':
      ctx.translate((1 - t) * w, 0)
      break
    case 'wipe':
      ctx.beginPath()
      ctx.rect(0, 0, t * w, h)
      ctx.clip()
      break
    case 'iris':
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, t * Math.hypot(w, h) * 0.5, 0, Math.PI * 2)
      ctx.clip()
      break
    case 'tear': {
      // A fixed, deterministic torn edge. Vary only its horizontal position.
      const x = (t * 1.14 - 0.07) * w
      ctx.beginPath()
      ctx.moveTo(0, 0)
      for (let i = 0; i <= 150; i++) {
        const wobble =
          w * (0.025 * Math.sin(i * 0.051) + 0.009 * Math.cos(i * 2.2) + 0.006 * Math.sin(i * 42))
        ctx.lineTo(x + wobble, (i / 150) * h)
      }
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.clip()
      break
    }
  }
}
export function draw(
  ctx: Context,
  l: Layer,
  p: Plan,
  source?: Canvas | HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
) {
  const c = l.clip
  if (l.opacity <= 0 || l.transition === 0) return
  ctx.save()
  ctx.globalAlpha = l.opacity
  if (c.blend) ctx.globalCompositeOperation = c.blend
  entrance(ctx, l, p.width, p.height)
  ctx.translate(l.x * p.width, l.y * p.height)
  ctx.rotate((l.rotation * Math.PI) / 180)
  const scale = l.scale * (c.transition === 'zoom' ? 1 + (1 - l.transition) * 0.32 : 1)
  ctx.scale(scale, scale)
  if (c.kind === 'text') title(ctx, l, p)
  else if (c.kind === 'shape') {
    const w = c.w!,
      h = c.h!
    ctx.fillStyle = c.color
    ctx.beginPath()
    if (c.shape === 'ellipse') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI)
    else if (c.shape === 'triangle') {
      ctx.moveTo(0, -h / 2)
      ctx.lineTo(w / 2, h / 2)
      ctx.lineTo(-w / 2, h / 2)
      ctx.closePath()
    } else ctx.rect(-w / 2, -h / 2, w, h)
    ctx.fill()
  } else if (source) {
    const sw = 'videoWidth' in source ? source.videoWidth : source.width
    const sh = 'videoHeight' in source ? source.videoHeight : source.height
    const crop = c.crop ?? { x: 0, y: 0, width: 1, height: 1 }
    const cw = sw * crop.width,
      ch = sh * crop.height
    const fit = (c.fit === 'cover' ? Math.max : Math.min)(p.width / cw, p.height / ch)
    const w = cw * fit,
      h = ch * fit
    if (c.mask && c.mask !== 'none') {
      ctx.beginPath()
      if (c.mask === 'circle') ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2)
      if (c.mask === 'oval') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
      if (c.mask === 'rounded') ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.14)
      if (c.mask === 'diamond') {
        ctx.moveTo(0, -h / 2)
        ctx.lineTo(w / 2, 0)
        ctx.lineTo(0, h / 2)
        ctx.lineTo(-w / 2, 0)
        ctx.closePath()
      }
      ctx.clip()
    }
    if (c.brightness !== 1 || c.contrast !== 1 || c.saturation !== 1)
      ctx.filter = `brightness(${c.brightness}) contrast(${c.contrast}) saturate(${c.saturation})`
    if ('toBuffer' in source)
      (ctx as SKRSContext2D).drawImage(source, sw * crop.x, sh * crop.y, cw, ch, -w / 2, -h / 2, w, h)
    else
      (ctx as CanvasRenderingContext2D).drawImage(
        source,
        sw * crop.x,
        sh * crop.y,
        cw,
        ch,
        -w / 2,
        -h / 2,
        w,
        h,
      )
  }
  ctx.restore()
}
export function wordIndex(cue: Cue, n: number) {
  const words = cue.text.trim().split(/\s+/).length
  const pos = (n - cue.start) / Math.max(1, cue.end - cue.start)
  if (cue.beats?.length === words)
    return Math.max(
      0,
      cue.beats.findLastIndex((v) => v <= pos),
    )
  return Math.max(0, Math.min(words - 1, Math.floor(words * pos)))
}
export function drawCue(ctx: Context, p: Plan, cue?: Cue, n = 0) {
  if (cue) {
    const bold = p.captionStyle === 'bold'
    ctx.translate(p.width / 2, p.height * 0.915)
    const size = p.captionSize ?? Math.min(p.height * 0.049, p.width * 0.055)
    type(
      ctx,
      bold ? cue.text.toUpperCase() : cue.text,
      size,
      bold ? 900 : 700,
      p.captionStyle === 'gold' ? '#ffdc82' : '#ffffff',
      p.width * 0.84,
      p.captionStyle === 'boxed',
      p.height * 0.34,
      'Inter',
      p.highlight ? wordIndex(cue, n) : -1,
      p.accent,
    )
  }
}
