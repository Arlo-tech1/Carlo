import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { Clip, Layer, Plan } from '../src/plan.ts'
import { clamp } from '../src/plan.ts'
import { positionClip } from './timeline.ts'
import type { Director } from './director.ts'
import { Move } from 'lucide-react'

type Point = { x: number; y: number }
type Drag = { from: Point; size: Point; pointer: number }
type Props = {
  plan: Plan
  selection: Layer
  director: Director
  frame: number
  commit: (clip: Clip) => void
}
export function TitleMove({ plan, selection, director, frame, commit }: Props) {
  const drag = useRef<Drag | undefined>(undefined)
  const [offset, move] = useState<Point>()
  const { clip: c, scale, rotation } = selection
  const x = offset?.x ?? selection.x,
    y = offset?.y ?? selection.y
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return
    e.preventDefault()
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      from: { x: e.clientX, y: e.clientY },
      size: { x: box.width, y: box.height },
      pointer: e.pointerId,
    }
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current!
    const axis = (name: 'x' | 'y', n: number) => {
      const value = selection[name] + (n - d.from[name]) / d.size[name]
      if (!e.altKey && Math.abs(value - 0.5) * d.size[name] < 5) return 0.5
      return clamp(Math.round(value * 10000) / 10000, 0, 1)
    }
    return { x: axis('x', e.clientX), y: axis('y', e.clientY) }
  }
  function update(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.pointer) return
    const next = point(e)
    move(next)
    director.frame(frame, director.canvas, { id: c.id, ...next })
  }
  function stop(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.pointer) return
    const { from } = drag.current
    const changed = Math.hypot(e.clientX - from.x, e.clientY - from.y) > 2
    const next = point(e)
    drag.current = undefined
    move(undefined)
    if (e.type === 'pointerup' && changed) commit(positionClip(c, frame, next.x, next.y))
    else director.frame(frame)
  }
  const lines = (c.text ?? '').split('\n')
  const width = Math.max(...lines.map((l) => l.length)) * (c.size * 0.74 + c.tracking)
  const progress = selection.intro
  const rise = c.animation === 'rise' ? ((1 - progress) ** 3 * c.size * scale) / plan.height : 0
  const slide = c.animation === 'slide' ? (1 - progress) ** 3 * 0.25 * scale : 0
  return (
    <>
      {offset && x === 0.5 && <i className="center-guide vertical" />}
      {offset && y === 0.5 && <i className="center-guide horizontal" />}
      <div
        className="move-title"
        title="Drag to position title"
        aria-label="Position title"
        style={{
          left: (x - slide) * 100 + '%',
          top: (y + rise) * 100 + '%',
          width: clamp(((width + 20) * scale) / plan.width, 0.07, 0.95) * 100 + '%',
          height: clamp((lines.length * c.size * 1.38 * scale) / plan.height, 0.04, 1) * 100 + '%',
          transform: 'translate(-50%,-50%) rotate(' + rotation + 'deg)',
        }}
        onPointerDown={start}
        onPointerMove={update}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        <Move />
      </div>
    </>
  )
}
