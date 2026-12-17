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
} from 'lucide-react'
import { IconButton } from './Controls.tsx'
import { clock } from '../src/subtitles.ts'
import { duration, seconds, layer } from '../src/plan.ts'
import type { Plan, Clip } from '../src/plan.ts'

export type Movie = { url: string; peaks: number[]; source: Plan; width: number; height: number }
type Props = {
  director?: Director
  selected?: string
  selectedIds?: string[]
  select?: (id: string, add?: boolean) => void
  action?: (op: 'duplicate' | 'delete' | 'front' | 'back') => void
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
  const area = useRef<HTMLDivElement>(null)
  const count = duration(p)
  const [before, compare] = useState(false)
  useEffect(() => {
    if (director) {
      director.before = before
      director.onDraw()
    }
  }, [before, director])
  const [transform, setTransform] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number }>()
  const title =
    director &&
    !playing &&
    !busy &&
    p.clips.find(
      (c) =>
        c.id === selected &&
        (c.kind === 'text' || c.kind === 'image' || c.kind === 'video' || ((transform || p.design) && c.kind !== 'audio')) &&
        !c.locked &&
        !c.hidden &&
        frame >= c.start &&
        frame < c.start + c.frames,
    )
  const handles = title ? [title] : []
  useEffect(() => onPlay(playing), [playing, onPlay])
  const dirty = movie && movie.source !== p
  const screen = useRef<HTMLCanvasElement>(null)
  const current = useRef(frame)
  current.current = frame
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
        </div>
        <div className="ar-screen" ref={area}>
          <button className="exit-expanded" onClick={() => area.current?.classList.remove('expanded')}>
            Close
          </button>
          {movie || director ? (
            <div
              className="ar-picture"
              onClick={() => menu && setMenu(undefined)}
              onPointerDownCapture={(e) => {
                if (!director || playing || busy || e.button !== 0 ||
                    (e.target as Element).closest('[data-mode], textarea')) return
                const rect = e.currentTarget.getBoundingClientRect()
                const hit = director.hitTest(frame, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
                if (hit && (hit !== selected || e.shiftKey || e.metaKey || e.ctrlKey)) {
                  select?.(hit, e.shiftKey || e.metaKey || e.ctrlKey)
                  e.stopPropagation()
                }
              }}
              onContextMenu={
                p.design
                  ? (e) => {
                      e.preventDefault()
                      const rect = e.currentTarget.getBoundingClientRect()
                      const hit = director?.hitTest(frame, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
                      if (hit) select?.(hit)
                      setMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top })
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
                  onClick={p.design ? undefined : toggle}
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
