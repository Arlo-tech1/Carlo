import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { clamp } from '../src/plan.ts'
import type { Clip, Key, Property } from '../src/plan.ts'

export const keyframeLabels: Record<Property, string> = {
  x: 'Horizontal position',
  y: 'Vertical position',
  scale: 'Scale',
  rotation: 'Rotation',
  opacity: 'Opacity',
  volume: 'Volume',
  maskX: 'Mask center X',
  maskY: 'Mask center Y',
  maskWidth: 'Mask width',
  maskHeight: 'Mask height',
  maskFeather: 'Mask feather',
}

type Props = {
  clip: Clip
  view: Clip
  visible: number
  selected: boolean
  frame: number
  frameWidth: number
  beatTargets?: number[]
  percent: (frame: number) => string
  scroller: RefObject<HTMLDivElement | null>
  onSeek: (frame: number, keys: Key[]) => void
  onEdit: (keys: Key[]) => void
  error: (message: string) => void
}
type Drag = { at: number; x: number; scroll: number; pointer: number }
type Preview = { from: number; to: number; conflict: boolean }

export function TimelineKeyframes({
  clip,
  view,
  visible,
  selected,
  frame,
  frameWidth,
  beatTargets,
  percent,
  scroller,
  onSeek,
  onEdit,
  error,
}: Props) {
  const groups = useMemo(() => {
    const byTime = new Map<number, Key[]>()
    for (const key of clip.keys) {
      const group = byTime.get(key.at)
      if (group) group.push(key)
      else byTime.set(key.at, [key])
    }
    return new Map([...byTime].sort(([a], [b]) => a - b))
  }, [clip.keys])
  const [preview, showPreview] = useState<Preview>()
  const drag = useRef<Drag | null>(null)
  const skipClick = useRef(false)
  const rail = useRef<HTMLDivElement>(null)
  const focusAt = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (focusAt.current === null) return
    rail.current
      ?.querySelector<HTMLButtonElement>('[data-keyframe-at="' + focusAt.current + '"]')
      ?.focus({ preventScroll: true })
    focusAt.current = null
  }, [groups])

  const sequenceFrame = (at: number) => view.start + at - view.head
  const first = view.head
  const last = first + visible - 1
  function destination(from: number, offset: number): Preview {
    const to = clamp(from + offset, first, last)
    const moving = groups.get(from) ?? []
    const conflict =
      from !== to &&
      moving.some((key) => groups.get(to)?.some((other) => other.property === key.property))
    return { from, to, conflict }
  }
  function retime({ from, to, conflict }: Preview, keepFocus = false) {
    if (clip.locked || from === to) return
    if (conflict) {
      error('A keyframe for one of these properties already exists at that frame.')
      return
    }
    const keys = groups.get(from)
    if (!keys) return
    if (keepFocus) focusAt.current = to
    onEdit(clip.keys.map((key) => (key.at === from ? { ...key, at: to } : key)))
    onSeek(sequenceFrame(to), keys)
  }
  function cancelDrag() {
    drag.current = null
    showPreview(undefined)
  }
  function move(e: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = drag.current
    const wrap = scroller.current
    if (!active || active.pointer !== e.pointerId || !wrap) return
    const dx = e.clientX - active.x
    if (!commit && Math.abs(dx) > 4 && wrap.scrollWidth > wrap.clientWidth) {
      const bounds = wrap.getBoundingClientRect()
      const labelWidth = wrap.querySelector('.time-label')?.clientWidth ?? 0
      if (e.clientX > bounds.right - 18) wrap.scrollLeft += 12
      if (e.clientX < bounds.left + labelWidth + 12) wrap.scrollLeft -= 12
    }
    const delta = dx + wrap.scrollLeft - active.scroll
    if (Math.abs(delta) < 4 && !skipClick.current) {
      if (commit) cancelDrag()
      return
    }
    skipClick.current = true
    let offset = Math.round(delta / frameWidth)
    if (!e.altKey && beatTargets?.length) {
      const wanted = sequenceFrame(active.at + offset)
      const nearby = beatTargets.reduce(
        (best, beat) => (Math.abs(beat - wanted) < Math.abs(best - wanted) ? beat : best),
        Infinity,
      )
      if (Math.abs(nearby - wanted) * frameWidth < 7) offset += nearby - wanted
    }
    const next = destination(active.at, offset)
    if (commit) {
      cancelDrag()
      retime(next, document.activeElement === e.currentTarget)
    } else showPreview(next)
  }

  return (
    <div
      ref={rail}
      role="group"
      aria-label={clip.id + ' keyframes'}
      className={'timeline-keyframes' + (selected ? ' is-selected' : '')}
    >
      {[...groups]
        .filter(([at]) => at >= first && at <= last)
        .map(([at, keys]) => {
          const active = preview?.from === at ? preview : undefined
          const n = sequenceFrame(active?.to ?? at)
          const title = keys.map((key) => keyframeLabels[key.property]).join(', ') + ' · frame ' + n
          return (
            <button
              key={at}
              type="button"
              className="timeline-key"
              data-keyframe-at={at}
              data-first-frame={n === 0 || undefined}
              data-dragging={active ? true : undefined}
              data-conflict={active?.conflict || undefined}
              data-locked={clip.locked || undefined}
              aria-label={clip.id + ' · ' + title}
              aria-current={n === frame ? 'time' : undefined}
              title={clip.locked ? title + ' · Layer locked' : title}
              style={{ left: percent(n) }}
              onPointerDown={(e) => {
                if (e.button !== 0 || !e.isPrimary) return
                skipClick.current = false
                if (clip.locked) return
                drag.current = {
                  at,
                  x: e.clientX,
                  scroll: scroller.current?.scrollLeft ?? 0,
                  pointer: e.pointerId,
                }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => move(e, false)}
              onPointerUp={(e) => move(e, true)}
              onPointerCancel={cancelDrag}
              onLostPointerCapture={cancelDrag}
              onClick={(e) => {
                if (e.detail === 0 || !skipClick.current) onSeek(sequenceFrame(at), keys)
              }}
              onKeyDown={(e) => {
                if (e.altKey || e.ctrlKey || e.metaKey) return
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Delete') return
                e.stopPropagation()
                e.preventDefault()
                if (e.key === 'Delete') return
                const step = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1)
                retime(destination(at, step), true)
              }}
            />
          )
        })}
    </div>
  )
}
