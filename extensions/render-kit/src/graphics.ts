import { shapePath } from './shapes.ts'
import type { SKRSContext2D, Canvas } from '@napi-rs/canvas'
import { clamp } from './plan.ts'
import type { Clip, Layer, Plan, Cue } from './plan.ts'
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
  stagger?: Clip['stagger'],
  at = 0,
  styled = false,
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
  if (!styled) {
    ctx.shadowColor = '#000000b0'
    ctx.shadowOffsetY = size * 0.045
    ctx.shadowBlur = size * 0.12
  }
  let index = 0
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * leading
    if (stagger) {
      const width = ctx.measureText(line).width
      const left =
        align === 'left' ? -blockWidth / 2 : align === 'right' ? blockWidth / 2 - width : -width / 2
      const units =
        stagger.unit === 'line'
          ? [{ text: line, offset: 0 }]
          : stagger.unit === 'word'
            ? Array.from(line.matchAll(/\S+/g), (m) => ({ text: m[0], offset: m.index }))
            : Array.from(graphemes.segment(line), ({ segment, index }) => ({
                text: segment,
                offset: index,
              })).filter((u) => u.text.trim())
      ctx.textAlign = 'left'
      const alpha = ctx.globalAlpha
      for (const unit of units) {
        const t = clamp((at - index++ * stagger.delay) / stagger.duration)
        if (!t) continue
        ctx.globalAlpha = alpha * t
        ctx.fillText(
          unit.text,
          left + ctx.measureText(line.slice(0, unit.offset)).width,
          y + (1 - t) ** 3 * size * stagger.distance,
        )
      }
      ctx.globalAlpha = alpha
      return
    }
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
  if (!c.stagger && c.animation === 'typewriter') {
    const glyphs = letters(text)
    text = glyphs.slice(0, Math.ceil(t * glyphs.length)).join('')
  } else if (!c.stagger && c.animation !== 'none') {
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
    c.stagger,
    l.at,
    !!c.visualEffect,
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
const maskBuffers = new WeakMap<Context, [Context, Context]>()
function scratch(ctx: Context): Context {
  const { width, height } = ctx.canvas
  if ('ownerDocument' in ctx.canvas) {
    const canvas = ctx.canvas.ownerDocument.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas.getContext('2d')!
  }
  if (typeof OffscreenCanvas !== 'undefined' && ctx.canvas instanceof OffscreenCanvas)
    return new OffscreenCanvas(width, height).getContext('2d') as unknown as Context
  const Ctor = ctx.canvas.constructor as new (w: number, h: number) => Canvas
  return new Ctor(width, height).getContext('2d')
}
function drawSurface(ctx: Context, image: Context['canvas']) {
  if ('toBuffer' in image) (ctx as SKRSContext2D).drawImage(image, 0, 0)
  else (ctx as CanvasRenderingContext2D).drawImage(image, 0, 0)
}
function maskShape(ctx: Context, l: Layer, p: Plan) {
  const width = l.maskWidth * p.width,
    height = l.maskHeight * p.height
  const x = (l.maskX - 0.5) * p.width,
    y = (l.maskY - 0.5) * p.height
  ctx.beginPath()
  if (l.clip.motionMask === 'ellipse') ctx.ellipse(x, y, width / 2, height / 2, 0, 0, 2 * Math.PI)
  else ctx.rect(x - width / 2, y - height / 2, width, height)
}
function enterLayer(ctx: Context, l: Layer, p: Plan) {
  entrance(ctx, l, p.width, p.height)
  ctx.translate(l.x * p.width, l.y * p.height)
  ctx.rotate((l.rotation * Math.PI) / 180)
  const scale = l.scale * (l.clip.transition === 'zoom' ? 1 + (1 - l.transition) * 0.32 : 1)
  ctx.scale(
    scale * (l.clip.stretchX ?? 1) * (l.clip.flipX ? -1 : 1),
    scale * (l.clip.stretchY ?? 1) * (l.clip.flipY ? -1 : 1),
  )
}
type Source = Canvas | HTMLCanvasElement | HTMLVideoElement | HTMLImageElement
export function draw(ctx: Context, l: Layer, p: Plan, source?: Source) {
  if (l.clip.scene || l.opacity <= 0 || l.transition === 0) return
  if (!l.clip.motionMask || l.maskFeather <= 0) return drawLayer(ctx, l, p, source)
  let buffers = maskBuffers.get(ctx)
  if (
    !buffers ||
    buffers[0].canvas.width !== ctx.canvas.width ||
    buffers[0].canvas.height !== ctx.canvas.height
  ) {
    buffers = [scratch(ctx), scratch(ctx)]
    maskBuffers.set(ctx, buffers)
  }
  const [pixels, alpha] = buffers
  const matrix = ctx.getTransform()
  for (const target of buffers) {
    target.resetTransform()
    target.clearRect(0, 0, target.canvas.width, target.canvas.height)
    target.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f)
  }
  drawLayer(pixels, l, p, source, true)
  alpha.save()
  enterLayer(alpha, l, p)
  alpha.globalAlpha = 1
  alpha.fillStyle = '#fff'
  alpha.filter =
    'blur(' +
    (l.maskFeather * Math.min(p.width, p.height) * Math.hypot(matrix.a, matrix.b) * l.scale) / 2 +
    'px)'
  maskShape(alpha, l, p)
  alpha.fill()
  alpha.restore()
  pixels.save()
  pixels.resetTransform()
  pixels.globalCompositeOperation = 'destination-in'
  drawSurface(pixels, alpha.canvas)
  pixels.restore()
  ctx.save()
  ctx.resetTransform()
  if (l.clip.blend) ctx.globalCompositeOperation = l.clip.blend
  drawSurface(ctx, pixels.canvas)
  ctx.restore()
}
function drawLayer(ctx: Context, l: Layer, p: Plan, source?: Source, feathering = false) {
  const c = l.clip
  if (l.opacity <= 0 || l.transition === 0) return
  ctx.save()
  ctx.globalAlpha = l.opacity
  if (c.blend && !feathering) ctx.globalCompositeOperation = c.blend
  enterLayer(ctx, l, p)
  const strength = c.effectAmount ?? 12
  if (c.visualEffect === 'shadow' || c.visualEffect === 'glow') {
    ctx.shadowColor = c.effectColor ?? (c.visualEffect === 'glow' ? '#8b5cf6' : '#000000')
    ctx.shadowBlur = strength
    ctx.shadowOffsetY = c.visualEffect === 'shadow' ? strength * 0.5 : 0
  }
  const effectFilter =
    c.visualEffect === 'blur'
      ? 'blur(' + strength + 'px)'
      : c.visualEffect === 'grayscale'
        ? 'grayscale(1)'
        : c.visualEffect === 'sepia'
          ? 'sepia(1)'
          : ''
  if (effectFilter) ctx.filter = effectFilter
  if (c.motionMask && !feathering) {
    maskShape(ctx, l, p)
    ctx.clip()
  }
  if (c.kind === 'text') title(ctx, l, p)
  else if (c.kind === 'shape') {
    const w = c.w!,
      h = c.h!
    ctx.fillStyle = c.color
    if (c.gradientColor) {
      const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
      g.addColorStop(0, c.color)
      g.addColorStop(1, c.gradientColor)
      ctx.fillStyle = g
    }
    shapePath(ctx, c.shape!, w, h, c.cornerRadius)
    if (!c.outlineOnly) ctx.fill()
    if (c.strokeWidth) {
      ctx.strokeStyle = c.strokeColor ?? c.color
      ctx.lineWidth = c.strokeWidth
      ctx.stroke()
    }
  } else if (source) {
    const sw = 'videoWidth' in source ? source.videoWidth : source.width
    const sh = 'videoHeight' in source ? source.videoHeight : source.height
    const crop = c.crop ?? { x: 0, y: 0, width: 1, height: 1 }
    const cw = sw * crop.width,
      ch = sh * crop.height
    const fit = (c.fit === 'cover' ? Math.max : Math.min)(p.width / cw, p.height / ch)
    const w = cw * fit,
      h = ch * fit
    if (c.frameShape) {
      shapePath(ctx, c.frameShape, w, h, c.cornerRadius)
      ctx.clip()
    }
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
      ctx.filter =
        effectFilter +
        ' ' +
        `brightness(${c.brightness}) contrast(${c.contrast}) saturate(${c.saturation})`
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
    if (c.strokeWidth) {
      shapePath(ctx, c.frameShape ?? 'rectangle', w, h, c.cornerRadius)
      ctx.strokeStyle = c.strokeColor ?? c.color
      ctx.lineWidth = c.strokeWidth * 2
      ctx.stroke()
    }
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
