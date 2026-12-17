import { duration, frames, parsePlan } from './plan.ts'
import type { Clip, Plan } from './plan.ts'
export const blankCanvas = (plan: Plan) => ({
  id: 'Blank canvas',
  kind: 'shape',
  shape: 'rectangle',
  w: 1,
  h: 1,
  color: plan.background,
  hidden: true,
  start: 0,
  frames: Math.max(1, duration(plan)),
})

export type Operation =
  | { type: 'move'; start: number }
  | { type: 'trim'; from: number; to: number }
  | { type: 'restore' }
  | { type: 'split'; at: number }
  | { type: 'delete' }
  | { type: 'duplicate' }
  | { type: 'title'; at: number; text: string }
function unusedId(p: Plan, label: string) {
  const ids = new Set(p.clips.map((c) => c.id))
  const base = label.slice(0, 180)
  let number = 2,
    id = base
  while (ids.has(id)) id = base + ' ' + number++
  return id
}
// Keep the original local clock for source sampling, entrance animations, gain and keys.
// Both halves of a split remain editable without approximating cubic keyframe segments.
function slice(c: Clip, from: number, to: number): Clip {
  if (from < c.start || to > c.start + c.frames || to <= from)
    throw Error('Choose a cut inside the layer')
  return {
    ...c,
    start: from,
    frames: to - from,
    head: c.head + from - c.start,
    tail: c.tail + c.start + c.frames - to,
  }
}
export function changeLayer(plan: Plan, id: string, op: Operation) {
  const i = plan.clips.findIndex((c) => c.id === id),
    c = plan.clips[i]
  if (!c) throw Error('Unknown layer')
  const list: unknown[] = [...plan.clips]
  let selected = c.id
  switch (op.type) {
    case 'split': {
      selected = unusedId(plan, c.id + ' cut')
      list.splice(i, 1, slice(c, c.start, op.at), {
        ...slice(c, op.at, c.start + c.frames),
        id: selected,
      })
      break
    }
    case 'trim':
      list[i] = slice(c, op.from, op.to)
      break
    case 'restore':
      list[i] = {
        ...c,
        start: Math.max(0, c.start - c.head),
        head: 0,
        tail: 0,
        frames: c.frames + c.head + c.tail,
      }
      break
    case 'move':
      list[i] = { ...c, start: op.start }
      break
    case 'delete': {
      if (c.id === 'Blank canvas') return { plan, selected: c.id }
      list.splice(i, 1)
      if (!list.length) {
        list.push(blankCanvas(plan))
      }
      selected = (list[Math.min(i, list.length - 1)] as Clip).id
      break
    }
    case 'duplicate': {
      selected = unusedId(plan, c.id + ' copy')
      list.splice(i + 1, 0, { ...c, id: selected, start: c.start + c.frames })
      break
    }
    case 'title': {
      if (plan.clips.length === 1 && plan.clips[0].id === 'Blank canvas') list.length = 0
      selected = unusedId(plan, 'Title')
      const n = Math.min(duration(plan) - op.at, frames(3, plan.rate))
      list.push({
        id: selected,
        kind: 'text',
        text: op.text,
        start: op.at,
        frames: n,
        size: Math.max(1, plan.height * 0.09),
        animation: 'rise',
        intro: Math.min(n, frames(0.5, plan.rate)),
      })
      break
    }
  }
  const next = parsePlan({ ...plan, clips: list })
  return { plan: next, selected }
}
