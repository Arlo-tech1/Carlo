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
  const others = p.clips.filter(
    (c) =>
      c.id !== clip.id &&
      !excludedIds.includes(c.id) &&
      c.kind !== 'audio' &&
      !c.hidden &&
      frame >= c.start &&
      frame < c.start + c.frames,
  )
  const horizontal = snapAxis(
    x,
    width,
    others.map((c) => layer(c, frame).x),
    bypass,
  )
  const vertical = snapAxis(
    y,
    height,
    others.map((c) => layer(c, frame).y),
    bypass,
  )
  return {
    x: horizontal.position,
    y: vertical.position,
    guideX: horizontal.guide,
    guideY: vertical.guide,
  }
}

export function previewMove(p: Plan, ids: string[], clip: Clip, frame: number, x: number, y: number) {
  const active = ids.includes(clip.id) ? ids : [clip.id]
  const origin = layer(clip, frame)
  const dx = x - origin.x
  const dy = y - origin.y
  return p.clips
    .filter(
      (c) =>
        active.includes(c.id) &&
        c.kind !== 'audio' &&
        !c.hidden &&
        frame >= c.start &&
        frame < c.start + c.frames,
    )
    .map((c) => {
      const pose = layer(c, frame)
      return {
        id: c.id,
        x: clamp(pose.x + dx),
        y: clamp(pose.y + dy),
        scale: pose.scale,
        rotation: pose.rotation,
      }
    })
}
