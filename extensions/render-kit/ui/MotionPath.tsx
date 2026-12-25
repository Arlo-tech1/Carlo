import { useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { channels, clamp } from '../src/plan.ts'
import type { Clip, Key } from '../src/plan.ts'
import { motionPointKeys, motionTimes, motionTrace } from './motionPath.ts'
import type { MotionPoint } from './motionPath.ts'
import './motion-path.css'

export function MotionTrace({ clip, selected = false }: { clip: Clip; selected?: boolean }) {
  const path = useMemo(() => motionTrace(clip), [clip])
  if (!path) return null
  return (
    <svg
      className={'motion-trace' + (selected ? ' is-selected' : '')}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      data-motion-layer={clip.id}
      aria-hidden="true"
    >
      <path className="motion-trace-shadow" d={path} vectorEffect="non-scaling-stroke" />
      <path d={path} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

type Drag = {
  point: MotionPoint
  x: number
  y: number
  pointer: number
  width: number
  height: number
  moved: boolean
}

export function MotionPath({
  clip,
  frame,
  seek,
  commit,
  preview,
  error,
}: {
  clip: Clip
  frame: number
  seek: (frame: number) => void
  commit: (keys: Key[]) => void
  preview: (point?: MotionPoint) => void
  error: (message: string) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const gesture = useRef<Drag | null>(null)
  const skipClick = useRef(false)
  const [draft, showDraft] = useState<MotionPoint>()
  const times = useMemo(
    () => motionTimes(clip).filter((at) => at >= clip.head && at < clip.head + clip.frames),
    [clip],
  )
  const read = useMemo(() => channels(clip), [clip])
  const pathClip = useMemo(() => {
    if (!draft) return clip
    const keys = motionPointKeys(clip, draft)
    return keys ? { ...clip, keys } : clip
  }, [clip, draft])
  const sequenceFrame = (at: number) => clip.start + at - clip.head

  function save(point: MotionPoint) {
    const keys = motionPointKeys(clip, point)
    if (keys) {
      commit(keys)
      seek(sequenceFrame(point.at))
    } else error('This layer cannot store another motion keyframe.')
  }
  function cancel() {
    if (!gesture.current) return
    gesture.current = null
    showDraft(undefined)
    preview()
  }
  function move(event: PointerEvent<HTMLButtonElement>, done: boolean) {
    const active = gesture.current
    if (!active || event.pointerId !== active.pointer) return
    const dx = event.clientX - active.x
    const dy = event.clientY - active.y
    if (!active.moved && Math.hypot(dx, dy) < (event.pointerType === 'touch' ? 5 : 3)) {
      if (done) gesture.current = null
      return
    }
    if (!active.moved) seek(sequenceFrame(active.point.at))
    active.moved = true
    skipClick.current = true
    const next = {
      at: active.point.at,
      x: dx ? clamp(clamp(active.point.x) + dx / active.width, -4, 5) : active.point.x,
      y: dy ? clamp(clamp(active.point.y) + dy / active.height, -4, 5) : active.point.y,
    }
    if (done) {
      cancel()
      save(next)
    } else {
      showDraft(next)
      preview(next)
    }
  }

  return (
    <div ref={root} className="motion-path-points" role="group" aria-label={clip.id + ' motion path'}>
      <MotionTrace clip={pathClip} selected />
      {times.map((at) => {
        const point = { at, x: read('x', at), y: read('y', at) }
        const visible = draft?.at === at ? draft : point
        const n = sequenceFrame(at)
        const offCanvas = clamp(visible.x) !== visible.x || clamp(visible.y) !== visible.y
        const label = 'Motion point at frame ' + n
        return (
          <button
            key={at}
            type="button"
            className="motion-path-point"
            data-motion-at={at}
            data-off-canvas={offCanvas || undefined}
            data-motion-drag={draft?.at === at || undefined}
            aria-current={frame === n ? 'time' : undefined}
            aria-label={label}
            title={label + (clip.locked ? ' · Layer locked' : offCanvas ? ' · Outside canvas' : '')}
            style={{
              left: 'clamp(8px, ' + clamp(visible.x) * 100 + '%, calc(100% - 8px))',
              top: 'clamp(8px, ' + clamp(visible.y) * 100 + '%, calc(100% - 8px))',
            }}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return
              skipClick.current = false
              if (clip.locked) return
              const bounds = root.current!.getBoundingClientRect()
              if (!bounds.width || !bounds.height) return
              gesture.current = {
                point,
                x: event.clientX,
                y: event.clientY,
                pointer: event.pointerId,
                width: bounds.width,
                height: bounds.height,
                moved: false,
              }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => move(event, false)}
            onPointerUp={(event) => move(event, true)}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
            onClick={(event) => {
              if (event.detail === 0 || !skipClick.current) seek(n)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && gesture.current) {
                event.preventDefault()
                event.stopPropagation()
                cancel()
                return
              }
              if (event.altKey || event.ctrlKey || event.metaKey) return
              const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
              const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
              if (!dx && !dy && event.key !== 'Delete') return
              event.preventDefault()
              event.stopPropagation()
              if (clip.locked || (!dx && !dy)) return
              const step = event.shiftKey ? 0.05 : 0.01
              save({
                at,
                x: dx ? clamp(point.x) + dx * step : point.x,
                y: dy ? clamp(point.y) + dy * step : point.y,
              })
            }}
          />
        )
      })}
    </div>
  )
}
