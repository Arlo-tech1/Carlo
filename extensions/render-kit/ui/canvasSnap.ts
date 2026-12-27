import { clamp, layer } from '../src/plan.ts'
import type { Clip, Plan } from '../src/plan.ts'

export function snapAxis(value: number, pixels: number, targets: number[], bypass = false) {
  const position = clamp(Math.round(value * 10000) / 10000)
  if (bypass) return { position }
  let guide: number | undefined
  let distance = 6
  for (const target of [0.5, ...targets]) {
    const next = Math.abs(position - target) * pixels
    if (next < distance) {
      distance = next
      guide = target
    }
  }
  return { position: guide ?? position, guide }
}

export function snapCanvas(
  p: Plan,
  clip: Clip,
  frame: number,
  x: number,
  y: number,
  width: number,
  height: number,
  bypass = false,
  excludedIds: string[] = [],
) {
  const xs: number[] = []
  const ys: number[] = []
  if (!bypass) {
    const exclude = new Set([clip.id, ...excludedIds])
    for (const c of p.clips) {
      if (
        exclude.has(c.id) ||
        c.kind === 'audio' ||
        c.hidden ||
        frame < c.start ||
        frame >= c.start + c.frames
      )
        continue
      const pose = layer(c, frame)
      xs.push(pose.x)
      ys.push(pose.y)
    }
  }
  const horizontal = snapAxis(x, width, xs, bypass)
  const vertical = snapAxis(y, height, ys, bypass)
  return {
    x: horizontal.position,
    y: vertical.position,
    guideX: horizontal.guide,
    guideY: vertical.guide,
  }
}

export function previewMove(p: Plan, ids: string[], clip: Clip, frame: number, x: number, y: number) {
  const active = new Set(ids.includes(clip.id) ? ids : [clip.id])
  const origin = layer(clip, frame)
  const dx = x - origin.x
  const dy = y - origin.y
  return p.clips
    .filter(
      (c) =>
        active.has(c.id) && c.kind !== 'audio' && !c.hidden && frame >= c.start && frame < c.start + c.frames,
    )
    .map((c) => {
      const pose = c === clip ? origin : layer(c, frame)
      return {
        id: c.id,
        x: clamp(pose.x + dx),
        y: clamp(pose.y + dy),
        scale: pose.scale,
        rotation: pose.rotation,
      }
    })
}
