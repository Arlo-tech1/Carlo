import { useFramePreview } from './useFramePreview.ts'
import { Lock, LockOpen, Group, Ungroup, SquareDashedMousePointer } from 'lucide-react'
import { moveClips, selectedSet } from './cut.ts'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { Clip, Plan, Cue, Key, Property } from '../src/plan.ts'
import { duration, clamp, parsePlan, seconds, channels, cueAt } from '../src/plan.ts'
import { clock } from '../src/subtitles.ts'
import {
  Film,
  Image,
  Type,
  Music2,
  Captions,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Magnet,
  ZoomIn,
  ZoomOut,
  BetweenHorizontalStart,
  Scissors,
  Trash2,
  Copy,
  SkipForward,
  SkipBack,
  Blend,
  Maximize2,
  AudioLines,
  DiamondPlus,
} from 'lucide-react'
import { IconButton } from './Controls.tsx'
import { Waveform } from './Waveform.tsx'
import {
  lanes,
  closeGap,
  adjust,
  adjustCue,
  splitCue,
  snapDelta,
  canAddKeyframe,
  keyframeProperties,
} from './timeline.ts'
import { keyframeLabels, TimelineKeyframes } from './TimelineKeyframes.tsx'
import './timeline-keyframes.css'
import type { Lane, Edge } from './timeline.ts'
import type { Previews } from './previews.ts'
import type { Operation } from '../src/edits.ts'
const icons = { Visual: Film, Overlay: Image, Text: Type, Audio: Music2, Captions }
type Props = {
  plan: Plan
  openComposition?: string
  keyProperty: Property
  setKeyProperty: (property: Property) => void
  frame: number
  go: (n: number, limit?: number) => void
  selected: string
  cueIndex?: number
  select: (id: string, add?: boolean) => void
  picked: Clip[]
  group: (op: 'group' | 'ungroup' | 'lock' | 'unlock') => void
  multiMode: boolean
  multiple: (v: boolean) => void
  edit: (patch: Partial<Plan>) => void
  error: (message: string) => void
  from: number
  to: number
  previews: Previews
  peaks?: number[]
  playing: boolean
  cue: (i: number, typing?: boolean) => void
  action: (op: Operation) => void
  extractAudio?: (clip: Clip) => Promise<void>
  extracting?: string
  insert: (c: Clip, n: number) => void
}
type Gesture = {
  members: Clip[]
  id: string
  x: number
  unit: number
  edge: Edge
  scroll: number
  targets: number[]
}
type Ghost = { moved?: Map<string, Clip>; clip?: Clip; cue?: Cue; index?: number; guide?: number }
const cueId = (i: number) => 'cue/' + i
function tickLabel(n: number, p: Plan, step: number) {
  const t = clock(n, p.rate)
  return t.slice(t.startsWith('00:') ? 3 : 0, step < 1 ? 11 : 8)
}
export function Tracks({
  plan: p,
  openComposition,
  keyProperty,
  setKeyProperty,
  frame,
  go,
  selected,
  select,
  picked,
  group,
  multiMode,
  multiple,
  edit,
  error,
  from,
  to,
  previews,
  peaks,
  playing,
  cue,
  cueIndex,
  action,
  extractAudio,
  extracting,
  insert,
}: Props) {
  const count = useMemo(() => duration(p), [p]),
    fps = p.rate.num / p.rate.den
  const layout = useMemo(() => {
    const clips = p.clips.filter((c) =>
      openComposition ? c.sceneParent === openComposition : !c.sceneParent,
    )
    return lanes({ ...p, clips, captions: openComposition ? [] : p.captions })
  }, [p, openComposition])
  const [zoom, scale] = useState(1),
    [snap, magnet] = useState(true)
  const [scroll, setScroll] = useState(0)
  const [ghost, setGhost] = useState<Ghost>()
  const scroller = useRef<HTMLDivElement>(null),
    ruler = useRef<HTMLDivElement>(null)
  const [viewport, measure] = useState(900)
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const locked = picked.some((c) => c.locked)
  const grouped = !!picked[0]?.group && picked.every((c) => c.group === picked[0].group)
  const drag = useRef<Gesture | null>(null)
  const activeCue = cueIndex === undefined ? undefined : p.captions[cueIndex]
  const selectedClip = activeCue ? undefined : p.clips.find((c) => c.id === selected)
  const keyClip = selectedClip?.id === 'Blank canvas' ? undefined : selectedClip
  const keyProperties = keyClip ? keyframeProperties(keyClip) : []
  const channel = keyProperties.includes(keyProperty) ? keyProperty : keyProperties[0]
  const localFrame = keyClip ? frame - keyClip.start + keyClip.head : 0
  const addKey = !!keyClip && canAddKeyframe(keyClip, channel, localFrame)
  const hasKey = keyClip?.keys.some((key) => key.property === channel && key.at === localFrame)
  function editKeys(clip: Clip, keys: Key[]) {
    edit({ clips: p.clips.map((item) => (item.id === clip.id ? { ...item, keys } : item)) })
  }
  function addTimelineKey() {
    if (!keyClip || !addKey) return
    editKeys(keyClip, [
      ...keyClip.keys,
      {
        at: localFrame,
        property: channel,
        value: channels(keyClip)(channel, localFrame),
        ease: 'linear',
      },
    ])
  }
  useEffect(() => {
    if (selectedClip?.kind !== 'audio') return
    const id = requestAnimationFrame(() => {
      const block = Array.from(scroller.current?.querySelectorAll<HTMLElement>('.edit-block') ?? []).find(
        (element) => element.dataset.clipId === selected,
      )
      block?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    return () => cancelAnimationFrame(id)
  }, [selected, selectedClip?.kind])
  const current = activeCue
    ? !!splitCue(activeCue, frame)
    : selectedClip && frame > selectedClip.start && frame < selectedClip.start + selectedClip.frames
  const [height, size] = useState(0)
  const startSize = useRef({ y: 0, h: 0 })
  const [drop, setDrop] = useState<number>()
  const [target, setTarget] = useState<number>()
  const maxZoom = Math.max(4, Math.min(512, Math.ceil((count * 22) / viewport)))
  const ratio = Math.min(zoom, maxZoom)
  const marks = useMemo(
    () =>
      [
        ...new Set([
          0,
          count - 1,
          ...p.clips.flatMap((c) => [c.start, c.start + c.frames]),
          ...p.captions.flatMap((c) => [c.start, c.end]),
          ...(p.beatMarkers ?? []),
        ]),
      ]
        .filter((n) => n < count)
        .sort((a, b) => a - b),
    [p, count],
  )
  const percent = (n: number) => (100 * n) / count + '%'
  const fraction = (x: number) => {
    const box = ruler.current!.getBoundingClientRect()
    return clamp((x - box.left) / box.width)
  }
  const seek = (x: number) => go(Math.floor(count * fraction(x)))
  const scrubPaint = useFramePreview()
  const scrub = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button === 0) {
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(e.clientX)
      }
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!pinch.current && e.currentTarget.hasPointerCapture(e.pointerId))
        scrubPaint.schedule(() => {
          if (!pinch.current) seek(e.clientX)
        })
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      scrubPaint.cancel()
      if (!pinch.current && e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX)
    },
    onPointerCancel: scrubPaint.cancel,
    onLostPointerCapture: scrubPaint.cancel,
  }
  const px = viewport * ratio
  const approx = ((count / fps) * 78) / px
  const step =
    [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600].find(
      (t) => t >= approx,
    ) ?? Math.ceil(approx)
  const spacing = step * fps
  const ticks = useMemo(() => {
    const start = Math.max(0, Math.floor(((scroll / px) * count) / spacing) - 1)
    const end = Math.min(
      Math.ceil(count / spacing),
      Math.ceil((((viewport + scroll) / px) * count) / spacing) + 1,
    )
    return Array.from({ length: Math.max(0, end - start) }, (_, i) => Math.round((start + i) * spacing))
  }, [scroll, px, viewport, spacing, count])
  useLayoutEffect(() => {
    const wrap = scroller.current!,
      r = ruler.current!
    const observer = new ResizeObserver(() => measure(Math.max(1, r.clientWidth / ratio)))
    observer.observe(wrap)
    observer.observe(r)
    return () => observer.disconnect()
  }, [ratio])
  useLayoutEffect(() => {
    if (target === undefined) return
    scroller.current!.scrollLeft = Math.max(0, (target / count) * px - viewport / 2)
    setTarget(undefined)
  }, [ratio, target, px, count, viewport])
  useEffect(() => {
    if (ratio === 1 || drag.current) return
    const el = scroller.current!,
      x = (frame / count) * px
    if (x > el.scrollLeft + viewport - 6 || x < el.scrollLeft)
      el.scrollLeft = Math.max(0, x - viewport * (playing ? 0.12 : 0.5))
  }, [playing, frame, ratio, px, viewport, count])
  function zoomTo(n: number) {
    scale(clamp(n, 1, maxZoom))
    setTarget(frame)
  }
  function begin(e: PointerEvent<HTMLDivElement>, id: string, start: number, end: number, index?: number) {
    if (e.button !== 0 || drag.current || pinch.current) return
    e.stopPropagation()
    const edge = ((e.target as HTMLElement).dataset.edge || '') as Edge
    const add = e.shiftKey || e.metaKey || e.ctrlKey || multiMode
    const preserve = picked.length > 1 && picked.some((c) => c.id === id) && !add
    const members =
      index !== undefined ? [] : preserve ? picked : selectedSet(p, id, add ? picked.map((c) => c.id) : [])
    drag.current = {
      members,
      id,
      x: e.clientX,
      unit: count / ruler.current!.clientWidth,
      edge,
      scroll: scroller.current!.scrollLeft,
      targets: [
        0,
        count,
        frame,
        ...p.clips.flatMap((c) => (members.includes(c) ? [] : [c.start, c.start + c.frames])),
        ...p.captions.flatMap((a, i) => (i === index ? [] : [a.start, a.end])),
        ...(p.beatMarkers ?? []),
      ],
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (index === undefined && !preserve) select(id, add)
    go(clamp(Math.floor(count * fraction(e.clientX)), start, end - 1))
  }
  function update(
    e: PointerEvent<HTMLDivElement>,
    c: Clip | undefined,
    index: number | undefined,
    commit = false,
  ) {
    const g = drag.current
    if (!g || g.id !== (c?.id ?? cueId(index!))) return
    if (g.members.some((m) => m.locked)) {
      if (commit) cancel()
      return
    }
    const wrap = scroller.current!
    if (!commit && ratio > 1 && Math.abs(e.clientX - g.x) > 3) {
      const box = wrap.getBoundingClientRect()
      const left = box.left + wrap.querySelector('.time-label')!.clientWidth
      if (e.clientX > box.right - 18) wrap.scrollLeft += 14
      if (e.clientX < left + 8) wrap.scrollLeft -= 14
    }
    const dx = e.clientX - g.x + wrap.scrollLeft - g.scroll
    if (Math.abs(dx) < 3) {
      setGhost(undefined)
      if (commit) {
        drag.current = null
        if (index !== undefined) cue(index)
      }
      return
    }
    const item = c ?? p.captions[index!],
      start = item.start,
      end = c ? start + c.frames : p.captions[index!].end
    const edges = g.edge === 'in' ? [start] : g.edge === 'out' ? [end] : [start, end]
    const delta = Math.round(dx * g.unit)
    const { offset, guide } = snapDelta(edges, g.targets, delta, snap && !e.altKey ? 7 * g.unit : -1)
    const next: Ghost = { guide }
    if (c && g.members.length > 1 && !g.edge) {
      const clips = moveClips(p, g.members, offset)
      next.moved = new Map(clips.map((v) => [v.id, v]))
      next.clip = next.moved.get(c.id)
    } else if (c) next.clip = adjust(c, g.edge, offset)
    else if (index !== undefined) {
      next.cue = adjustCue(p, index, g.edge, offset, count)
      next.index = index
    }
    const adjusted = next.clip ?? next.cue
    if (
      adjusted &&
      guide !== undefined &&
      adjusted.start !== guide &&
      ('frames' in adjusted ? adjusted.start + adjusted.frames : adjusted.end) !== guide
    )
      next.guide = undefined
    if (!commit) {
      setGhost(next)
      return
    }
    drag.current = null
    setGhost(undefined)
    try {
      if (next.clip && c) {
        if (next.clip.frames === c.frames && next.clip.start === c.start) return
        const clips = p.clips.map((v) => next.moved?.get(v.id) ?? (v.id === c.id ? next.clip! : v))
        const updated = parsePlan({ ...p, clips })
        edit({ clips })
        const now = next.clip
        go(g.edge === 'out' ? now.start + now.frames - 1 : now.start, duration(updated))
      } else if (next.cue && index !== undefined) {
        edit({ captions: p.captions.with(index, next.cue) })
        cue(index, false)
        go(g.edge === 'out' ? next.cue.end - 1 : next.cue.start)
      }
    } catch {
      error('This edit would leave captions outside the timeline. Shorten or move the last caption first.')
    }
  }
  function cancel() {
    drag.current = null
    setGhost(undefined)
  }
  function toggleRow(row: Lane) {
    if (row.type === 'Captions') {
      edit({ burn: !p.burn })
      return
    }
    const key = row.type === 'Audio' ? 'mute' : 'hidden'
    const off = !row.items.every((c) => c[key])
    edit({ clips: p.clips.map((c) => (row.items.includes(c) ? { ...c, [key]: off } : c)) })
  }
  function toggleClip(c: Clip) {
    edit({
      clips: p.clips.map((v) =>
        v === c ? (c.kind === 'audio' ? { ...c, mute: !c.mute } : { ...c, hidden: !c.hidden }) : v,
      ),
    })
  }
  const guide = drop ?? ghost?.guide
  function timeReadout(n: number) {
    return clock(n, p.rate).slice(count / fps >= 3600 ? 0 : 3, -1)
  }
  // The playhead moves on every frame. The lanes only need new markup when
  // their content or highlights change. Keep actions bound to the current
  // selection, snap targets and playhead, even when reusing the same markup.
  const actions = {
    begin,
    update,
    toggleClip,
    toggleRow,
    select,
    go,
    cue,
    insert,
    edit,
    editKeys,
    setKeyProperty,
    error,
    seek,
  }
  const events = useRef(actions)
  useLayoutEffect(() => {
    events.current = actions
  })
  const [media] = useState(() => window.matchMedia('(max-width: 760px), (pointer: coarse)'))
  const [compact, setCompact] = useState(media.matches)
  useEffect(() => {
    const resize = () => setCompact(media.matches)
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [media])
  const keyTimes = useMemo(() => {
    const times = new Set<number>()
    for (const row of layout)
      for (const clip of row.items) {
        if (compact && clip !== selectedClip) continue
        for (const key of clip.keys) times.add(clip.start + key.at - clip.head)
      }
    return times
  }, [layout, selectedClip, compact])
  const highlightedFrame = keyTimes.has(frame) ? frame : -1
  const liveCue = openComposition ? undefined : cueAt(p.captions, frame)
  const rulerLabels = useMemo(
    () => (
      <>
        {ticks
          .filter((t) => t === 0 || px * (1 - t / count) > 54)
          .map((t) => (
            <span key={t} style={{ left: percent(t) }}>
              {tickLabel(t, p, step)}
            </span>
          ))}
        {p.beatMarkers
          ?.filter((n) => n < count && (n / count) * px >= scroll && (n / count) * px <= scroll + viewport)
          .map((n) => (
            <i key={n} className="timeline-beat" style={{ left: percent(n) }} aria-hidden="true" />
          ))}
      </>
    ),
    [ticks, px, count, p, step, scroll, viewport],
  )
  const rows = useMemo(() => {
    const rowCounts = new Map<string, number>()
    const block = (c: Clip, row: Lane, i: number) => {
      const v = ghost?.moved?.get(c.id) ?? (ghost?.clip?.id === c.id ? ghost.clip : c)
      const data = previews.get(c.src ?? '')
      const { poster, strip } = data ?? {}
      const total = c.head + c.frames + c.tail
      const images = strip?.length ? strip : poster ? [poster] : []

      const wave = data?.peaks ?? (c.kind === 'audio' ? peaks : undefined)
      const muted = c.kind === 'audio' ? c.mute : c.hidden
      const lead = row.items[i + 1]
      const limit = lead && lead.start < c.start + c.frames ? lead.start - c.start : Infinity
      const short = limit < v.frames && ghost?.clip?.id !== c.id
      const visible = short ? limit : v.frames
      const length = Math.min(40, Math.max(1, Math.ceil(((visible / count) * px) / 82)))
      return (
        <Fragment key={c.id}>
          <div
            data-clip-id={c.id}
            tabIndex={0}
            role="button"
            aria-label={'Edit ' + c.id}
            aria-pressed={!activeCue && picked.includes(c)}
            className={[
              'edit-block',
              c.kind,
              c.kind === 'video' ? 'ar-shot' : '',
              c.locked ? 'locked' : '',
              c.group ? 'grouped' : '',
              muted ? 'dim' : '',
              !activeCue && picked.includes(c) ? 'selected' : '',
              v !== c ? 'moving' : '',
              short ? 'joined' : '',
            ].join(' ')}
            title={c.id + ' · ' + v.start + '–' + (v.start + v.frames) + ' fr'}
            style={{ left: percent(v.start), width: percent(visible) }}
            onPointerDown={(e) => events.current.begin(e, c.id, c.start, c.start + c.frames)}
            onPointerMove={(e) => events.current.update(e, c, undefined)}
            onPointerCancel={cancel}
            onPointerUp={(e) => events.current.update(e, c, undefined, true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                events.current.select(c.id)
                events.current.go(c.start)
              }
            }}
            onDoubleClick={() => {
              events.current.select(c.id)
              events.current.go(c.start)
            }}
          >
            {images.length > 0 && (
              <div className="strip">
                {Array.from({ length }, (_, i) => (
                  <img
                    draggable={false}
                    alt=""
                    key={i}
                    src={
                      images[
                        Math.min(
                          images.length - 1,
                          Math.floor(((v.head + (visible * i) / length) / total) * images.length),
                        )
                      ]
                    }
                  />
                ))}
              </div>
            )}
            {wave && <Waveform peaks={wave} begin={v.head / total} end={(v.frames + v.head) / total} />}
            <span className="clip-name">
              {c.locked ? <Lock /> : c.group ? <Group /> : null}
              {c.kind === 'text' ? <Type /> : c.kind === 'audio' ? <Music2 /> : c.scene ? <Group /> : null}
              {v !== c
                ? timeReadout(v.start) + ' · ' + seconds(v.frames, p.rate).toFixed(2) + 's'
                : c.kind === 'text'
                  ? c.text
                  : c.id}
            </span>
            {c.transition !== 'cut' && c.head < c.overlap && (
              <span className="transition-label" title={c.transition}>
                <Blend />
              </span>
            )}
            <i data-edge="in" title="Trim start" />
            <i data-edge="out" title={short ? 'Trim end including transition' : 'Trim end'} />
            <button
              tabIndex={-1}
              aria-label={(muted ? 'Enable ' : 'Disable ') + c.id}
              className="clip-toggle"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => events.current.toggleClip(c)}
            >
              {c.kind === 'audio' ? muted ? <VolumeX /> : <Volume2 /> : muted ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {!!c.keys.length && visible > 0 && (!compact || selectedClip === c) && (
            <TimelineKeyframes
              clip={c}
              view={v}
              visible={selectedClip?.id === c.id ? v.frames : visible}
              selected={selectedClip?.id === c.id}
              frame={highlightedFrame}
              frameWidth={px / count}
              beatTargets={snap ? p.beatMarkers : undefined}
              percent={percent}
              scroller={scroller}
              onSeek={(n, keys) => {
                if (selectedClip?.id !== c.id) events.current.select(c.id)
                if (!keys.some((key) => key.property === keyProperty))
                  events.current.setKeyProperty(keys[0].property)
                events.current.go(n)
              }}
              onEdit={(keys) => events.current.editKeys(c, keys)}
              error={(message) => events.current.error(message)}
            />
          )}
        </Fragment>
      )
    }
    return layout.map((row) => {
      const Icon = icons[row.type]
      const audio = row.type === 'Audio'
      const off = row.type === 'Captions' ? !p.burn : row.items.every((c) => (audio ? c.mute : c.hidden))
      const idx = (rowCounts.get(row.type) ?? 0) + 1
      rowCounts.set(row.type, idx)
      const label = row.type + (idx === 1 ? '' : ' ' + idx)
      return (
        <div key={row.type + idx} className={'time-row row-' + row.type}>
          <div className="time-label">
            <Icon />
            <span>{label}</span>
            <IconButton
              label={(off ? 'Enable ' : 'Disable ') + label + ' track'}
              active={off}
              click={() => events.current.toggleRow(row)}
            >
              {audio ? off ? <VolumeX /> : <Volume2 /> : off ? <EyeOff /> : <Eye />}
            </IconButton>
          </div>
          <div
            className="lane"
            onPointerDown={(e) => {
              if (e.button === 0 && e.target === e.currentTarget) events.current.seek(e.clientX)
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-arlo-clip')) {
                e.preventDefault()
                setDrop(Math.min(count - 1, Math.floor(count * fraction(e.clientX))))
              }
            }}
            onDragLeave={() => setDrop(undefined)}
            onDrop={(e) => {
              const item = p.clips.find((c) => c.id === e.dataTransfer.getData('application/x-arlo-clip'))
              setDrop(undefined)
              if (item) {
                e.preventDefault()
                events.current.insert(item, Math.min(count - 1, Math.floor(count * fraction(e.clientX))))
              }
            }}
          >
            {row.type === 'Visual' &&
              row.items.map((c, j) => {
                const prev = row.items[j - 1],
                  left = prev ? prev.start + prev.frames : 0
                if (((c.start - left) * px) / count < 28) return null
                return (
                  <button
                    className="close-gap"
                    key={'gap' + j}
                    aria-label={'Close gap before ' + c.id}
                    title={`Move ${row.items.length - j} visual clip(s) left by ${c.start - left} frames. Audio and captions stay in place.`}
                    style={{ left: percent((left + c.start) / 2) }}
                    onClick={() => {
                      try {
                        const result = parsePlan(closeGap(p, row, j))
                        events.current.edit({ clips: result.clips })
                        events.current.select(c.id)
                        events.current.go(left)
                      } catch {
                        events.current.error('This gap is needed to keep the final caption on the timeline.')
                      }
                    }}
                  >
                    <BetweenHorizontalStart />
                  </button>
                )
              })}
            {row.items.map((c, j) => block(c, row, j))}
            {row.type === 'Captions' &&
              p.captions.map((a, j) => {
                const v = ghost?.index === j ? ghost.cue! : a
                return (
                  <div
                    key={j}
                    role="button"
                    tabIndex={0}
                    aria-label={'Edit caption ' + (j + 1)}
                    aria-pressed={cueIndex === j}
                    className={'cue-block' + (off ? ' dim' : '') + (a === liveCue ? ' cue-live' : '')}
                    style={{ left: percent(v.start), width: percent(v.end - v.start) }}
                    onPointerDown={(e) => events.current.begin(e, cueId(j), a.start, a.end, j)}
                    onPointerMove={(e) => events.current.update(e, undefined, j)}
                    onPointerUp={(e) => events.current.update(e, undefined, j, true)}
                    onPointerCancel={cancel}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        events.current.go(a.start)
                        events.current.cue(j)
                      }
                    }}
                  >
                    <i data-edge="in" title="Caption start" />
                    <span>{a.text}</span>
                    <i data-edge="out" title="Caption end" />
                  </div>
                )
              })}
          </div>
        </div>
      )
    })
  }, [
    layout,
    p,
    px,
    count,
    picked,
    selectedClip,
    activeCue,
    cueIndex,
    liveCue,
    highlightedFrame,
    keyProperty,
    previews,
    peaks,
    ghost,
    snap,
    compact,
  ])
  return (
    <div className="ar-timeline" style={height ? { height } : undefined}>
      <div
        className="timeline-grip"
        role="separator"
        aria-label="Resize timeline"
        aria-orientation="horizontal"
        tabIndex={0}
        aria-valuemin={160}
        aria-valuemax={Math.max(224, window.innerHeight - 375)}
        aria-valuenow={height || 224}
        onKeyDown={(event) => {
          if (!['Home', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault()
          size(
            event.key === 'Home'
              ? 0
              : clamp(
                  event.currentTarget.parentElement!.clientHeight + (event.key === 'ArrowUp' ? 16 : -16),
                  160,
                  Math.max(224, window.innerHeight - 375),
                ),
          )
        }}
        title="Resize timeline · Double-click to reset"
        onDoubleClick={() => size(0)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          startSize.current = { y: e.clientY, h: e.currentTarget.parentElement!.clientHeight }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            size(
              clamp(
                startSize.current.h + startSize.current.y - e.clientY,
                160,
                Math.max(170, window.innerHeight - 375),
              ),
            )
        }}
      />
      <div className="timeline-tools">
        <button
          title="Split at playhead (S)"
          aria-label={activeCue ? 'Split selected caption' : 'Split clip'}
          disabled={!current || (!activeCue && locked)}
          onClick={() => action({ type: 'split', at: frame })}
        >
          <Scissors />
          <span>Split</span>
        </button>
        <IconButton
          label="Duplicate clip"
          disabled={!!activeCue || !selectedClip || locked}
          click={() => action({ type: 'duplicate' })}
        >
          <Copy />
        </IconButton>
        {extractAudio && selectedClip?.kind === 'video' && (
          <button
            aria-label="Extract audio from selected video"
            title="Separate the video's sound into an editable audio track"
            disabled={!!extracting || selectedClip.locked}
            onClick={() => void extractAudio(selectedClip)}
          >
            <AudioLines />
            <span>{extracting === selectedClip.id ? 'Extracting…' : 'Extract audio'}</span>
          </button>
        )}
        <IconButton
          label={activeCue ? 'Delete selected caption' : 'Delete clip'}
          disabled={!activeCue && (!selectedClip || locked || selectedClip.id === 'Blank canvas')}
          click={() => action({ type: 'delete' })}
        >
          <Trash2 />
        </IconButton>
        <div className="select-tools">
          <IconButton label="Select multiple" active={multiMode} click={() => multiple(!multiMode)}>
            <SquareDashedMousePointer />
          </IconButton>
          {picked.length > 1 && (
            <button
              disabled={locked}
              aria-label={grouped ? 'Ungroup clips' : 'Group clips'}
              onClick={() => group(grouped ? 'ungroup' : 'group')}
            >
              {grouped ? <Ungroup /> : <Group />}
              {picked.length}
            </button>
          )}
          <IconButton
            label={locked ? 'Unlock clips' : 'Lock clips'}
            disabled={!picked.length}
            active={locked}
            click={() => group(locked ? 'unlock' : 'lock')}
          >
            {locked ? <Lock /> : <LockOpen />}
          </IconButton>
        </div>
        <i className="wide-tools" />
        <div className="wide-tools">
          <IconButton
            label="Previous edit"
            disabled={!frame}
            click={() => go(marks.findLast((n) => n < frame) ?? 0)}
          >
            <SkipBack />
          </IconButton>
          <IconButton
            label="Next edit"
            disabled={frame >= count - 1}
            click={() => go(marks.find((n) => n > frame) ?? count - 1)}
          >
            <SkipForward />
          </IconButton>
        </div>
        <span className="ar-push" />
        <button
          aria-label="Snap to edges"
          aria-pressed={snap}
          title="Snap to edges and playhead · Hold Alt to bypass"
          onClick={() => magnet(!snap)}
        >
          <Magnet />
          <span>Snap</span>
        </button>
        <i />
        <IconButton label="Zoom out" disabled={ratio <= 1} click={() => zoomTo(ratio / 1.6)}>
          <ZoomOut />
        </IconButton>
        <input
          type="range"
          aria-label="Timeline zoom"
          min={0}
          max={Math.log2(maxZoom)}
          step=".02"
          style={{ '--pct': (Math.log2(ratio) / Math.log2(maxZoom)) * 100 + '%' } as React.CSSProperties}
          value={Math.log2(ratio)}
          onChange={(e) => zoomTo(2 ** Number(e.target.value))}
        />
        <IconButton label="Zoom in" disabled={ratio >= maxZoom} click={() => zoomTo(ratio * 1.6)}>
          <ZoomIn />
        </IconButton>
        <IconButton label="Fit timeline" click={() => zoomTo(1)}>
          <Maximize2 />
        </IconButton>
      </div>
      {keyClip && (
        <div className="timeline-key-tools" role="group" aria-label="Timeline keyframe tools">
          <select
            aria-label="Keyframe property"
            value={channel}
            onChange={(e) => setKeyProperty(e.currentTarget.value as Property)}
          >
            {keyProperties.map((property) => (
              <option key={property} value={property}>
                {keyframeLabels[property]}
              </option>
            ))}
          </select>
          <button
            type="button"
            title={
              keyClip.locked
                ? 'Unlock the layer to add a keyframe'
                : hasKey
                  ? 'A keyframe is already set here'
                  : 'Add a keyframe at the playhead'
            }
            disabled={!addKey}
            data-key-present={hasKey || undefined}
            onClick={addTimelineKey}
          >
            <DiamondPlus />
            {hasKey ? 'Keyframe set' : 'Add keyframe'}
          </button>
        </div>
      )}
      <div
        className="time-scroll"
        ref={scroller}
        onTouchStartCapture={(e) => {
          if (e.touches.length !== 2) return
          cancel()
          const [a, b] = Array.from(e.touches)
          pinch.current = {
            distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
            zoom: ratio,
          }
        }}
        onTouchMoveCapture={(e) => {
          const state = pinch.current
          if (!state || e.touches.length !== 2) return
          const [a, b] = Array.from(e.touches)
          zoomTo((state.zoom * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / state.distance)
        }}
        onTouchEndCapture={() => {
          pinch.current = null
        }}
        onTouchCancelCapture={() => {
          pinch.current = null
        }}
        onScroll={(e) => setScroll(e.currentTarget.scrollLeft)}
      >
        <div
          className="time-inner"
          style={{ width: 'calc(' + ratio * 100 + '% - ' + (ratio - 1) + ' * var(--label))' }}
        >
          <div className="time-row time-sticky">
            <div className="time-label">
              <BetweenHorizontalStart />
              {timeReadout(frame)}
            </div>
            <div
              ref={ruler}
              className="ruler"
              tabIndex={0}
              role="slider"
              aria-label="Playhead"
              aria-valuemin={0}
              aria-valuemax={count - 1}
              aria-valuenow={frame}
              aria-valuetext={clock(frame, p.rate)}
              {...scrub}
              style={{ backgroundSize: (px * spacing) / count / 5 + 'px 6px' }}
            >
              {rulerLabels}
              <div className="needle-head" style={{ left: percent(frame) }} />
            </div>
          </div>
          <div className="lane-stack">
            {rows}
            <div className="time-overlay">
              {from > 0 && <div className="range-shade" style={{ left: 0, width: percent(from) }} />}
              {to < count && <div className="range-shade" style={{ right: 0, width: percent(count - to) }} />}
              {guide !== undefined && <div className="snap-line" style={{ left: percent(guide) }} />}
              <div className="needle" style={{ left: percent(frame) }} />
            </div>
          </div>
        </div>
      </div>
      {ratio > 1 && (
        <input
          aria-label="Pan timeline"
          type="range"
          className="pan-timeline"
          min={0}
          max={Math.round(px - viewport)}
          value={scroll}
          onChange={(e) => {
            scroller.current!.scrollLeft = Number(e.target.value)
          }}
        />
      )}
    </div>
  )
}
