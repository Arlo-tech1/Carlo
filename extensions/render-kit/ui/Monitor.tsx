import { TitleMove } from './TitleMove.tsx'
import type { Director } from './director.ts'
import { useEffect, useRef, useState } from 'react'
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
  Copy,
  Lock,
  LockOpen,
  Trash2,
  Type,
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
  action?: (op: 'duplicate' | 'delete' | 'front' | 'back' | 'lock' | 'unlock') => void
  position: (c: Clip) => void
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
        members: string[]
        x: number
        y: number
        clientX: number
        clientY: number
        moved: boolean
      }
    | undefined
  >(undefined)
  const count = duration(p)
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
    director &&
    !playing &&
    !busy &&
    p.clips.find(
      (c) =>
        c.id === selected &&
        (c.kind === 'text' ||
          c.kind === 'image' ||
          c.kind === 'video' ||
          ((transform || p.design) && c.kind !== 'audio')) &&
        !c.hidden &&
        frame >= c.start &&
        frame < c.start + c.frames,
    )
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
  }, [director, frame, playing, busy])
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
          {p.design && (
            <small className="canvas-tip">Click to select · Drag to move · Alt-click behind</small>
          )}
        </div>
        <div className="ar-screen" ref={area}>
          {p.design && title && (
            <div className="canvas-selection-bar" aria-label="Selected layer actions">
              <span title={title.id}>{title.id}</span>
              {title.kind === 'text' && !selectionLocked && (
                <IconButton label="Edit selected text" click={() => requestTextEdit((n) => n + 1)}>
                  <Type />
                </IconButton>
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
            </div>
          )}
          <button className="exit-expanded" onClick={() => area.current?.classList.remove('expanded')}>
            Close
          </button>
          {movie || director ? (
            <div
              className="ar-picture"
              onClick={() => menu && setMenu(undefined)}
              onPointerDownCapture={(e) => {
                if (
                  !director ||
                  playing ||
                  busy ||
                  e.button !== 0 ||
                  (e.target as Element).closest('[data-mode], textarea')
                )
                  return
                const handle = (e.target as Element).closest('[data-layer]')?.getAttribute('data-layer')
                const selectedClip = p.clips.find((c) => c.id === selected)
                if (
                  handle === selected &&
                  (selectedClip?.kind === 'text' || selectedClip?.kind === 'shape') &&
                  !e.altKey &&
                  !e.shiftKey &&
                  !e.metaKey &&
                  !e.ctrlKey
                )
                  return
                const rect = e.currentTarget.getBoundingClientRect()
                const hits = director.hitTests(
                  frame,
                  (e.clientX - rect.left) / rect.width,
                  (e.clientY - rect.top) / rect.height,
                )
                const hit =
                  e.altKey && hits.length > 1
                    ? hits[(hits.indexOf(selected ?? '') + 1) % hits.length]
                    : hits[0]
                if (!hit) return
                const add = e.shiftKey || e.metaKey || e.ctrlKey
                const onHandle =
                  (e.target as Element).closest('[data-layer]')?.getAttribute('data-layer') === hit
                if (hit === selected && onHandle && !add && !e.altKey) return
                if (add || !selectedIds?.includes(hit)) select?.(hit, add)
                e.stopPropagation()
                if (add) return
                const clip = p.clips.find((c) => c.id === hit)
                const members = selectedIds?.includes(hit) ? selectedIds : [hit]
                if (!clip || members.some((id) => p.clips.find((c) => c.id === id)?.locked)) return
                const current = layer(clip, frame)
                pending.current = {
                  pointer: e.pointerId,
                  clip,
                  members,
                  x: current.x,
                  y: current.y,
                  clientX: e.clientX,
                  clientY: e.clientY,
                  moved: false,
                }
                e.currentTarget.setPointerCapture(e.pointerId)
                e.preventDefault()
              }}
              onPointerMoveCapture={(e) => {
                const drag = pending.current
                if (!drag || drag.pointer !== e.pointerId || !director) return
                if (Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) < 2 && !drag.moved)
                  return
                drag.moved = true
                const rect = e.currentTarget.getBoundingClientRect()
                const snapped = snapCanvas(
                  p,
                  drag.clip,
                  frame,
                  drag.x + (e.clientX - drag.clientX) / rect.width,
                  drag.y + (e.clientY - drag.clientY) / rect.height,
                  rect.width,
                  rect.height,
                  e.altKey,
                  drag.members,
                )
                showSnapGuides({ x: snapped.guideX, y: snapped.guideY })
                director.frame(
                  frame,
                  director.canvas,
                  previewMove(p, drag.members, drag.clip, frame, snapped.x, snapped.y),
                )
                e.stopPropagation()
              }}
              onPointerUpCapture={(e) => {
                const drag = pending.current
                if (!drag || drag.pointer !== e.pointerId) return
                pending.current = undefined
                showSnapGuides(undefined)
                if (drag.moved) {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const snapped = snapCanvas(
                    p,
                    drag.clip,
                    frame,
                    drag.x + (e.clientX - drag.clientX) / rect.width,
                    drag.y + (e.clientY - drag.clientY) / rect.height,
                    rect.width,
                    rect.height,
                    e.altKey,
                    drag.members,
                  )
                  position(positionClip(drag.clip, frame, snapped.x, snapped.y))
                } else director?.frame(frame)
                e.stopPropagation()
              }}
              onPointerCancelCapture={() => {
                pending.current = undefined
                showSnapGuides(undefined)
                director?.frame(frame)
              }}
              onContextMenu={
                p.design
                  ? (e) => {
                      e.preventDefault()
                      const rect = e.currentTarget.getBoundingClientRect()
                      const hit = director?.hitTest(
                        frame,
                        (e.clientX - rect.left) / rect.width,
                        (e.clientY - rect.top) / rect.height,
                      )
                      if (!hit) return setMenu(undefined)
                      select?.(hit)
                      setMenu({
                        x: Math.max(0, Math.min(e.clientX - rect.left, rect.width - 168)),
                        y: Math.max(0, Math.min(e.clientY - rect.top, rect.height - 180)),
                      })
                    }
                  : undefined
              }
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
                  width={Math.round(p.width * Math.min(1, 1200 / Math.max(p.width, p.height)))}
                  height={Math.round(p.height * Math.min(1, 1200 / Math.max(p.width, p.height)))}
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
                    selection={layer(c, frame)}
                    director={director}
                    frame={frame}
                    commit={position}
                    selected={selectedIds?.includes(c.id) ?? c.id === selected}
                    selectedIds={selectedIds}
                    editRequest={editTextRequest}
                    select={select}
                  />
                ))}
              {p.design && menu && (
                <div className="canvas-menu" style={{ left: menu.x, top: menu.y }}>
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
              {guides && <div className="ar-guides" />}
            </div>
          ) : (
            <div className="ar-empty">
              <Film size={32} />
              <p>{busy ? 'Preparing your preview…' : 'Build a preview to review playback.'}</p>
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
