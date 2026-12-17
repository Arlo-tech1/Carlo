import { useRef, useState } from 'react'
import type { Clip, Plan } from '../src/plan.ts'
import { duration, clamp } from '../src/plan.ts'
import { changeLayer } from '../src/edits.ts'
import { Film, Type, Image, Music } from 'lucide-react'
const icons = { video: Film, text: Type, audio: Music, image: Image }
type Gesture = { id: string; x: number; unit: number; edge: string }
export type Editing = {
  selected: string
  edit: (patch: Partial<Plan>) => void
  error: (s: string) => void
}
export function Tracks({
  plan,
  go,
  select,
  selected,
  edit,
  error,
}: { plan: Plan; go: (n: number) => void; select: (s: string) => void } & Editing) {
  const grid = useRef<HTMLDivElement>(null)
  const drag = useRef<Gesture | null>(null)
  const [ghost, setGhost] = useState<Clip>()
  const count = duration(plan)
  function delta(c: Clip, x: number) {
    const g = drag.current!
    const n = Math.round((x - g.x) * g.unit)
    if (g.edge === 'in') {
      const d = clamp(n, -c.head, c.frames - 1)
      return {
        ...c,
        start: c.start + Math.max(-c.start, d),
        head: c.head + Math.max(-c.start, d),
        frames: c.frames - Math.max(-c.start, d),
      }
    }
    if (g.edge === 'out') {
      const d = clamp(n, 1 - c.frames, c.tail)
      return { ...c, tail: c.tail - d, frames: c.frames + d }
    }
    return { ...c, start: Math.max(0, c.start + n) }
  }
  return (
    <div ref={grid} className="edit-lanes">
      {plan.clips.map((c) => {
        const v = ghost?.id === c.id ? ghost : c
        const Icon = icons[c.kind]
        return (
          <div key={c.id} className="edit-lane">
            <div
              className={
                'edit-block ' +
                c.kind +
                (selected === c.id ? ' selected' : '') +
                (c.hidden ? ' hidden-layer' : '')
              }
              style={{ left: (v.start / count) * 100 + '%', width: (v.frames / count) * 100 + '%' }}
              title={c.id + ' · ' + v.start + '–' + (v.start + v.frames) + ' fr'}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = {
                  id: c.id,
                  x: e.clientX,
                  unit: count / grid.current!.clientWidth,
                  edge: (e.target as HTMLElement).dataset.edge || '',
                }
                select(c.id)
                go(
                  clamp(
                    Math.floor(
                      ((e.clientX - grid.current!.getBoundingClientRect().left) * count) /
                        grid.current!.clientWidth,
                    ),
                    c.start,
                    c.start + c.frames - 1,
                  ),
                )
              }}
              onPointerMove={(e) => {
                if (drag.current?.id === c.id && e.currentTarget.hasPointerCapture(e.pointerId))
                  setGhost(delta(c, e.clientX))
              }}
              onPointerCancel={() => {
                drag.current = null
                setGhost(undefined)
              }}
              onPointerUp={(e) => {
                if (drag.current?.id !== c.id) return
                const changed = delta(c, e.clientX)
                drag.current = null
                setGhost(undefined)
                if (changed.frames === c.frames && changed.start === c.start) return
                try {
                  const op =
                    changed.frames === c.frames
                      ? { type: 'move' as const, start: changed.start }
                      : { type: 'trim' as const, from: changed.start, to: changed.start + changed.frames }
                  const clips =
                    changed.frames > c.frames
                      ? plan.clips.map((v) => (v.id === c.id ? changed : v))
                      : changeLayer(plan, c.id, op).plan.clips
                  edit({ clips })
                } catch {
                  error('The new duration would cut off captions. Adjust their timing first.')
                }
              }}
            >
              <i data-edge="in" title="Trim start" />
              <Icon size={13} />
              <span>
                {ghost?.id === c.id
                  ? v.start + ' + ' + v.frames + ' fr'
                  : c.kind === 'text'
                    ? c.text
                    : c.id}
              </span>
              <i data-edge="out" title="Trim end" />
            </div>
          </div>
        )
      })}
    </div>
  )
}
