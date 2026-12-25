import { TitleMove } from './TitleMove.tsx'
import type { Director } from './director.ts'
import { useEffect, useId, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { selectedSet } from './cut.ts'
import {
  Play,
  Pause,
  StepBack,
  StepForward,
  Maximize,
  Move,
  Columns2,
  Volume2,
  VolumeX,
  RefreshCw,
  Scan,
  Film,
  Layers as LayerIcon,
  Check,
  X,
  Copy,
  Lock,
  LockOpen,
  Trash2,
  Type,
  SlidersHorizontal,
} from 'lucide-react'
import { IconButton } from './Controls.tsx'
import { clock } from '../src/subtitles.ts'
import { duration, seconds, layer } from '../src/plan.ts'
import { positionClip } from './timeline.ts'
import { previewMove, snapCanvas } from './canvasSnap.ts'
import type { Plan, Clip } from '../src/plan.ts'

export type Movie = { url: string; peaks: number[]; source: Plan; width: number; height: number }
type Props = {
  director?: Director
  selected?: string
  selectedIds?: string[]
  select?: (id: string, add?: boolean) => void
  multiSelect?: boolean
  showLayerControls?: () => void
  action?: (op: 'duplicate' | 'delete' | 'front' | 'back' | 'lock' | 'unlock') => void
  position: (c: Clip, members?: string[]) => void
  movie?: Movie
  plan: Plan
  frame: number
  update: (n: number) => void
  go: (n: number) => void
  playback: { current: HTMLVideoElement | null }
  run: () => void
  busy: boolean
  onPlay: (v: boolean) => void
}
export function Monitor({
  director,
  movie,
  plan: p,
  frame,
  update,
  go,
  playback,
  run,
  busy,
  onPlay,
  selected,
  selectedIds,
  select,
  multiSelect,
  showLayerControls,
  action,
  position,
}: Props) {
  const [playing, play] = useState(false),
    [muted, mute] = useState(false),
    [guides, guide] = useState(false)
  const [failure, fail] = useState('')
  const [snapGuides, showSnapGuides] = useState<{ x?: number; y?: number }>()
  const area = useRef<HTMLDivElement>(null)
  const pending = useRef<
    | {
        pointer: number
        clip: Clip
        clickId: string
        members: string[]
        x: number
        y: number
        clientX: number
        clientY: number
        bounds: DOMRect
        canMove: boolean
        moved: boolean
      }
    | undefined
  >(undefined)
  const [moving, previewPosition] = useState<{ id: string; x: number; y: number }>()
  const [overlap, setOverlap] = useState<{ ids: string[]; frame: number; plan: Plan }>()
  const [layerPicker, showLayerPicker] = useState(false)
  const overlapButton = useRef<HTMLButtonElement>(null)
  const pickerId = useId()
  const picker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (layerPicker) picker.current?.querySelector<HTMLButtonElement>('li button')?.focus()
  }, [layerPicker])
  const overlapping = overlap?.frame === frame && overlap.plan === p ? overlap.ids : []
  const count = duration(p)
  const [draftQuality, setDraftQuality] = useState(false)
  const previewScale = Math.min(1, (draftQuality ? 600 : 1200) / Math.max(p.width, p.height))
  const [before, compare] = useState(false)
  useEffect(() => {
    if (director) {
      director.before = before
      director.onDraw()
    }
  }, [before, director])
  const [transform, setTransform] = useState(false)
  const [editTextRequest, requestTextEdit] = useState(0)
  const [menu, setMenu] = useState<{ x: number; y: number }>()
  const title =
    director && !playing && !busy
      ? p.clips.find(
          (c) =>
            c.id === selected &&
            c.kind !== 'audio' &&
            !c.hidden &&
            frame >= c.start &&
            frame < c.start + c.frames,
        )
      : undefined
  const handles = title ? [title] : []
  const selectionLocked =
    selectedIds?.some((id) => p.clips.find((c) => c.id === id)?.locked) ?? !!(title && title.locked)
  useEffect(() => onPlay(playing), [playing, onPlay])
  const dirty = movie && movie.source !== p
  const screen = useRef<HTMLCanvasElement>(null)
  const current = useRef(frame)
  current.current = frame
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key !== 'Escape' || !pending.current) return
      e.preventDefault()
      e.stopPropagation()
      pending.current = undefined
      previewPosition(undefined)
      showSnapGuides(undefined)
      director?.frame(current.current)
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [director])
  useEffect(() => {
    if (!director) return
    director.canvas = screen.current!
    director.onState = play
    director.onError = fail
    director.onFrame = update
    director.onDraw = () => director.frame(current.current)
    void director.setPlan(p, current.current)
  }, [director, p, update])
  useEffect(() => {
    if (director && !director.playing && !busy) director.frame(frame)
  }, [director, frame, playing, busy, previewScale])
  useEffect(() => {
    director?.mute(muted)
  }, [director, muted])
  const toggle = () => {
    if (director) {
      if (director.playing) director.pause()
      else void director.play(frame === count - 1 ? 0 : frame, count).catch((e) => fail(String(e)))
      return
    }
    const v = playback.current
    if (v) {
      if (v.paused) void v.play().catch((e) => fail(e.message))
      else v.pause()
    }
  }
  useEffect(() => {
    if (!playing || director) return
    let id = 0
    function tick() {
      if (playback.current)
        update(
          Math.min(
            count - 1,
            Math.floor((playback.current.currentTime * p.rate.num) / p.rate.den + 0.0001),
          ),
        )
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [playing, p.rate, count, playback, update])
  function layersAt(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return (
      director?.hitTests(
        frame,
        (event.clientX - rect.left) / rect.width,
        (event.clientY - rect.top) / rect.height,
      ) ?? []
    )
  }
  function rememberLayers(ids: string[]) {
    setOverlap(ids.length > 1 ? { ids, frame, plan: p } : undefined)
    showLayerPicker(false)
  }
  function startMove(event: PointerEvent<HTMLDivElement>) {
    if (
      !director ||
      playing ||
      busy ||
      pending.current ||
      event.button !== 0 ||
      (event.target as Element).closest('button, [data-mode], [data-move-handle], textarea')
    )
      return

    setMenu(undefined)
    const hits = layersAt(event)
    rememberLayers(hits)
    const outline = (event.target as Element).closest('[data-layer]')?.getAttribute('data-layer')
    const add = multiSelect || event.shiftKey || event.metaKey || event.ctrlKey
    const cycle = event.altKey && hits.length > 1
    const clickId = cycle ? hits[(hits.indexOf(selected ?? '') + 1) % hits.length] : (hits[0] ?? outline)
    if (!clickId) return
    // The visible pixel decides a click. The active outline remains a drag target,
    // including when its layer is behind another layer or has transparent pixels.
    const dragId = !add && !cycle && outline === selected ? (outline ?? clickId) : clickId
    const clip = p.clips.find((item) => item.id === dragId)
    if (!clip) return
    event.stopPropagation()
    if (add) {
      select?.(clickId, true)
      return
    }

    const members = selectedIds?.includes(dragId)
      ? selectedIds
      : selectedSet(p, dragId).map((item) => item.id)
    const pose = layer(clip, frame)
    pending.current = {
      pointer: event.pointerId,
      clip,
      clickId,
      members,
      x: pose.x,
      y: pose.y,
      clientX: event.clientX,
      clientY: event.clientY,
      bounds: event.currentTarget.getBoundingClientRect(),
      canMove: !p.clips.some((item) => members.includes(item.id) && item.locked),
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }
  function dragPosition(event: PointerEvent<HTMLDivElement>, drag: NonNullable<typeof pending.current>) {
    const rect = drag.bounds
    return snapCanvas(
      p,
      drag.clip,
      frame,
      drag.x + (event.clientX - drag.clientX) / rect.width,
      drag.y + (event.clientY - drag.clientY) / rect.height,
      rect.width,
      rect.height,
      event.altKey,
      drag.members,
    )
  }
  function moveLayer(event: PointerEvent<HTMLDivElement>) {
    const drag = pending.current
    if (!drag?.canMove || drag.pointer !== event.pointerId || !director) return
    const threshold = event.pointerType === 'touch' ? 5 : 3
    if (!drag.moved && Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < threshold)
      return
    if (!drag.moved && !selectedIds?.includes(drag.clip.id)) select?.(drag.clip.id, false)
    drag.moved = true
    const { x, y, guideX, guideY } = dragPosition(event, drag)
    showSnapGuides({ x: guideX, y: guideY })
    previewPosition({ id: drag.clip.id, x, y })
    director.frame(frame, director.canvas, previewMove(p, drag.members, drag.clip, frame, x, y))
    event.stopPropagation()
  }
  function finishMove(event: PointerEvent<HTMLDivElement>) {
    const drag = pending.current
    if (!drag || drag.pointer !== event.pointerId) return
    pending.current = undefined
    previewPosition(undefined)
    showSnapGuides(undefined)
    if (event.type === 'pointerup' && drag.moved) {
      const { x, y } = dragPosition(event, drag)
      position(positionClip(drag.clip, frame, x, y), drag.members)
    } else {
      if (event.type === 'pointerup') select?.(drag.clickId, false)
      director?.frame(frame)
    }
    event.stopPropagation()
  }
  function openContext(event: MouseEvent<HTMLDivElement>) {
    if (!director || busy || playing || (event.target as Element).closest('button, textarea')) return
    const hits = layersAt(event)
    rememberLayers(hits)
    const hit = hits.includes(selected ?? '') ? selected : hits[0]
    if (!hit) return
    event.preventDefault()
    select?.(hit, false)
    const rect = area.current!.getBoundingClientRect()
    setMenu({
      x: Math.max(0, Math.min(event.clientX - rect.left, rect.width - 182)),
      y: Math.max(0, Math.min(event.clientY - rect.top, rect.height - 230)),
    })
  }
  function closeLayerPicker() {
    showLayerPicker(false)
    overlapButton.current?.focus()
  }
  return (
    <div className="ar-work">
      <div className="ar-monitor">
        <div className="ar-monitorbar">
          <h3>{p.design ? 'Canvas' : 'Player'}</h3>
          <span>
            {director
              ? p.width + ' × ' + p.height + ' · ' + +(p.rate.num / p.rate.den).toFixed(2) + ' fps'
              : movie
                ? movie.width + ' × ' + movie.height
                : 'Offline render'}
          </span>
          <span className="ar-push" />
          {director && (
            <button
              aria-pressed={draftQuality}
              title="Reduce preview resolution for smoother editing"
              onClick={() => setDraftQuality(!draftQuality)}
            >
              Draft preview
            </button>
          )}
          {dirty && <small className="ar-warn">Changes pending</small>}
          {!director && (
            <button className={dirty ? 'ar-highlight' : ''} disabled={busy} onClick={run}>
              <RefreshCw />
              {dirty ? 'Update preview' : movie ? 'Refresh' : 'Build preview'}
            </button>
          )}
          {director && (
            <IconButton active={before} label="Compare original colours" click={() => compare(!before)}>
              <Columns2 />
            </IconButton>
          )}
          {director && (
            <IconButton
              label="Transform on canvas"
              active={transform}
              click={() => setTransform(!transform)}
            >
              <Move />
            </IconButton>
          )}
          <IconButton label="Safe areas" active={guides} click={() => guide(!guides)}>
            <Scan />
          </IconButton>
          {director && <small className="canvas-tip">Click to select · Drag to move</small>}
        </div>
        <div
          className="ar-screen"
          ref={area}
          onPointerDown={(event) => {
            if (event.target !== event.currentTarget) return
            setMenu(undefined)
            showLayerPicker(false)
          }}
        >
          {(title || overlapping.length > 1) && !playing && !busy && (
            <div className="canvas-selection-bar" aria-label="Selected layer actions">
              {title && <span title={title.id}>{title.id}</span>}
              {overlapping.length > 1 && (
                <button
                  ref={overlapButton}
                  type="button"
                  className="overlap-trigger"
                  aria-label="Pick overlapping layer"
                  aria-expanded={layerPicker}
                  aria-controls={pickerId}
                  title="Pick overlapping layer"
                  onClick={() => showLayerPicker(!layerPicker)}
                >
                  <LayerIcon aria-hidden="true" /> Overlap ({overlapping.length})
                </button>
              )}
              {title?.kind === 'text' && !selectionLocked && (
                <IconButton label="Edit selected text" click={() => requestTextEdit((n) => n + 1)}>
                  <Type />
                </IconButton>
              )}
              {title && (
                <>
                  {showLayerControls && (
                    <button
                      className="canvas-properties"
                      type="button"
                      aria-label="Edit layer controls"
                      title="Edit layer controls"
                      onClick={showLayerControls}
                    >
                      <SlidersHorizontal />
                    </button>
                  )}
                  <IconButton
                    label="Duplicate selected layer"
                    disabled={selectionLocked}
                    click={() => action?.('duplicate')}
                  >
                    <Copy />
                  </IconButton>
                  <IconButton
                    label={selectionLocked ? 'Unlock selected layers' : 'Lock selected layers'}
                    click={() => action?.(selectionLocked ? 'unlock' : 'lock')}
                  >
                    {selectionLocked ? <LockOpen /> : <Lock />}
                  </IconButton>
                  <IconButton
                    label="Delete selected layer"
                    disabled={selectionLocked || title.id === 'Blank canvas'}
                    click={() => action?.('delete')}
                  >
                    <Trash2 />
                  </IconButton>
                </>
              )}
            </div>
          )}
          {layerPicker && overlapping.length > 1 && !playing && !busy && (
            <div
              className="canvas-layer-picker"
              ref={picker}
              id={pickerId}
              role="group"
              aria-label="Overlapping layers"
              onKeyDown={(event) => {
                event.stopPropagation()
                if (event.key === 'Escape') closeLayerPicker()
              }}
            >
              <div>
                <strong>Overlapping layers</strong>
                <IconButton label="Close layer picker" click={closeLayerPicker}>
                  <X />
                </IconButton>
              </div>
              <ul>
                {overlapping.map((id) => {
                  const clip = p.clips.find((item) => item.id === id)!
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-pressed={selected === id}
                        onClick={() => {
                          select?.(id, false)
                          closeLayerPicker()
                        }}
                      >
                        <span>{clip.id}</span>
                        <small>{clip.kind}</small>
                        {clip.locked && <Lock aria-label="Locked" />}
                        {selected === id && <Check aria-hidden="true" />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          <button className="exit-expanded" onClick={() => area.current?.classList.remove('expanded')}>
            Close
          </button>
          {movie || director ? (
            <div
              className="ar-picture"
              data-interactive={director ? true : undefined}
              onPointerDownCapture={startMove}
              onPointerMoveCapture={moveLayer}
              onPointerUpCapture={finishMove}
              onPointerCancelCapture={finishMove}
              onLostPointerCapture={finishMove}
              onContextMenu={openContext}
              onDoubleClick={(event) => {
                if (
                  title?.kind !== 'text' ||
                  selectionLocked ||
                  (event.target as Element).closest('button, textarea, [data-mode], [data-move-handle]')
                )
                  return
                if (layersAt(event)[0] === title.id) requestTextEdit((n) => n + 1)
              }}
              style={{
                aspectRatio: p.width + '/' + p.height,
                width: 'min(100cqw, ' + (100 * p.width) / p.height + 'cqh)',
              }}
            >
              {director ? (
                <canvas
                  aria-label="Live composition"
                  ref={screen}
                  onClick={
                    p.design
                      ? undefined
                      : (e) => {
                          if (!playing && director) {
                            const rect = e.currentTarget.getBoundingClientRect()
                            if (
                              director.hitTest(
                                frame,
                                (e.clientX - rect.left) / rect.width,
                                (e.clientY - rect.top) / rect.height,
                              )
                            )
                              return
                          }
                          toggle()
                        }
                  }
                  width={Math.round(p.width * previewScale)}
                  height={Math.round(p.height * previewScale)}
                />
              ) : (
                movie && (
                  <video
                    ref={playback}
                    key={movie.url}
                    src={movie.url}
                    muted={muted}
                    playsInline
                    preload="auto"
                    onClick={p.design ? undefined : toggle}
                    onPlay={() => play(true)}
                    onPause={() => play(false)}
                    onEnded={() => {
                      play(false)
                      update(count - 1)
                    }}
                    onLoadedMetadata={(e) => {
                      fail('')
                      e.currentTarget.currentTime = seconds(frame, p.rate)
                    }}
                    onError={() => fail('This browser cannot play this preview. Use Edge or Chrome.')}
                  />
                )
              )}
              {director && snapGuides?.x !== undefined && (
                <i className="center-guide vertical" style={{ left: snapGuides.x * 100 + '%' }} />
              )}
              {director && snapGuides?.y !== undefined && (
                <i className="center-guide horizontal" style={{ top: snapGuides.y * 100 + '%' }} />
              )}
              {director &&
                handles.map((c) => (
                  <TitleMove
                    key={c.id + ':' + frame}
                    plan={p}
                    selection={{
                      ...layer(c, frame),
                      ...(moving?.id === c.id ? { x: moving.x, y: moving.y } : {}),
                    }}
                    director={director}
                    frame={frame}
                    commit={position}
                    selected={selectedIds?.includes(c.id) ?? c.id === selected}
                    selectedIds={selectedIds}
                    showHandles={transform || p.design || c.kind !== 'shape'}
                    editRequest={editTextRequest}
                  />
                ))}
              {guides && <div className="ar-guides" />}
            </div>
          ) : (
            <div className="ar-empty">
              <Film size={32} />
              <p>{busy ? 'Preparing your preview…' : 'Build a preview to review playback.'}</p>
            </div>
          )}
          {menu && !playing && !busy && (
            <div
              className="canvas-menu"
              style={{ left: menu.x, top: menu.y }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.stopPropagation()
                  setMenu(undefined)
                }
              }}
            >
              {overlapping.length > 1 && (
                <button
                  onClick={() => {
                    setMenu(undefined)
                    showLayerPicker(true)
                    overlapButton.current?.focus()
                  }}
                >
                  Pick overlapping layer
                </button>
              )}
              <button
                onClick={() => {
                  action?.('duplicate')
                  setMenu(undefined)
                }}
              >
                Duplicate
              </button>
              <button
                onClick={() => {
                  action?.('front')
                  setMenu(undefined)
                }}
              >
                Bring to front
              </button>
              <button
                onClick={() => {
                  action?.('back')
                  setMenu(undefined)
                }}
              >
                Send to back
              </button>
              <button
                onClick={() => {
                  action?.('delete')
                  setMenu(undefined)
                }}
              >
                Delete
              </button>
              <button onClick={() => setMenu(undefined)}>Close menu</button>
            </div>
          )}
          {before && <strong className="original-label">Original colours</strong>}
          {failure && <span role="alert">{failure}</span>}
        </div>
        <div className="ar-transport">
          <div className="ar-code">
            {clock(frame, p.rate)} <span>/ {clock(count, p.rate)}</span>
          </div>
          <div>
            <IconButton label="Previous frame" click={() => go(frame - 1)} disabled={!frame}>
              <StepBack />
            </IconButton>
            <IconButton label={playing ? 'Pause' : 'Play'} click={toggle} disabled={!movie && !director}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </IconButton>
            <IconButton label="Next frame" click={() => go(frame + 1)} disabled={frame === count - 1}>
              <StepForward />
            </IconButton>
          </div>
          <div>
            <IconButton
              label={muted ? 'Unmute preview' : 'Mute preview'}
              active={muted}
              click={() => mute(!muted)}
              disabled={!director && !movie?.peaks.length}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </IconButton>
            <IconButton
              label="Fullscreen"
              click={() => {
                const el = area.current!
                if (el.requestFullscreen)
                  void el.requestFullscreen().catch(() => fail('Fullscreen unavailable'))
                else el.classList.toggle('expanded')
              }}
              disabled={!movie && !director}
            >
              <Maximize />
            </IconButton>
          </div>
        </div>
      </div>
    </div>
  )
}
