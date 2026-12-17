import { browserBuild, saveDraft } from './browserStorage.ts'
import { Director } from './director.ts'
import { FolderOpen } from 'lucide-react'
import { ImportMedia } from './ImportMedia.tsx'
import { changeLayer } from '../src/edits.ts'
import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Captions as CC,
  SlidersHorizontal,
  Layers as Stack,
  Undo2,
  Redo2,
  Save,
  ArrowUpFromLine,
  CheckCircle2,
  Download,
  X,
  ChevronRight,
  Film,
  Volume2,
  Scissors,
  Image,
} from 'lucide-react'
import { dimensions, duration, seconds, parsePlan, optionsSchema, clamp } from '../src/plan.ts'
import type { Settings, Plan } from '../src/plan.ts'
import type { Progress, render } from '../src/render.ts'
import { clock } from '../src/subtitles.ts'
import { Monitor } from './Monitor.tsx'
import type { Movie } from './Monitor.tsx'
import { Captions } from './Captions.tsx'
import { Layers } from './Layers.tsx'
import { download, Field, Select, Switch, IconButton } from './Controls.tsx'
type Job = {
  id: string
  status: string
  progress?: Progress
  result?: Awaited<ReturnType<typeof render>>
  error?: string
}
type Output = { href: string; file: string; summary: string; source: Plan }
const tabs = ['Output', 'Layers', 'Captions'] as const
const icons = [SlidersHorizontal, Stack, CC]
const clean = (s: string) => s.trim().replace(/[<>:"/\\|?*]/g, '-') || 'Composition'
export function Panel({
  initial,
  endpoint = './',
  projectId,
  manage,
}: {
  initial: Plan
  endpoint?: string
  projectId?: string
  manage?: (plan: Plan) => void
}) {
  const [director] = useState(() => (browserBuild ? new Director() : undefined))
  const cancel = useRef<AbortController | null>(null)
  const formats: Settings['format'][] = browserBuild
    ? (['mp4', 'webm', 'png'] as const).filter(
        (f) =>
          f === 'png' ||
          (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/' + f)),
      )
    : ['mp4', 'mov', 'webm', 'png']

  const [p, setPlan] = useState(initial)
  const [past, history] = useState<Plan[]>([]),
    [future, ahead] = useState<Plan[]>([])
  const [tab, choose] = useState<(typeof tabs)[number]>('Output')
  const [selected, select] = useState(p.clips[0].id)
  useEffect(() => {
    if (!p.clips.some((c) => c.id === selected)) select(p.clips[0].id)
  }, [selected, p])
  const count = duration(p)
  const [frame, update] = useState(Math.min(count - 1, Math.round(p.rate.num / p.rate.den)))
  const [settings, setSettings] = useState<Settings>(() =>
    optionsSchema.parse({ to: count, format: formats[0] }),
  )
  const [name, rename] = useState(clean(p.name)),
    [issue, error] = useState('')
  const [movie, setMovie] = useState<Movie>()
  const [output, result] = useState<Output>()
  const [active, working] = useState<'preview' | 'export' | null>(null)
  const [progress, show] = useState<Progress>()
  const [width, resize] = useState(() =>
    clamp(Number(localStorage.getItem('arlo-review-width')) || 354, 304, 500),
  )
  const current = useRef(''),
    player = useRef<HTMLVideoElement>(null),
    mounted = useRef(false)
  useEffect(() => {
    setSettings((s) => ({ ...s, from: 0, to: count }))
    update((n) => Math.min(n, count - 1))
  }, [count])
  const lastChange = useRef({ field: null as Element | null, time: 0 })
  const go = useCallback(
    (n: number) => {
      const v = player.current
      director?.pause()
      n = clamp(n, 0, count - 1)
      if (v) {
        v.pause()
        v.currentTime = seconds(n + 0.01, p.rate)
      }
      update(n)
    },
    [p.rate, count],
  )
  function edit(changes: Partial<Plan>) {
    player.current?.pause()
    director?.pause()
    const field = document.activeElement,
      now = performance.now()
    if (
      field !== lastChange.current.field ||
      now - lastChange.current.time > 600 ||
      field?.tagName !== 'TEXTAREA'
    )
      history((old) => [...old.slice(-79), p])
    lastChange.current = { time: now, field }
    ahead([])
    setPlan({ ...p, ...changes })
    error('')
  }
  function undo() {
    lastChange.current.field = null
    if (past.length) {
      ahead([p, ...future])
      setPlan(past.at(-1)!)
      history(past.slice(0, -1))
      error('')
    }
  }
  function redo() {
    lastChange.current.field = null
    if (future.length) {
      history([...past, p])
      setPlan(future[0])
      ahead(future.slice(1))
      error('')
    }
  }
  function setting(patch: Partial<Settings>) {
    setSettings({ ...settings, ...patch })
  }
  const { from, format, scale, audio } = settings,
    to = settings.to ?? count
  const size = dimensions(p, scale)
  const png = format === 'png'
  const [saved, saveStatus] = useState(browserBuild ? 'On this device' : 'Local project')
  const pending = useRef(Promise.resolve())
  const latest = useRef(p)
  latest.current = p
  function persist(plan: Plan, manual: boolean) {
    const valid = parsePlan(plan)
    pending.current = pending.current
      .then(async () => {
        if (director && projectId) {
          await saveDraft(projectId, valid)
          if (plan === latest.current) saveStatus(manual ? 'Plan downloaded' : 'Saved on device')
          return
        }
        const res = await fetch(endpoint + (manual ? 'save' : 'draft'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(valid),
        })
        const body = await res.json()
        if (!res.ok) throw Error(body.error)
        if (plan === latest.current) saveStatus(manual ? 'Version saved' : 'Autosaved')
      })
      .catch((e) => {
        saveStatus('Save failed')
        error(String(e))
      })
  }
  useEffect(() => {
    if (p === initial && !past.length && !future.length) return
    saveStatus('Saving…')
    const id = setTimeout(
      () => {
        try {
          persist(p, false)
        } catch {
          saveStatus('Invalid draft')
        }
      },
      director ? 80 : 480,
    )
    return () => clearTimeout(id)
  }, [p, initial, past.length, future.length])
  function copy() {
    try {
      const plan = parsePlan(p)
      persist(p, true)
      download(JSON.stringify(plan, null, 2), clean(name) + '.render.json')
    } catch {
      error('Fix empty titles or invalid cues before saving.')
    }
  }
  async function api(path: string, body?: unknown) {
    const response = await fetch(
      endpoint + path,
      body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {},
    )
    const data = await response.json()
    if (!response.ok) throw Error(data.error || 'Local render service unavailable')
    return data as Job
  }
  async function run(preview = false) {
    if (current.current) return
    current.current = 'pending'
    working(preview ? 'preview' : 'export')
    error('')
    show(undefined)
    player.current?.pause()
    director?.pause()
    if (!preview) result(undefined)
    try {
      if (director) {
        const ctl = (cancel.current = new AbortController())
        const plan = parsePlan(p)
        const started = performance.now()
        const blob = await director.export(
          plan,
          { ...settings, from: png ? frame : from },
          ctl.signal,
          (n) => {
            const frames = n - from + 1,
              total = to - from
            show({
              phase: 'rendering',
              frames,
              encoded: frames,
              total,
              fraction: frames / total,
              seconds: (performance.now() - started) / 1000,
            })
          },
        )
        result({
          href: URL.createObjectURL(blob),
          source: p,
          file: clean(name) + (png ? '-' + frame : '') + '.' + format,
          summary: size.width + ' × ' + size.height + ' · ' + (blob.size / 1e6).toFixed(2) + ' MB',
        })
        return
      }
      const previewFormat = document
        .createElement('video')
        .canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"')
        ? 'mp4'
        : 'webm'
      const options = preview
        ? {
            format: previewFormat,
            scale:
              Math.max(p.width, p.height) > 2200 ? 0.25 : Math.max(p.width, p.height) > 960 ? 0.5 : 1,
            quality: 'proof',
          }
        : { ...settings, from: png ? frame : from }
      const { id } = await api('render', { plan: p, settings: options })
      const cancelled = current.current === 'cancel'
      current.current = id
      if (cancelled || !mounted.current) await stop()
      while (mounted.current) {
        const job = await api('job/' + id)
        show(job.progress)
        if (job.status === 'cancelled') return
        if (job.status === 'failed') throw Error(job.error)
        if (job.status === 'done' && job.result) {
          const r = job.result,
            url = endpoint + 'media/' + id
          if (preview) setMovie({ url, source: p, width: r.width, height: r.height, peaks: r.peaks })
          else
            result({
              href: url,
              source: p,
              file: clean(name) + (png ? '-' + frame : '') + '.' + format,
              summary: `${r.frames} fr · ${r.width} × ${r.height} · ${(r.bytes / 1e6).toFixed(2)} MB`,
            })
          if (r.clipped) error(r.clipped + ' clipped audio samples. Lower the gain and render again.')
          return
        }
        await new Promise((ok) => setTimeout(ok, 250))
      }
    } catch (e) {
      if (!cancel.current?.signal.aborted) error(e instanceof Error ? e.message : String(e))
    } finally {
      cancel.current = null
      working(null)
      current.current = ''
    }
  }
  async function stop() {
    if (director) {
      cancel.current?.abort()
      return
    }
    if (current.current === 'pending') {
      current.current = 'cancel'
      return
    }
    try {
      if (current.current && current.current !== 'cancel') await api('stop/' + current.current, {})
    } catch (e) {
      error(String(e))
    }
  }
  // Retire superseded previews and dismissed downloads while keeping the current link usable.
  useEffect(
    () => () => {
      if (movie) void api('release/' + movie.url.split('/').at(-1), {}).catch(() => {})
    },
    [movie],
  )
  useEffect(
    () => () => {
      if (output && director) URL.revokeObjectURL(output.href)
      else if (output) void api('release/' + output.href.split('/').at(-1), {}).catch(() => {})
    },
    [output],
  )
  useEffect(() => {
    const hide = () => {
      if (document.hidden && director) {
        director.pause()
        if (cancel.current) {
          cancel.current.abort()
          error('Export stopped. Keep the browser tab visible.')
        }
      }
    }
    document.addEventListener('visibilitychange', hide)
    mounted.current = true
    if (!director && seconds(count, p.rate) <= 60) void run(true)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      director?.destroy()
      mounted.current = false
      void stop()
    }
  }, [])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (director && active) {
        if (e.key === 'Escape') void stop()
        return
      }
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName))
        return
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        if (!['s', 'z', 'y', 'e'].includes(k)) return
        e.preventDefault()
        if (k === 's') copy()
        else if (k === 'e') void run(false)
        else if (k === 'y' || e.shiftKey) redo()
        else undo()
      } else if (e.key.toLowerCase() === 's' || e.key === 'Delete') {
        e.preventDefault()
        try {
          const next = changeLayer(
            p,
            selected,
            e.key === 'Delete' ? { type: 'delete' } : { type: 'split', at: frame },
          )
          edit({ clips: next.plan.clips })
          select(next.selected)
        } catch {
          error('Select a valid clip and check the playhead and caption range.')
        }
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        go(frame + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1))
      } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        const v = player.current
        if (director) {
          if (director.playing) director.pause()
          else void director.play(frame === count - 1 ? 0 : frame, count).catch((e) => error(String(e)))
        }
        if (v) {
          if (v.paused) void v.play()
          else v.pause()
        }
      } else if (e.key === 'Escape') void stop()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  const props = { plan: p, edit, frame, seek: go, error }
  const fps = +(p.rate.num / p.rate.den).toFixed(3)
  function setWidth(w: number) {
    const n = clamp(w, 304, 500)
    resize(n)
    localStorage.setItem('arlo-review-width', String(n))
  }
  return (
    <div className="arlo" style={{ '--sidebar': width + 'px' } as React.CSSProperties}>
      <header inert={!!director && !!active}>
        <svg viewBox="0 0 36 32" width="31" height="29" aria-hidden="true">
          <path d="M1 30 16 2h7L9 30Z" fill="#baaaff" />
          <path d="m18 12 5-10 13 28h-9Z" fill="#8b7cf6" />
          <path d="m14 30 5-10 5 10Z" fill="#e3deff" />
        </svg>
        <strong>Arlo Studio</strong>
        {manage && (
          <button
            disabled={!!active || saved === 'Saving…'}
            className="project-chooser"
            onClick={() => {
              director?.pause()
              manage(p)
            }}
          >
            <FolderOpen />
            Projects
          </button>
        )}
        <i />
        <span className="ar-crumb">{director ? 'Web preview' : 'Studio'}</span>
        <ChevronRight size={14} />
        <b>{p.name}</b>
        <small className="draft-status">{saved}</small>
        <ImportMedia
          plan={p}
          frame={frame}
          endpoint={endpoint}
          fail={error}
          commit={(next, id) => {
            player.current?.pause()
            director?.pause()
            edit(next)
            select(id)
            choose('Layers')
            update(next.clips.find((c) => c.id === id)!.start)
          }}
        />
        <span className="ar-push" />
        <IconButton label="Undo" disabled={!past.length} click={undo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo" disabled={!future.length} click={redo}>
          <Redo2 />
        </IconButton>
        <i />
        <button onClick={copy}>
          <Save />
          Save plan
        </button>
        <button className="ar-primary" disabled={!!active} onClick={() => void run()}>
          <ArrowUpFromLine />
          {png ? 'Export frame' : 'Export'}
        </button>
      </header>
      <main inert={!!director && !!active}>
        <Monitor
          director={director}
          movie={movie}
          selected={selected}
          edit={edit}
          error={error}
          plan={p}
          frame={frame}
          update={update}
          go={go}
          playback={player}
          busy={!!active}
          run={() => void run(true)}
          from={png ? frame : from}
          to={png ? frame + 1 : to}
          select={(s) => {
            select(s)
            choose('Layers')
          }}
        />
        <div
          className="ar-grip"
          title="Drag to resize · Double-click to reset"
          onDoubleClick={() => setWidth(354)}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              setWidth(e.currentTarget.parentElement!.getBoundingClientRect().right - e.clientX)
          }}
        />
        <aside>
          <nav>
            {tabs.map((t, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => {
                    if (
                      t === 'Layers' &&
                      tab !== 'Layers' &&
                      !p.clips.some(
                        (c) => c.id === selected && c.start <= frame && c.start + c.frames > frame,
                      )
                    ) {
                      const shot = p.clips.findLast(
                        (c) =>
                          !c.hidden &&
                          c.kind === 'video' &&
                          c.start <= frame &&
                          c.start + c.frames > frame,
                      )
                      if (shot) select(shot.id)
                    }
                    choose(t)
                  }}
                >
                  <Icon />
                  {t}
                </button>
              )
            })}
          </nav>
          <div className="ar-scroll" key={tab}>
            {tab === 'Output' ? (
              <>
                <section>
                  <h3>Export settings</h3>
                  {director && (
                    <small>
                      {png
                        ? 'Save the current frame on this device.'
                        : 'Export runs in real time. Keep this tab visible until the download is ready.'}
                    </small>
                  )}
                  <label className="ar-field">
                    File name
                    <span className="ar-file">
                      <input value={name} onChange={(e) => rename(e.target.value)} />
                      <span>.{format}</span>
                    </span>
                  </label>
                  <div className="ar-row">
                    <Select
                      label="Format"
                      value={format}
                      choices={formats}
                      names={formats.map((f) => (f === 'png' ? 'PNG still' : f.toUpperCase()))}
                      set={(format) => setting({ format })}
                    />
                    <Select
                      label="Resolution"
                      choices={director ? ['0.25', '0.5', '1'] : ['0.25', '0.5', '1', '2']}
                      names={['25%', '50%', 'Original', '200%']}
                      value={String(scale)}
                      set={(s) => setting({ scale: Number(s) as Settings['scale'] })}
                    />
                  </div>
                  <div className="ar-info">
                    <Film />
                    {size.width} × {size.height} ·{' '}
                    {png
                      ? 'Lossless'
                      : (director ? format.toUpperCase() : format === 'webm' ? 'VP9' : 'H.264') +
                        ' · ' +
                        fps +
                        ' fps'}
                  </div>
                  {scale > 1 && (
                    <small className="ar-warn">Upscaling cannot recover missing detail.</small>
                  )}
                  {!png && (
                    <Select
                      label="Quality"
                      value={settings.quality}
                      choices={['proof', 'balanced', 'master']}
                      names={['Draft · fast', 'Balanced · recommended', 'Master · high quality']}
                      set={(quality) => setting({ quality })}
                    />
                  )}
                </section>
                {!png && (
                  <section>
                    <div className="ar-row">
                      <h3>
                        <Scissors />
                        Export range
                      </h3>
                      <span className="ar-push" />
                      <button
                        className="ar-link"
                        disabled={!from && to === count}
                        onClick={() => setting({ from: 0, to: count })}
                      >
                        Reset
                      </button>
                    </div>
                    <div className="ar-row">
                      <Field
                        label="In · frame"
                        value={from}
                        max={to - 1}
                        set={(from) => setting({ from })}
                      />
                      <Field
                        label="Out · excl."
                        min={from + 1}
                        max={count}
                        value={to}
                        set={(to) => setting({ to })}
                      />
                    </div>
                    <div className="ar-row">
                      <button disabled={frame >= to} onClick={() => setting({ from: frame })}>
                        Set in
                      </button>
                      <button disabled={frame < from} onClick={() => setting({ to: frame + 1 })}>
                        Set out
                      </button>
                    </div>
                  </section>
                )}
                <section>
                  {!png && (
                    <>
                      <h3>
                        <Volume2 />
                        Audio
                      </h3>
                      <Switch
                        label="Include source audio"
                        on={audio}
                        set={(audio) => setting({ audio })}
                      />
                      {audio && (
                        <>
                          <label className="ar-slider">
                            Master gain
                            <input
                              type="range"
                              min="0"
                              max="2"
                              step=".01"
                              value={p.master}
                              onChange={(e) => edit({ master: Number(e.target.value) })}
                            />
                            <span>{Math.round(p.master * 100)}%</span>
                          </label>
                          <small>
                            {director
                              ? 'Audio is mixed in this browser.'
                              : (format === 'webm' ? 'Opus' : 'AAC') +
                                ' · Stereo · 48 kHz when audio is present'}
                          </small>
                        </>
                      )}
                    </>
                  )}
                  <Switch label="Burn in captions" on={p.burn} set={(burn) => edit({ burn })} />
                </section>
              </>
            ) : tab === 'Layers' ? (
              <Layers {...props} selected={selected} select={select} />
            ) : (
              <Captions {...props} name={clean(name)} from={from} to={to} />
            )}
          </div>
          {issue && (
            <div className="ar-notice" role="alert">
              <span>{issue}</span>
              <IconButton label="Dismiss" click={() => error('')}>
                <X />
              </IconButton>
            </div>
          )}
          {active ? (
            <div className="ar-status" aria-live="polite">
              <div className="ar-row">
                <strong>
                  {active === 'preview' ? 'Preview' : 'Export'} · {progress?.phase ?? 'starting'}
                </strong>
                <span className="ar-push" />
                <button onClick={() => void stop()}>Cancel</button>
              </div>
              <progress
                max={1}
                value={
                  progress && ['rendering', 'mixing'].includes(progress.phase)
                    ? progress.fraction
                    : undefined
                }
              />
              {progress && (
                <small>
                  {progress.frames} / {progress.total} painted · {progress.encoded} encoded ·{' '}
                  {progress.seconds.toFixed(1)} s
                </small>
              )}
            </div>
          ) : output ? (
            <div className="ar-status">
              <div className="ar-row">
                <CheckCircle2 color="#49c68d" />
                <strong>{director ? 'Export ready' : 'Export verified'}</strong>
                <span className="ar-push" />
                <IconButton label="Dismiss export" click={() => result(undefined)}>
                  <X />
                </IconButton>
              </div>
              <small>
                {output.summary}
                {output.source !== p ? ' · Earlier edit' : ''}
              </small>
              <a className="ar-primary" href={output.href} download={output.file}>
                <Download />
                Download {output.file}
              </a>
            </div>
          ) : (
            <div className="ar-summary">
              {png ? <Image /> : <Film />}
              <strong>{png ? 'Frame ' + frame : clock(to - from, p.rate)}</strong>
              <span className="ar-push" />
              <span>{png ? 'PNG' : to - from + ' frames · ' + format.toUpperCase()}</span>
            </div>
          )}
        </aside>
      </main>
      {director && active && (
        <div className="recording">
          <div className="ar-row">
            Exporting · {Math.round((progress?.fraction || 0) * 100)}%{' '}
            <button onClick={() => void stop()}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}
