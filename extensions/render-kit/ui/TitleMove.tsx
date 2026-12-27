import { useFramePreview } from './useFramePreview.ts'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PointerEvent } from 'react'
import type { Clip, Layer, Plan } from '../src/plan.ts'
import { clamp } from '../src/plan.ts'
import { positionClip } from './timeline.ts'
import { previewMove, snapCanvas } from './canvasSnap.ts'
import type { Director } from './director.ts'
import { Lock, Move, RotateCw, Scaling } from 'lucide-react'
type Pose = Pick<Layer, 'x' | 'y' | 'scale' | 'rotation'> & { stretchX?: number; stretchY?: number }
type Drag = { box: DOMRect; pointer: number; mode: string; x: number; y: number }
type Props = {
  handleBar: HTMLDivElement | null
  openPosition: () => void
  plan: Plan
  selection: Layer
  director: Director
  frame: number
  commit: (clip: Clip) => void
  selected?: boolean
  selectedIds?: string[]
  showHandles?: boolean
  editRequest?: number
}
export function TitleMove({
  handleBar,
  openPosition,
  plan,
  selection,
  director,
  frame,
  commit,
  selected = true,
  selectedIds,
  showHandles = true,
  editRequest = 0,
}: Props) {
  const paint = useFramePreview()
  const drag = useRef<Drag | undefined>(undefined)
  const [offset, move] = useState<Pose>()
  const [guides, guide] = useState<{ x?: number; y?: number }>()
  const [editing, setEditing] = useState(false)
  const [draft, write] = useState('')
  const lastEditRequest = useRef(editRequest)
  const c = selection.clip,
    { x, y, scale, rotation } = offset ?? selection
  useEffect(() => {
    if (lastEditRequest.current === editRequest) return
    lastEditRequest.current = editRequest
    if (c.kind === 'text' && !c.locked) {
      write(c.text ?? '')
      setEditing(true)
    }
  }, [editRequest, c])
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key !== 'Escape' || !drag.current) return
      e.preventDefault()
      e.stopPropagation()
      paint.cancel()
      drag.current = undefined
      move(undefined)
      guide(undefined)
      director.frame(frame)
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [director, frame, paint])
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return
    const target = e.target as Element
    const mode = target.closest('[data-move-handle]')
      ? 'move'
      : target.closest('[data-mode]')?.getAttribute('data-mode')
    if (editing || !mode) return
    if (c.locked || selectedIds?.some((id) => plan.clips.find((v) => v.id === id)?.locked)) return
    e.preventDefault()
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      box,
      x: e.clientX,
      y: e.clientY,
      mode,
      pointer: e.pointerId,
    }
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current!,
      box = d.box
    const a = box.left + box.width * selection.x,
      b = box.top + box.height * selection.y
    const next: Pose = {
      x: selection.x,
      y: selection.y,
      rotation: selection.rotation,
      scale: selection.scale,
    }
    if (d.mode === 'stretch-x' || d.mode === 'stretch-y') {
      const angle = (selection.rotation * Math.PI) / 180,
        dx = e.clientX - d.x,
        dy = e.clientY - d.y
      if (d.mode === 'stretch-x')
        next.stretchX = clamp(
          (c.stretchX ?? 1) +
            (2 * (dx * Math.cos(angle) + dy * Math.sin(angle))) /
              Math.max(1, box.width * width * selection.scale),
          0.1,
          4,
        )
      else
        next.stretchY = clamp(
          (c.stretchY ?? 1) +
            (2 * (-dx * Math.sin(angle) + dy * Math.cos(angle))) /
              Math.max(1, box.height * height * selection.scale),
          0.1,
          4,
        )
    } else if (d.mode === 'rotate')
      next.rotation = clamp(
        Math.round(
          selection.rotation +
            (180 / Math.PI) * (Math.atan2(e.clientY - b, e.clientX - a) - Math.atan2(d.y - b, d.x - a)),
        ),
        -36000,
        36000,
      )
    else if (d.mode === 'scale')
      next.scale = clamp(
        (selection.scale * Math.hypot(e.clientX - a, e.clientY - b)) /
          Math.max(1, Math.hypot(d.x - a, d.y - b)),
        0.01,
        20,
      )
    else {
      const snapped = snapCanvas(
        plan,
        c,
        frame,
        selection.x + (e.clientX - d.x) / box.width,
        selection.y + (e.clientY - d.y) / box.height,
        box.width,
        box.height,
        e.altKey,
        selectedIds,
      )
      next.x = snapped.x
      next.y = snapped.y
      return { next, guides: { x: snapped.guideX, y: snapped.guideY } }
    }
    return { next }
  }
  function update(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.pointer) return
    paint.schedule(() => {
      if (e.pointerId !== drag.current?.pointer || director.playing) return
      const { next, guides } = point(e)
      move(next)
      guide(guides)
      director.frame(
        frame,
        director.canvas,
        drag.current?.mode === 'move'
          ? previewMove(plan, selectedIds ?? [c.id], c, frame, next.x, next.y)
          : { id: c.id, ...next },
      )
    })
  }
  function stop(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.pointer) return
    paint.cancel()
    const d = drag.current,
      { next } = point(e)
    drag.current = undefined
    move(undefined)
    guide(undefined)
    if (e.type !== 'pointerup' || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 2) {
      director.frame(frame)
      return
    }
    if (d.mode === 'move') return commit(positionClip(c, frame, next.x, next.y))
    if (d.mode === 'stretch-x') return commit({ ...c, stretchX: next.stretchX })
    if (d.mode === 'stretch-y') return commit({ ...c, stretchY: next.stretchY })
    const property = d.mode === 'scale' ? 'scale' : 'rotation',
      value = next[property],
      at = selection.at
    if (!c.keys.some((k) => k.property === property)) commit({ ...c, [property]: value })
    else
      commit({
        ...c,
        keys: [
          ...c.keys.filter((k) => k.property !== property || k.at !== at),
          { at, property, value, ease: 'smooth' },
        ],
      })
  }
  const lines = (c.text ?? '').split('\n')
  const aspect =
    ((director.aspect(c.id) || plan.width / plan.height) *
      (c.crop ? c.crop.width / c.crop.height : 1) *
      plan.height) /
    plan.width
  const factor = c.fit === 'cover' ? Math.max(1, 1 / aspect) : Math.min(1, 1 / aspect)
  const width =
    c.kind === 'shape'
      ? c.w! / plan.width
      : c.kind === 'text'
        ? (Math.max(...lines.map((l) => l.length)) * (c.size * 0.74 + c.tracking) + 20) / plan.width
        : aspect * factor
  const height =
    c.kind === 'shape'
      ? c.h! / plan.height
      : c.kind === 'text'
        ? (lines.length * c.size * ((c.lineHeight ?? 1.24) + 0.14)) / plan.height
        : factor
  const progress = selection.intro
  const rise = c.animation === 'rise' ? ((1 - progress) ** 3 * c.size * scale) / plan.height : 0
  const slide = c.animation === 'slide' ? (1 - progress) ** 3 * 0.25 * scale : 0
  return (
    <>
      {offset && guides?.x !== undefined && (
        <i className="center-guide vertical" style={{ left: guides.x * 100 + '%' }} />
      )}
      {offset && guides?.y !== undefined && (
        <i className="center-guide horizontal" style={{ top: guides.y * 100 + '%' }} />
      )}
      <div
        className={'move-title' + (selected ? '' : ' move-unselected') + (c.locked ? ' move-locked' : '')}
        title={c.locked ? 'Position locked' : 'Drag to position'}
        aria-label={'Position layer ' + c.id}
        data-layer={c.id}
        data-media={c.kind === 'image' || c.kind === 'video' ? 'true' : undefined}
        data-compact={width * scale < 0.18 || height * scale < 0.18 ? 'true' : undefined}
        style={{
          left: (x - slide) * 100 + '%',
          top: (y + rise) * 100 + '%',
          width: clamp(width * scale * (offset?.stretchX ?? c.stretchX ?? 1), 0.04, 4) * 100 + '%',
          height: clamp(height * scale * (offset?.stretchY ?? c.stretchY ?? 1), 0.04, 4) * 100 + '%',
          transform: 'translate(-50%,-50%) rotate(' + rotation + 'deg)',
        }}
        onPointerDown={start}
        onPointerMove={update}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        {!editing && selected && !c.locked && (
          <>
            {['nw', 'ne', 'sw', 'se'].map((corner) => (
              <button
                key={corner}
                className={'selection-corner ' + corner}
                data-mode="scale"
                aria-label={'Resize ' + corner}
                title="Drag to resize"
                onClick={openPosition}
              />
            ))}
            <button
              className="selection-corner east"
              data-mode="stretch-x"
              aria-label="Stretch width"
              title="Drag to stretch width"
              onClick={openPosition}
            />
            <button
              className="selection-corner south"
              data-mode="stretch-y"
              aria-label="Stretch height"
              title="Drag to stretch height"
              onClick={openPosition}
            />
          </>
        )}
        {editing ? (
          <textarea
            autoFocus
            aria-label="Edit text on canvas"
            value={draft}
            onChange={(e) => write(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') {
                write(c.text ?? '')
                setEditing(false)
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            onBlur={() => {
              setEditing(false)
              if (draft.trim() && draft !== c.text) commit({ ...c, text: draft })
            }}
          />
        ) : (
          selected &&
          handleBar &&
          createPortal(
            c.locked ? (
              <span>
                <Lock aria-label="Position locked" /> Locked
              </span>
            ) : showHandles ? (
              <>
                <button
                  type="button"
                  data-move-handle=""
                  aria-label={'Move layer ' + c.id}
                  title="Drag to move"
                  onClick={openPosition}
                >
                  <Move />
                </button>
                <button
                  type="button"
                  data-mode="rotate"
                  aria-label="Rotate"
                  title="Drag to rotate"
                  onClick={openPosition}
                >
                  <RotateCw />
                </button>
                <button
                  type="button"
                  data-mode="scale"
                  title="Drag to resize"
                  aria-label={'Resize layer ' + c.id}
                  onClick={openPosition}
                >
                  <Scaling />
                </button>
              </>
            ) : null,
            handleBar,
          )
        )}
      </div>
    </>
  )
}
