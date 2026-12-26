import { useEffect, useRef, useState } from 'react'
import { clamp, duration, parsePlan } from '../src/plan.ts'
import type { Clip, Plan } from '../src/plan.ts'
import { address, ingest } from './browserStorage.ts'
import {
  closeTrackingVideo,
  detectBeats,
  openTrackingVideo,
  readTrackingFrame,
  trackSubject,
} from './mediaAnalysis.ts'
import { unique } from './cut.ts'
import type { Inspector } from './Captions.tsx'
import './project-tools.css'

type Props = Inspector & { selected: string; select: (id: string) => void; only?: string }
const emptyBrand: NonNullable<Plan['brand']> = { colors: [], logos: [], fonts: [] }

export function ProjectTools(props: Props) {
  return (
    <div className="carlo-project-tools">
      {(!props.only || props.only === 'tracking') && <TrackingTools {...props} />}
      {(!props.only || props.only === 'beats') && <BeatTools {...props} />}
      {(!props.only || props.only === 'brand') && <BrandTools {...props} />}
    </div>
  )
}

function BeatTools({ plan, frame, edit, error }: Props) {
  const [source, choose] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const latest = useRef(plan)
  latest.current = plan
  const save = useRef(edit)
  save.current = edit
  const sounds = plan.clips.filter(
    (c) => c.src && !c.sceneParent && (c.kind === 'video' || c.kind === 'audio'),
  )
  const clip = sounds.find((item) => item.id === source) ?? sounds[0]
  const markers = plan.beatMarkers ?? []
  async function detect() {
    if (!clip || busy) return
    setBusy(true)
    setMessage('')
    try {
      const beats = await detectBeats(clip, plan.rate)
      if (!latest.current.clips.includes(clip))
        throw Error('The source clip changed. Run beat detection again.')
      if (!beats.length) {
        setMessage('No clear beats found in this clip.')
        return
      }
      const next = Array.from(new Set([...(latest.current.beatMarkers ?? []), ...beats])).sort(
        (a, b) => a - b,
      )
      save.current({ beatMarkers: next.slice(0, 10000) })
      setMessage(beats.length + ' beats detected')
    } catch (cause) {
      error(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="tool-options" open>
      <summary>Beat markers</summary>
      {!!sounds.length && (
        <div className="ar-row">
          <select
            aria-label="Beat source"
            value={clip?.id ?? ''}
            onChange={(e) => choose(e.target.value)}
          >
            {sounds.map((item) => (
              <option key={item.id}>{item.id}</option>
            ))}
          </select>
          <button disabled={busy} onClick={() => void detect()}>
            {busy ? 'Detecting…' : 'Detect beats'}
          </button>
        </div>
      )}
      <div className="ar-row">
        <button
          disabled={markers.length >= 10000 && !markers.includes(frame)}
          onClick={() =>
            edit({
              beatMarkers: markers.includes(frame)
                ? markers.filter((n) => n !== frame)
                : [...markers, frame].sort((a, b) => a - b),
            })
          }
        >
          {markers.includes(frame) ? 'Remove marker' : 'Add marker at playhead'}
        </button>
        <button disabled={!markers.length} onClick={() => edit({ beatMarkers: [] })}>
          Clear markers
        </button>
      </div>
      <small role="status">{message || markers.length + ' markers'}</small>
    </details>
  )
}

function TrackingTools({ plan, selected, frame, edit, seek, error }: Props) {
  const [source, choose] = useState('')
  const [snapshot, setSnapshot] = useState<{ at: number; url: string; source: Clip; target: Clip }>()
  const [anchor, setAnchor] = useState({ x: 0.5, y: 0.5 })
  const [progress, setProgress] = useState<number>()
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const cancel = useRef<AbortController | undefined>(undefined)
  const latest = useRef({ plan, edit })
  latest.current = { plan, edit }
  useEffect(() => () => cancel.current?.abort(), [])
  const target = plan.clips.find(
    (c) =>
      c.id === selected && !c.scene && !c.sceneParent && c.kind !== 'audio' && c.id !== 'Blank canvas',
  )
  const videos = plan.clips.filter((c) => c.kind === 'video' && c.src && c !== target && !c.sceneParent)
  const clip = videos.find((c) => c.id === source) ?? videos[0]
  const begin = clip && target ? Math.max(clip.start, target.start) : 0
  const end = clip && target ? Math.min(clip.start + clip.frames, target.start + target.frames) : 0
  const current =
    snapshot && snapshot.source === clip && snapshot.target === target ? snapshot : undefined
  async function capture() {
    if (!clip || !target || end - begin < 2 || loading) return
    const at = clamp(frame, begin, end - 2)
    const ctl = new AbortController()
    cancel.current = ctl
    setMessage('')
    setLoading(true)
    let video: HTMLVideoElement | undefined
    try {
      video = await openTrackingVideo(clip, ctl.signal)
      await readTrackingFrame(video, clip, at, plan.rate, ctl.signal)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight))
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
      setSnapshot({ at, url: canvas.toDataURL('image/webp', 0.82), source: clip, target })
      setAnchor({ x: 0.5, y: 0.5 })
    } catch (cause) {
      if (!ctl.signal.aborted) error(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (video) closeTrackingVideo(video)
      setLoading(false)
    }
  }
  async function track() {
    if (!current || !clip || !target || target.locked || progress !== undefined) return
    const ctl = new AbortController()
    cancel.current = ctl
    setProgress(0)
    try {
      const result = await trackSubject(plan, clip, target, current.at, anchor, ctl.signal, setProgress)
      ctl.signal.throwIfAborted()
      const latestPlan = latest.current.plan
      if (!latestPlan.clips.includes(clip) || !latestPlan.clips.includes(target))
        throw Error('A layer changed during tracking. Capture a new starting frame.')
      latest.current.edit({
        clips: latestPlan.clips.map((c) => (c === target ? { ...c, keys: result.keys } : c)),
      })
      seek(current.at)
      setMessage('Tracking saved through frame ' + result.through + '.')
      setSnapshot(undefined)
    } catch (cause) {
      if (!ctl.signal.aborted) error(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setProgress(undefined)
    }
  }
  return (
    <details className="tool-options" open>
      <summary>Object tracking</summary>
      {!target || !videos.length ? (
        <small>Select a graphic or text layer that overlaps an imported video.</small>
      ) : (
        <>
          <small>Attach {target.id} to a point in a video.</small>
          <div className="ar-row">
            <select
              aria-label="Tracking video"
              value={clip?.id ?? ''}
              disabled={loading || progress !== undefined}
              onChange={(e) => {
                choose(e.target.value)
                setSnapshot(undefined)
              }}
            >
              {videos.map((video) => (
                <option key={video.id}>{video.id}</option>
              ))}
            </select>
            <button
              disabled={target.locked || end - begin < 2 || loading || progress !== undefined}
              onClick={() => void capture()}
            >
              {loading ? 'Reading…' : 'Capture start frame'}
            </button>
          </div>
          {current && (
            <>
              <button
                type="button"
                className="carlo-track-image"
                aria-label="Mark tracking point"
                onPointerDown={(e) => {
                  const bounds = e.currentTarget.getBoundingClientRect()
                  setAnchor({
                    x: clamp((e.clientX - bounds.left) / bounds.width),
                    y: clamp((e.clientY - bounds.top) / bounds.height),
                  })
                }}
                onKeyDown={(e) => {
                  const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
                  const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
                  if (!dx && !dy) return
                  e.preventDefault()
                  e.stopPropagation()
                  setAnchor((a) => ({ x: clamp(a.x + dx * 0.02), y: clamp(a.y + dy * 0.02) }))
                }}
              >
                <img src={current.url} alt="" draggable={false} />
                <span style={{ left: anchor.x * 100 + '%', top: anchor.y * 100 + '%' }} />
              </button>
              <button disabled={target.locked || progress !== undefined} onClick={() => void track()}>
                Track and attach
              </button>
            </>
          )}
        </>
      )}
      {progress !== undefined && (
        <div className="ar-row">
          <progress aria-label="Tracking progress" max={1} value={progress} />
          <button onClick={() => cancel.current?.abort()}>Cancel tracking</button>
        </div>
      )}
      {!!message && <small role="status">{message}</small>}
    </details>
  )
}

function BrandLogo({ src, label }: { src: string; label: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let keep = true
    void address(src)
      .then((href) => {
        if (keep) setUrl(href)
      })
      .catch(() => {})
    return () => {
      keep = false
    }
  }, [src])
  return url ? <img className="brand-logo" src={url} alt="" /> : <small>{label}</small>
}

function BrandTools({ plan, frame, selected, select, edit, error }: Props) {
  const [query, search] = useState('')
  const matches = (value: string) => value.toLowerCase().includes(query.toLowerCase().trim())
  const brand = plan.brand ?? emptyBrand
  const [color, setColor] = useState(plan.background)
  const [importing, setImporting] = useState(false)
  const latest = useRef({ plan, edit })
  latest.current = { plan, edit }
  const clip = plan.clips.find((item) => item.id === selected)
  function apply(patch: Partial<Clip>) {
    if (clip && !clip.locked)
      edit({ clips: plan.clips.map((item) => (item === clip ? { ...clip, ...patch } : item)) })
  }
  async function importLogo(file: File) {
    if (importing || brand.logos.length >= 20) return
    setImporting(true)
    try {
      if (file.size > 25 * 1024 * 1024) throw Error('Use an image under 25 MB.')
      const asset = await ingest(file, (kind) => {
        if (kind !== 'image') throw Error('Choose an image for the brand logo.')
      })
      const current = latest.current.plan.brand ?? emptyBrand
      if (current.logos.length < 20)
        latest.current.edit({
          brand: {
            ...current,
            logos: [...current.logos, { src: asset.src, label: file.name.slice(0, 180) }],
          },
        })
    } catch (cause) {
      error(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setImporting(false)
    }
  }
  function useLogo(logo: (typeof brand.logos)[number]) {
    const id = unique(plan, logo.label.slice(0, 165))
    const start = plan.design ? 0 : frame
    const frames = Math.max(1, duration(plan) - start)
    const clips = plan.clips.length === 1 && plan.clips[0].id === 'Blank canvas' ? [] : plan.clips
    const next = parsePlan({
      ...plan,
      clips: [...clips, { id, kind: 'image', src: logo.src, start, frames, scale: 0.24 }],
    })
    edit({ clips: next.clips })
    select(id)
  }
  function saveFont() {
    if (clip?.kind !== 'text' || brand.fonts.length >= 20) return
    const font = clip.font ?? 'Inter'
    if (brand.fonts.some((face) => face.font === font && face.fontFile === clip.fontFile)) return
    edit({
      brand: {
        ...brand,
        fonts: [...brand.fonts, { font, fontFile: clip.fontFile, fontLabel: clip.fontLabel }],
      },
    })
  }
  return (
    <details className="tool-options" open>
      <summary>Brand kit</summary>
      <input
        type="search"
        aria-label="Search brand assets"
        placeholder="Find a color, logo or font"
        value={query}
        onChange={(event) => search(event.target.value)}
      />
      <div className="ar-row">
        <input
          type="color"
          aria-label="Brand color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
        <button
          disabled={brand.colors.includes(color) || brand.colors.length >= 32}
          onClick={() => edit({ brand: { ...brand, colors: [...brand.colors, color] } })}
        >
          Save color
        </button>
      </div>
      {brand.colors.filter(matches).map((value) => (
        <div className="ar-row" key={value}>
          <span className="brand-color" style={{ background: value }} aria-label={value} />
          <button onClick={() => edit({ background: value, transparent: false })}>Background</button>
          <button
            disabled={clip?.locked || (clip?.kind !== 'text' && clip?.kind !== 'shape')}
            onClick={() => apply({ color: value })}
          >
            Layer fill
          </button>
          <button
            aria-label={'Remove ' + value}
            onClick={() => edit({ brand: { ...brand, colors: brand.colors.filter((c) => c !== value) } })}
          >
            ×
          </button>
        </div>
      ))}
      <label className="ar-field">
        Add brand logo
        <input
          type="file"
          accept="image/*"
          disabled={importing || brand.logos.length >= 20}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void importLogo(file)
          }}
        />
      </label>
      {brand.logos
        .filter((logo) => matches(logo.label))
        .map((logo) => (
          <div className="ar-row" key={logo.src}>
            <BrandLogo {...logo} />
            <button aria-label={'Use ' + logo.label} onClick={() => useLogo(logo)}>
              {logo.label}
            </button>
            <button
              aria-label={'Remove ' + logo.label}
              onClick={() => edit({ brand: { ...brand, logos: brand.logos.filter((v) => v !== logo) } })}
            >
              ×
            </button>
          </div>
        ))}
      <button disabled={clip?.kind !== 'text' || brand.fonts.length >= 20} onClick={saveFont}>
        Save selected font
      </button>
      {brand.fonts
        .filter((font) => matches(font.fontLabel ?? font.font))
        .map((font) => (
          <div className="ar-row" key={font.font + (font.fontFile ?? '')}>
            <button disabled={clip?.locked || clip?.kind !== 'text'} onClick={() => apply(font)}>
              {font.fontLabel ?? font.font}
            </button>
            <button
              aria-label={'Remove ' + (font.fontLabel ?? font.font)}
              onClick={() => edit({ brand: { ...brand, fonts: brand.fonts.filter((v) => v !== font) } })}
            >
              ×
            </button>
          </div>
        ))}
    </details>
  )
}
