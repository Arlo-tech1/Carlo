import { useFramePreview } from './useFramePreview.ts'
import { Guides } from './Guides.tsx'
import { flushSync } from 'react-dom'
import { compositionEditorPlan } from './compositions.ts'
import { CanvasToolbar } from './CanvasToolbar.tsx'
import type { LayerTool } from './CanvasToolbar.tsx'
import { CanvasActionMenu } from './CanvasActionMenu.tsx'
import type { CanvasAction } from './CanvasActionMenu.tsx'
import { TitleMove } from './TitleMove.tsx'
import { MotionPath, MotionTrace } from './MotionPath.tsx'
import { isMotionLayer, motionPointKeys } from './motionPath.ts'
import type { MotionPoint } from './motionPath.ts'
import type { Director } from './director.ts'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent, ReactNode } from 'react'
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
  Check,
  X,
  Lock,
  Route,
  Plus,
} from 'lucide-react'
import { IconButton } from './Controls.tsx'
import { clock } from '../src/subtitles.ts'
import { clamp, duration, seconds, layer } from '../src/plan.ts'
import { positionClip } from './timeline.ts'
import { previewMove, snapCanvas } from './canvasSnap.ts'
import type { Plan, Clip, Key } from '../src/plan.ts'

export type Movie = { url: string; peaks: number[]; source: Plan; width: number; height: number }
type Props = {
  guides: string[]
  setGuides: (items: string[]) => void
  preferences?: string[]
  selectionTools?: ReactNode
  zoom: number
  surfaceKey: string
  openMenu: () => void
  deselect: () => void
  director?: Director
  openComposition?: string
  selected?: string
  selectedIds?: string[]
  select?: (id: string, add?: boolean) => void
  multiSelect?: boolean
  openLayerTool: (tool: LayerTool) => void
  openFonts: () => void
  updateLayer: (patch: Partial<Clip>) => void
  replaceLayer: (file: File) => void
  replacingLayer: boolean
  action: (op: CanvasAction) => void
  canPaste: boolean
  position: (c: Clip, members?: string[]) => void
  updateMotionKeys: (id: string, keys: Key[]) => void
  motionError: (message: string) => void
  movie?: Movie
  plan: Plan
  setBackground: (color: string) => void
  frame: number
  update: (n: number) => void
  go: (n: number) => void
  playback: { current: HTMLVideoElement | null }
  run: () => void
  busy: boolean
  onPlay: (v: boolean) => void
}
export function Monitor({
  guides,
  setGuides,
  preferences = [],
  selectionTools,
  zoom,
  surfaceKey,
  openMenu,
  deselect,
  director,
  openComposition,
  movie,
  plan: p,
  setBackground,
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
  openLayerTool,
  openFonts,
  updateLayer,
  replaceLayer,
  replacingLayer,
  action,
  canPaste,
  position,
  updateMotionKeys,
  motionError,
}: Props) {
  const [playing, play] = useState(false),
    [muted, mute] = useState(false)
  const safeAreas =
    guides.includes('Action safe') && guides.includes('Title safe') && !guides.includes('Hide guides')
  function toggleSafeAreas() {
    const list = guides.filter((item) => !['Hide guides', 'Action safe', 'Title safe'].includes(item))
    setGuides(safeAreas ? list : [...list, 'Action safe', 'Title safe'])
  }
  const [failure, fail] = useState('')
  const [handleBar, setHandleBar] = useState<HTMLDivElement | null>(null)

  const [snapGuides, showSnapGuides] = useState<{ x?: number; y?: number }>()
  const area = useRef<HTMLDivElement>(null)
  const dragPaint = useFramePreview()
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
    if (layerPicker)
      picker.current?.querySelector<HTMLButtonElement>('li button')?.focus({ preventScroll: true })
  }, [layerPicker])
  const overlapping = overlap?.frame === frame && overlap.plan === p ? overlap.ids : []
  const count = useMemo(() => duration(p), [p])
  const renderPlan = useMemo(
    () => (openComposition ? compositionEditorPlan(p, openComposition) : p),
    [p, openComposition],
  )
  const [viewTools, showViewTools] = useState(false)
  useEffect(() => showViewTools(false), [selected])
  const [draftQuality, setDraftQuality] = useState(() => preferences.includes('Lightweight preview'))
  // During playback render at up to twice the displayed size. Pausing for
  // detail work restores the full monitor. Export uses a separate canvas.
  const [playbackLimit, setPlaybackLimit] = useState(1200)
  const previewLimit = draftQuality ? 600 : playing && !busy ? playbackLimit : 1200
  const previewScale = Math.min(1, previewLimit / Math.max(p.width, p.height))
  const [before, compare] = useState(false)
  useEffect(() => {
    if (director) {
      director.before = before
      director.onDraw()
    }
  }, [before, director])
  const [transform, setTransform] = useState(false)
  const [showMotionPaths, setMotionPaths] = useState(!!p.motionGraphics)
  const motionTools = !!director && !p.design
  const editMotion = motionTools && showMotionPaths && !playing && !busy
  const motionClip = editMotion
    ? p.clips.find((clip) => clip.id === selected && isMotionLayer(clip))
    : undefined
  const previewPaths = editMotion
    ? p.clips.filter(
        (clip) =>
          clip.id !== selected &&
          clip.sceneParent === openComposition &&
          isMotionLayer(clip) &&
          frame >= clip.start &&
          frame < clip.start + clip.frames &&
          clip.keys.some((key) => key.property === 'x' || key.property === 'y'),
      )
    : []
  const motionAt = motionClip ? frame - motionClip.start + motionClip.head : 0
  const hasMotionPoint =
    motionClip?.keys.some((key) => key.at === motionAt && key.property === 'x') &&
    motionClip.keys.some((key) => key.at === motionAt && key.property === 'y')
  const canAddMotion =
    !!motionClip &&
    !motionClip.locked &&
    motionAt >= motionClip.head &&
    motionAt < motionClip.head + motionClip.frames &&
    !hasMotionPoint &&
    motionClip.keys.length < 10000

  function addMotionPoint() {
    if (!motionClip || !canAddMotion) return
    const { x, y } = layer(motionClip, frame)
    const keys = motionPointKeys(motionClip, { at: motionAt, x, y })
    if (keys) updateMotionKeys(motionClip.id, keys)
    else motionError('This layer cannot store another motion keyframe.')
  }
  const [editTextRequest, requestTextEdit] = useState(0)
  const [menu, setMenu] = useState<{ selection?: string; x?: number; y?: number }>()
  useEffect(() => {
    setMenu(undefined)
    showLayerPicker(false)
  }, [surfaceKey])
  const more = useRef<HTMLButtonElement>(null)
  const activeLayer =
    director && !playing && !busy
      ? p.clips.find((c) => c.id === selected && !c.hidden && frame >= c.start && frame < c.start + c.frames)
      : undefined
  const title = activeLayer?.kind !== 'audio' ? activeLayer : undefined
  const handles = title ? [title] : []
  const selectionLocked =
    selectedIds?.some((id) => p.clips.find((c) => c.id === id)?.locked) ?? !!(title && title.locked)
  useEffect(() => onPlay(playing), [playing, onPlay])
  const dirty = movie && movie.source !== p
  const screen = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = screen.current
    if (!canvas || p.design) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) setPlaybackLimit(clamp(Math.ceil(Math.max(width, height) * 2), 600, 1200))
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [director, p.design])
  const current = useRef(frame)
  current.current = frame
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key !== 'Escape' || !pending.current) return
      e.preventDefault()
      e.stopPropagation()
      dragPaint.cancel()
      pending.current = undefined
      previewPosition(undefined)
      showSnapGuides(undefined)
      director?.frame(current.current)
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [director, dragPaint])
  useEffect(() => {
    if (!director) return
    director.canvas = screen.current!
    director.onState = play
    director.onError = fail
    director.onFrame = update
    director.onDraw = () => director.frame(current.current)
    void director.setPlan(renderPlan, current.current)
  }, [director, renderPlan, update])
  // Resizing the canvas clears it. Repaint before the next browser paint,
  // including when the playhead is on the last frame.
  const lastScale = useRef(previewScale)
  useLayoutEffect(() => {
    const resized = lastScale.current !== previewScale
    lastScale.current = previewScale
    if (director && !busy && (!director.playing || resized)) director.frame(frame)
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
          Math.min(count - 1, Math.floor((playback.current.currentTime * p.rate.num) / p.rate.den + 0.0001)),
        )
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [playing, p.rate, count, playback, update])
  function layersAt(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const hits =
      director?.hitTests(
        frame,
        (event.clientX - rect.left) / rect.width,
        (event.clientY - rect.top) / rect.height,
      ) ?? []
    return [
      ...new Set(
        hits.flatMap((id) => {
          const owner = p.clips.find((clip) => clip.id === id)?.sceneParent
          if (openComposition) return owner === openComposition ? [id] : []
          return owner ? [p.clips.find((clip) => clip.scene === owner)?.id ?? id] : [id]
        }),
      ),
    ]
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
    if (!clickId) return deselect()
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
    // Touch and pen events can arrive several times per display refresh.
    // Commit uses pointerup's exact position even if it beats the next paint.
    dragPaint.schedule(() => {
      if (pending.current !== drag || director.playing) return
      const { x, y, guideX, guideY } = dragPosition(event, drag)
      showSnapGuides({ x: guideX, y: guideY })
      previewPosition({ id: drag.clip.id, x, y })
      director.frame(frame, director.canvas, previewMove(p, drag.members, drag.clip, frame, x, y))
    })
    event.stopPropagation()
  }
  function finishMove(event: PointerEvent<HTMLDivElement>) {
    const drag = pending.current
    if (!drag || drag.pointer !== event.pointerId) return
    dragPaint.cancel()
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
    const outline = (event.target as Element).closest('[data-layer]')?.getAttribute('data-layer')
    const hit = hits.includes(selected ?? '') ? selected : (hits[0] ?? outline)
    if (!hit && !canPaste) return
    event.preventDefault()
    flushSync(openMenu)
    if (hit && hit !== selected) select?.(hit, false)
    setMenu({ selection: hit, x: event.clientX, y: event.clientY })
  }
  function openMore() {
    if (menu) return setMenu(undefined)
    flushSync(openMenu)
    showLayerPicker(false)
    setMenu({ selection: activeLayer?.id })
  }
  function closeMenu(restoreFocus = false) {
    setMenu(undefined)
    if (restoreFocus) requestAnimationFrame(() => more.current?.focus())
  }
  function previewMotion(point?: MotionPoint) {
    if (!point || !motionClip) {
      previewPosition(undefined)
      director?.frame(current.current)
      return
    }
    const atFrame = motionClip.start + point.at - motionClip.head
    const { scale, rotation } = layer(motionClip, atFrame)
    const { x, y } = point
    previewPosition({ id: motionClip.id, x, y })
    director?.frame(atFrame, director.canvas, { id: motionClip.id, x, y, scale, rotation })
  }
  function closeLayerPicker() {
    showLayerPicker(false)
    requestAnimationFrame(() => overlapButton.current?.focus())
  }
  return (
    <div className="ar-work">
      <div className="ar-monitor">
        <div
          className="monitor-actions"
          inert={
            !playing &&
            !busy &&
            ((layerPicker && overlapping.length > 1) ||
              (!!menu && (!menu.selection || menu.selection === selected)))
          }
          key={activeLayer?.kind ?? 'canvas'}
        >
          <div className="ar-monitorbar" hidden={!!activeLayer && !viewTools}>
            {!p.design && <h3>{p.motionGraphics ? 'Motion' : 'Player'}</h3>}
            {activeLayer ? (
              <button type="button" onClick={() => showViewTools(false)}>
                Back to layer
              </button>
            ) : (
              <button type="button" onClick={deselect} title="Select canvas background">
                Canvas
              </button>
            )}
            {!activeLayer && canPaste && <button onClick={() => action('paste')}>Paste</button>}
            <span className="monitor-dimensions">
              {director
                ? p.width + ' × ' + p.height + ' · ' + +(p.rate.num / p.rate.den).toFixed(2) + ' fps'
                : movie
                  ? movie.width + ' × ' + movie.height
                  : 'Offline render'}
            </span>
            <span className="ar-push" />
            {(!p.design || !activeLayer || viewTools) && (
              <label className="canvas-background" title="Canvas background color">
                <input
                  type="color"
                  aria-label="Canvas background color"
                  value={p.background}
                  onChange={(e) => setBackground(e.currentTarget.value)}
                />
                <span>Background</span>
              </label>
            )}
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
            {motionTools && (
              <button
                type="button"
                className="motion-path-toggle"
                aria-label="Motion paths"
                title="Show motion paths"
                aria-pressed={showMotionPaths}
                onClick={() => {
                  if (showMotionPaths) previewMotion()
                  setMotionPaths(!showMotionPaths)
                }}
              >
                <Route />
                <span>Motion paths</span>
              </button>
            )}
            <IconButton label="Safe areas" active={safeAreas} click={toggleSafeAreas}>
              <Scan />
            </IconButton>
            {director && !preferences.includes('Hide hints') && (
              <small className="canvas-tip">Click to select · Drag to move</small>
            )}
          </div>
          {director && activeLayer && !viewTools && !playing && !busy && (
            <CanvasToolbar
              view={() => showViewTools(true)}
              action={action}
              handleBar={setHandleBar}
              selectionTools={selectionTools}
              clip={(selectedIds?.length ?? 0) > 1 ? undefined : activeLayer}
              motionGraphics={p.motionGraphics && !p.design}
              openFonts={openFonts}
              locked={selectionLocked}
              overlaps={overlapping.length}
              overlapId={pickerId}
              overlapOpen={layerPicker}
              overlapButton={overlapButton}
              moreButton={more}
              menuOpen={!!menu}
              showOverlap={() => {
                flushSync(openMenu)
                setMenu(undefined)
                showLayerPicker(!layerPicker)
              }}
              showMore={openMore}
              editText={() => requestTextEdit((n) => n + 1)}
              update={updateLayer}
              openTool={(tool) => {
                closeMenu()
                openLayerTool(tool)
              }}
              replace={replaceLayer}
              replacing={replacingLayer}
            />
          )}
        </div>
        {!playing &&
          !busy &&
          ((layerPicker && overlapping.length > 1) ||
            (menu && (!menu.selection || menu.selection === selected))) && (
            <div
              className="action-backdrop"
              aria-hidden="true"
              onClick={() => {
                closeMenu()
                showLayerPicker(false)
              }}
            />
          )}
        {layerPicker && overlapping.length > 1 && !playing && !busy && (
          <div
            className="canvas-layer-picker"
            ref={picker}
            id={pickerId}
            role="group"
            aria-label="Overlapping layers"
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) showLayerPicker(false)
            }}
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
        {menu && !playing && !busy && (!menu.selection || menu.selection === selected) && (
          <CanvasActionMenu
            anchor={menu}
            selection={
              menu.selection
                ? { name: menu.selection, locked: selectionLocked, kind: activeLayer?.kind }
                : undefined
            }
            openTool={openLayerTool}
            canPaste={canPaste}
            action={action}
            close={closeMenu}
            overlap={overlapping.length > 1 ? () => showLayerPicker(true) : undefined}
          />
        )}
        <div
          className={'ar-screen' + (editMotion ? ' is-motion-editing' : '')}
          ref={area}
          onPointerDown={(event) => {
            if (event.target !== event.currentTarget) return
            setMenu(undefined)
            showLayerPicker(false)
            deselect()
          }}
        >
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
                width: 'calc(min(100cqw, ' + (100 * p.width) / p.height + 'cqh) * ' + zoom + ')',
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
              <Guides items={guides} width={p.width} height={p.height} />
              {director && snapGuides?.x !== undefined && (
                <i className="center-guide vertical" style={{ left: snapGuides.x * 100 + '%' }} />
              )}
              {director && snapGuides?.y !== undefined && (
                <i className="center-guide horizontal" style={{ top: snapGuides.y * 100 + '%' }} />
              )}
              {director &&
                handles.map((c) => (
                  <TitleMove
                    handleBar={handleBar}
                    openPosition={() => openLayerTool('position')}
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
              {editMotion && (motionClip || previewPaths.length > 0) && (
                <div className="motion-path-overlay">
                  {previewPaths.map((clip) => (
                    <MotionTrace key={clip.id} clip={clip} />
                  ))}
                  {motionClip && (
                    <MotionPath
                      key={motionClip.id}
                      clip={motionClip}
                      frame={frame}
                      seek={go}
                      commit={(keys) => updateMotionKeys(motionClip.id, keys)}
                      preview={previewMotion}
                      error={motionError}
                    />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="ar-empty">
              <Film size={32} />
              <p>{busy ? 'Preparing your preview…' : 'Build a preview to review playback.'}</p>
            </div>
          )}
        </div>
        {before && <strong className="compare-status">Original colours</strong>}
        {failure && <span role="alert">{failure}</span>}
        <div className="ar-transport">
          <div className="ar-code">
            {preferences.includes('Frame numbers') ? '#' + frame : clock(frame, p.rate)}{' '}
            <span>/ {clock(count, p.rate)}</span>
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
            {motionTools && showMotionPaths && (
              <button
                type="button"
                className="motion-add-point"
                aria-label="Add motion point at playhead"
                title={
                  hasMotionPoint
                    ? 'A motion point is already set here'
                    : motionClip?.locked
                      ? 'Unlock the layer to add a motion point'
                      : 'Add a motion point at the playhead'
                }
                disabled={!canAddMotion}
                onClick={addMotionPoint}
              >
                <Plus />
                <span>Add point</span>
              </button>
            )}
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
