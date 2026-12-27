import { Toolbox, sectionsFor } from './Toolbox.tsx'
import { usePreference } from './preferences.ts'
import { distinct } from './editTools.ts'
import { resizedCopy } from './variants.ts'
import { Pages } from './Pages.tsx'
import { syncPages, pageList } from './pages.ts'
import { shareProject } from './browserStorage.ts'
import { designPlan } from './design.ts'
import { WorkspaceRail, FeatureSearch, TaskHeading, taskNames } from './Workspace.tsx'
import type { AddTool, EditTask } from './Workspace.tsx'
import mark from './carlo.svg'
import {
  Undo2,
  Redo2,
  Search,
  Share2,
  Ellipsis,
  ChevronDown,
  PanelBottomClose,
  PanelBottomOpen,
  Diamond,
  AudioLines,
  Palette,
  Blend,
  CloudCheck,
  CloudOff,
} from 'lucide-react'
import { ProjectTools } from './ProjectTools.tsx'
import { makeComposition, copyComposition, updateCompositions } from './compositions.ts'
import { Assistant } from './Assistant.tsx'
import { Sparkles } from 'lucide-react'
import { DesignRail } from './Design.tsx'
import { shapeClip } from './design.ts'
import { checkLocks, selectedSet, unique, uniqueLayerName } from './cut.ts'
import { Library } from './Library.tsx'
import { Tracks } from './Tracks.tsx'
import { usePreviews } from './previews.ts'
import type { Operation } from '../src/edits.ts'
import { splitCue } from './timeline.ts'
import { backup, browserBuild, ingest, saveDraft } from './browserStorage.ts'
import { preflight } from './preflight.ts'
import { BackupNotice } from './BackupNotice.tsx'
import { FontLibrary } from './FontLibrary.tsx'
import type { Typeface } from './FontName.tsx'
import { Director } from './director.ts'
import { ImportMedia } from './ImportMedia.tsx'
import { extract } from './audioTools.ts'
import { changeLayer, blankCanvas } from '../src/edits.ts'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  House,
  Keyboard,
  LogOut,
  FolderCheck,
  PanelLeft,
  Pencil,
  Plus,
  FolderOpen,
  Captions as CC,
  SlidersHorizontal,
  Layers as Stack,
  Save,
  ArrowUpFromLine,
  CheckCircle2,
  Download,
  X,
  Film,
  Volume2,
  Scissors,
  Image,
} from 'lucide-react'
import { dimensions, duration, range, seconds, parsePlan, optionsSchema, clamp, layer } from '../src/plan.ts'
import { positionClip } from './timeline.ts'
import type { Settings, Plan, Clip, Property } from '../src/plan.ts'
import type { Progress, render } from '../src/render.ts'
import { clock } from '../src/subtitles.ts'
import { Monitor } from './Monitor.tsx'
import type { CanvasAction } from './CanvasActionMenu.tsx'
import type { LayerTool } from './CanvasToolbar.tsx'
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
const batchSizes = [
  { id: 'Landscape', width: 1920, height: 1080 },
  { id: 'Portrait', width: 1080, height: 1920 },
  { id: 'Square', width: 1080, height: 1080 },
] as const
type BatchSize = (typeof batchSizes)[number]['id']
type BatchResult = { id: string; href?: string; name?: string; message: string }
const tabs = ['Layers', 'Captions', 'Output'] as const
const icons = [Stack, CC, SlidersHorizontal]
const clean = (s: string) => s.trim().replace(/[<>:"/\\|?*]/g, '-') || 'Composition'
function projectThumbnail(canvas: HTMLCanvasElement | null) {
  if (!canvas?.width || !canvas.height) return
  const thumbnail = document.createElement('canvas')
  const scale = Math.min(1, 320 / Math.max(canvas.width, canvas.height))
  thumbnail.width = Math.max(1, Math.round(canvas.width * scale))
  thumbnail.height = Math.max(1, Math.round(canvas.height * scale))
  try {
    const ctx = thumbnail.getContext('2d')
    if (!ctx) return
    ctx.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height)
    return thumbnail.toDataURL('image/webp', 0.8)
  } catch {
    return
  }
}
export function Panel({
  initial,
  synced,
  endpoint = './',
  projectId,
  manage,
  home,
  account,
  create,
}: {
  create?: (plan: Plan) => void
  initial: Plan
  synced?: boolean
  endpoint?: string
  projectId?: string
  manage?: (plan: Plan) => void
  home?: (thumbnail?: string) => void
  account?: { email: string; signOut: () => void }
}) {
  const [director] = useState(() => (browserBuild ? new Director() : undefined))
  const cancel = useRef<AbortController | null>(null)
  const formats = useMemo<Settings['format'][]>(
    () =>
      browserBuild
        ? (['mp4', 'webm', 'png'] as const).filter(
            (f) =>
              f === 'png' ||
              (typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
                typeof MediaRecorder !== 'undefined' &&
                MediaRecorder.isTypeSupported('video/' + f)),
          )
        : ['mp4', 'mov', 'webm', 'png'],
    [],
  )

  const [p, setPlan] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [assistant, ask] = useState(false)
  const [mediaVisible, showMedia] = useState(
    () => !!director && initial.clips.every((c) => c.id === 'Blank canvas') && !initial.motionGraphics,
  )
  const [inspectorVisible, showInspector] = useState(false)
  const [addTool, setAddTool] = useState<AddTool>(initial.design ? 'Elements' : 'Media')
  const [editTask, setEditTask] = useState<EditTask>('all')
  const [searchOpen, setSearchOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const [tools, toolsOpen] = useState('')
  const [guides, setGuides] = usePreference<string[]>('canvas-guides', [])
  const [preferences, setPreferences] = usePreference<string[]>('editor', [])
  const toggleGuides = () =>
    setGuides((values) =>
      !values.some((v) => !v.includes('=') && v !== 'Dark lines' && v !== 'Hide guides')
        ? [...values.filter((v) => v !== 'Hide guides'), 'Rule of thirds']
        : values.includes('Hide guides')
          ? values.filter((v) => v !== 'Hide guides')
          : [...values, 'Hide guides'],
    )
  function showTools(section: string) {
    if (active) return
    director?.pause()
    player.current?.pause()
    closeTasks()
    toolsOpen(section)
  }
  const [zoom, setZoom] = useState(1)
  const [layersOpen, setLayersOpen] = useState(false)
  const [collapsed, collapse] = useState(() => window.innerHeight < 500)
  useEffect(() => {
    const landscape = window.matchMedia('(max-height:499px) and (orientation:landscape)')
    const orient = () => collapse(landscape.matches)
    landscape.addEventListener('change', orient)
    return () => landscape.removeEventListener('change', orient)
  }, [])
  function openSearch() {
    if (!moreOpen) toolbarTrigger.current = document.activeElement as HTMLElement
    closeTasks()
    setSearchOpen(true)
  }
  const toolbarTrigger = useRef<HTMLElement | null>(null)
  function closeTasks() {
    setMoreOpen(false)
    setLayersOpen(false)
    showMedia(false)
    showInspector(false)
    showFonts(false)
    setSearchOpen(false)
    ask(false)
    showHelp(false)
    toolbarTrigger.current?.focus({ preventScroll: true })
  }
  function openTask(task: EditTask | 'Captions' | 'Output') {
    ask(false)
    setLayersOpen(false)
    showHelp(false)
    if (!searchOpen && !moreOpen)
      toolbarTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    showMedia(false)
    showFonts(false)
    setSearchOpen(false)
    setMoreOpen(false)
    if (task === 'Captions' || task === 'Output') choose(task)
    else {
      choose('Layers')
      setEditTask(task)
    }
    showInspector(true)
    requestAnimationFrame(() => inspectorScroll.current?.scrollTo(0, 0))
  }
  function openAdd(tool: AddTool) {
    ask(false)
    setLayersOpen(false)
    showHelp(false)
    if (!searchOpen && !moreOpen)
      toolbarTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setAddTool(tool)
    showInspector(false)
    showFonts(false)
    setSearchOpen(false)
    setMoreOpen(false)
    showMedia(!(mediaVisible && addTool === tool))
  }
  const [naming, nameMode] = useState(false)
  const [focusCue, focus] = useState<{ index: number; typing: boolean }>()
  const [helpOpen, showHelp] = useState(false)
  const inspector = useRef<HTMLElement>(null)
  const inspectorScroll = useRef<HTMLDivElement>(null)
  const [past, history] = useState<Plan[]>([]),
    [future, ahead] = useState<Plan[]>([])
  const [tab, choose] = useState<(typeof tabs)[number]>('Layers')
  const [selected, select] = useState(() =>
    initial.motionGraphics || (initial.clips.length === 1 && !!initial.clips[0].src)
      ? (initial.clips.find((c) => !c.hidden && c.start === 0 && c.kind !== 'audio')?.id ?? '')
      : '',
  )
  const [openComposition, setOpenComposition] = useState<string>()
  const selectedScene = p.clips.find((clip) => clip.id === selected && clip.scene)
  const editingScene = p.clips.find((clip) => clip.scene && clip.scene === openComposition)
  function viewComposition(clip?: Clip) {
    if (clip?.scene) {
      const member = p.clips.find((c) => c.sceneParent === clip.scene)
      if (!member) return
      setOpenComposition(clip.scene)
      select(member.id)
      go(Math.max(clip.start, member.start))
    } else {
      setOpenComposition(undefined)
      if (editingScene) select(editingScene.id)
    }
    multi([])
  }
  function compose() {
    try {
      const { id, clips } = makeComposition(p, picked)
      edit({ clips })
      pick(id)
    } catch (cause) {
      error(cause instanceof Error ? cause.message : String(cause))
    }
  }
  function duplicateComposition(clip: Clip) {
    try {
      const { id, clips } = copyComposition(p, clip)
      edit({ clips })
      pick(id)
    } catch (cause) {
      error(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const [keyProperty, setKeyProperty] = useState<Property>('x')
  const [canvasClipboard, copyLayers] = useState<Clip[]>([])
  const [fontsOpen, showFonts] = useState(false)
  const fontTrigger = useRef<HTMLElement>(null)
  const textLayer = p.clips.find((clip) => clip.id === selected && clip.kind === 'text')
  function openFontPanel() {
    ask(false)
    showHelp(false)
    if (fontsOpen) return
    setLayersOpen(false)
    fontTrigger.current = searchOpen
      ? toolbarTrigger.current
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    showMedia(false)
    showInspector(false)
    setSearchOpen(false)
    setMoreOpen(false)
    showFonts(true)
  }
  function closeFontPanel() {
    showFonts(false)
    fontTrigger.current?.focus({ preventScroll: true })
  }
  function openMediaPanel() {
    openAdd('Media')
  }
  const [extra, multi] = useState<string[]>([])
  const [multiMode, multiple] = useState(false)
  const picked = useMemo(() => selectedSet(p, selected, extra), [p, selected, extra])
  function changeGroup(op: 'group' | 'ungroup' | 'lock' | 'unlock') {
    const group = crypto.randomUUID()
    const clips = p.clips.map((c) =>
      !picked.includes(c)
        ? c
        : op === 'group' || op === 'ungroup'
          ? { ...c, group: op === 'group' ? group : undefined }
          : { ...c, locked: op === 'lock' },
    )
    edit({ clips }, op === 'unlock')
    if (op === 'ungroup' || op === 'group') {
      multi([])
      multiple(false)
    }
  }

  useEffect(() => {
    if (selected && !p.clips.some((c) => c.id === selected)) select('')
    if (openComposition && !p.clips.some((c) => c.scene === openComposition)) setOpenComposition(undefined)
  }, [selected, p, openComposition])
  const count = useMemo(() => duration(p), [p])
  const [frame, update] = useState(
    p.design || p.motionGraphics || preferences.includes('Start at zero')
      ? 0
      : Math.min(count - 1, Math.round(p.rate.num / p.rate.den)),
  )
  const [settings, setSettings] = useState<Settings>(() =>
    optionsSchema.parse({ to: count, format: p.design ? 'png' : formats[0] }),
  )
  const [name, rename] = useState(clean(p.name)),
    [issue, error] = useState('')
  const [movie, setMovie] = useState<Movie>()
  const [output, result] = useState<Output>()
  const [batchSizesSelected, selectBatchSizes] = useState<BatchSize[]>(batchSizes.map((size) => size.id))
  const [batchResults, showBatchResults] = useState<BatchResult[]>([])
  const batchUrls = useRef<string[]>([])
  useEffect(() => () => batchUrls.current.forEach((url) => URL.revokeObjectURL(url)), [])
  function clearBatch() {
    batchUrls.current.forEach((url) => URL.revokeObjectURL(url))
    batchUrls.current = []
    showBatchResults([])
  }
  const [active, working] = useState<'preview' | 'export' | null>(null)
  const previews = usePreviews(p, playing || !!active)
  const [extracting, setExtracting] = useState('')
  const [replacing, setReplacing] = useState(false)
  const replacement = useRef(false)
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
    (n: number, limit = count) => {
      const v = player.current
      director?.pause()
      n = clamp(n, 0, limit - 1)
      if (v) {
        v.pause()
        v.currentTime = seconds(n + 0.01, p.rate)
      }
      update(n)
    },
    [p.rate, count],
  )
  function edit(changes: Partial<Plan>, unlock = false) {
    if (changes.clips && !unlock)
      try {
        checkLocks(p, changes.clips)
        const clips = updateCompositions(p, changes.clips, editingScene?.scene)
        checkLocks(p, clips)
        if (clips !== changes.clips) parsePlan({ ...p, ...changes, clips })
        changes = { ...changes, clips }
      } catch (e) {
        error((e as Error).message)
        return false
      }
    commitPlan({ ...p, ...changes })
    return true
  }
  function commitPlan(next: Plan) {
    if (next.captions.length !== p.captions.length) focus(undefined)
    player.current?.pause()
    director?.pause()
    const field = document.activeElement,
      now = performance.now()
    if (
      field !== lastChange.current.field ||
      now - lastChange.current.time > 600 ||
      (field?.tagName !== 'TEXTAREA' && !(field instanceof HTMLInputElement && field.type === 'range'))
    )
      history((old) => [...old.slice(-79), p])
    lastChange.current = { time: now, field }
    ahead([])
    setPlan(syncPages(next))
    error('')
  }
  function restorePlan(next: Plan) {
    if (!!next.design !== !!p.design) setting({ format: next.design ? 'png' : formats[0] })
    setPlan(next)
  }
  function undo() {
    focus(undefined)
    lastChange.current.field = null
    if (past.length) {
      ahead([p, ...future])
      restorePlan(past.at(-1)!)
      history(past.slice(0, -1))
      error('')
    }
  }
  function redo() {
    focus(undefined)
    lastChange.current.field = null
    if (future.length) {
      history([...past, p])
      restorePlan(future[0])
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
  const [saveMessage, saveStatus] = useState(
    synced ? 'Synced' : browserBuild ? 'On this device' : 'Local project',
  )
  const [cloudSaved, setCloudSaved] = useState(!!synced)
  const [upload, showUpload] = useState('')
  const [persistedPlan, markPersisted] = useState(initial)
  const saved =
    p !== persistedPlan && !['Invalid draft', 'Save failed'].includes(saveMessage) ? 'Saving…' : saveMessage
  const [lastSaved, setLastSaved] = useState<Date>()
  const [backingUp, setBackingUp] = useState(false)
  const [exact, setExact] = useState(false)
  const [checks, setChecks] = useState<{ errors: string[]; warnings: string[] }>()
  const [checking, setChecking] = useState(false)
  useEffect(() => setChecks(undefined), [p, settings])
  async function checkExport() {
    setChecking(true)
    try {
      const result = await preflight(parsePlan(p), range(p, { ...settings, from: png ? frame : from }))
      setChecks(result)
    } catch (e) {
      setChecks({ errors: [e instanceof Error ? e.message : String(e)], warnings: [] })
    } finally {
      setChecking(false)
    }
  }
  useEffect(() => {
    if (!['Saving…', 'Invalid draft', 'Save failed'].includes(saved)) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])
  const pending = useRef(Promise.resolve())
  const saveVersion = useRef(0)
  const latest = useRef(p)
  latest.current = p
  function persist(plan: Plan, manual: boolean) {
    const valid = parsePlan(plan)
    const version = ++saveVersion.current
    pending.current = pending.current
      .then(async () => {
        if (director && projectId) {
          // During a slow upload a slider or text edit can enqueue many
          // drafts. Keep manual saves and the latest validated autosave.
          if (!manual && version !== saveVersion.current) return
          const uploaded = await saveDraft(projectId, valid, {
            progress: (file, total) =>
              showUpload('Uploading file ' + file + ' of ' + total + ' · Keep Carlo open'),
          }).finally(() => showUpload(''))
          setCloudSaved(uploaded)
          markPersisted(plan)
          setLastSaved(new Date())
          if (plan === latest.current) {
            const failed = account && projectId !== 'sample' && !uploaded
            saveStatus(
              failed ? 'Sync failed' : manual ? 'Plan downloaded' : uploaded ? 'Synced' : 'Saved on device',
            )
            if (failed)
              error('Saved on this device. Cloud sync failed. Go Home and refresh projects to retry.')
          }
          return
        }
        const res = await fetch(endpoint + (manual ? 'save' : 'draft'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(valid),
        })
        const body = await res.json()
        if (!res.ok) throw Error(body.error)
        markPersisted(plan)
        if (plan === latest.current) saveStatus(manual ? 'Version saved' : 'Autosaved')
      })
      .catch((e) => {
        setCloudSaved(false)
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
    if (!preview) {
      openTask('Output')
    }
    try {
      if (director) {
        const ctl = (cancel.current = new AbortController())
        const plan = parsePlan(p)
        const review = await preflight(plan, range(plan, { ...settings, from: png ? frame : from }))
        setChecks(review)
        ctl.signal.throwIfAborted()
        if (review.errors.length) throw Error(review.errors.join('\n'))
        const started = performance.now()
        const runner = editingScene ? new Director() : director
        let blob: Blob
        try {
          if (editingScene) await runner.setPlan(plan, frame)
          blob = await runner.export(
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
            exact,
          )
        } finally {
          if (editingScene) runner.destroy()
        }
        const details = png
          ? ''
          : await (await import('./encode.ts')).inspectVideo(blob, plan, range(plan, settings), exact)
        ctl.signal.throwIfAborted()
        result({
          href: URL.createObjectURL(blob),
          source: p,
          file: clean(name) + (png ? '-' + frame : '') + '.' + format,
          summary:
            size.width +
            ' × ' +
            size.height +
            ' · ' +
            (blob.size / 1e6).toFixed(2) +
            ' MB' +
            (details ? ' · ' + details : ''),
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
            scale: Math.max(p.width, p.height) > 2200 ? 0.25 : Math.max(p.width, p.height) > 960 ? 0.5 : 1,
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
  async function runBatch(allPages = false) {
    if (!director || current.current || (!allPages && !batchSizesSelected.length)) return
    const variants: { id: string; width: number; height: number; canvas?: Plan }[] = allPages
      ? pageList(p).map((page, index) => ({
          id: 'Page ' + (index + 1),
          width: page.canvas.width,
          height: page.canvas.height,
          canvas: page.canvas,
        }))
      : batchSizes.filter((size) => batchSizesSelected.includes(size.id))
    const ctl = (cancel.current = new AbortController())
    current.current = 'batch'
    working('export')
    director.pause()
    clearBatch()
    error('')
    show(undefined)
    const started = performance.now()
    const options = allPages
      ? { ...settings, format: 'png' as const, scale: 1 as const, from: 0, to: 1 }
      : { ...settings, from: png ? frame : from, to: png ? frame + 1 : to }
    function save(item: BatchResult) {
      showBatchResults((results) => [...results.filter((result) => result.id !== item.id), item])
    }
    try {
      showBatchResults(variants.map((size) => ({ id: size.id, message: 'Queued' })))
      let finished = 0
      for (const size of variants) {
        if (ctl.signal.aborted) break
        save({ id: size.id, message: 'Rendering' })
        const runner = new Director()
        try {
          const variant = size.canvas ?? resizedCopy(p, size.width, size.height)
          const review = await preflight(variant, range(variant, options))
          ctl.signal.throwIfAborted()
          if (review.errors.length) throw Error(review.errors.join('\n'))
          await runner.setPlan(variant, options.from)
          ctl.signal.throwIfAborted()
          const blob = await runner.export(
            variant,
            options,
            ctl.signal,
            (n) => {
              const perOutput = options.to - options.from
              const total = perOutput * variants.length
              const frames = perOutput * finished + n - options.from + 1
              show({
                phase: 'rendering',
                total,
                frames,
                encoded: frames,
                fraction: frames / total,
                seconds: (performance.now() - started) / 1000,
              })
            },
            exact,
          )
          ctl.signal.throwIfAborted()
          if (!png && !allPages)
            await (await import('./encode.ts')).inspectVideo(blob, variant, range(variant, options), exact)
          ctl.signal.throwIfAborted()
          const href = URL.createObjectURL(blob)
          batchUrls.current.push(href)
          save({
            id: size.id,
            href,
            name:
              clean(name) +
              '-' +
              size.id.toLowerCase().replaceAll(' ', '-') +
              '.' +
              (allPages ? 'png' : format),
            message: 'Ready',
          })
        } catch (cause) {
          save({
            id: size.id,
            message: ctl.signal.aborted
              ? 'Cancelled'
              : cause instanceof Error
                ? cause.message
                : String(cause),
          })
        } finally {
          runner.destroy()
          finished++
        }
      }
      if (ctl.signal.aborted)
        showBatchResults((items) =>
          items.map((item) => (item.message === 'Queued' ? { ...item, message: 'Cancelled' } : item)),
        )
    } finally {
      cancel.current = null
      current.current = ''
      working(null)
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
  const cueIndex = tab === 'Captions' && focusCue && p.captions[focusCue.index] ? focusCue.index : undefined
  function timelineAction(op: Operation, fromCanvas = false) {
    if (cueIndex === undefined || fromCanvas) {
      if (picked.some((c) => c.locked)) {
        error('Unlock the selected clips first.')
        return
      }
      if (op.type === 'delete' && picked.length > 1) {
        try {
          const kept = p.clips.filter((c) => !picked.includes(c))
          const next = parsePlan({ ...p, clips: kept.length ? kept : [blankCanvas(p)] })
          edit({ clips: next.clips })
          pick(next.clips[0].id)
        } catch {
          error('The remaining timeline is shorter than the captions.')
        }
        return
      }
      perform(op)
      return
    }
    if (op.type === 'delete') edit({ captions: p.captions.toSpliced(cueIndex, 1) })
    if (op.type === 'split') {
      const pair = splitCue(p.captions[cueIndex], frame)
      if (pair) edit({ captions: p.captions.toSpliced(cueIndex, 1, ...pair) })
    }
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('dialog[open],.project-screen')) return
      if (e.key === 'Escape' && fontsOpen) {
        closeFontPanel()
        return
      }
      if (e.key === 'Escape') {
        setMoreOpen(false)
        if (moreOpen || searchOpen || helpOpen || assistant || mediaVisible || inspectorVisible || layersOpen)
          closeTasks()
        multiple(false)
        multi([])
      }
      if (director && active) {
        if (e.key === 'Escape') void stop()
        return
      }
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input, textarea, select, [contenteditable="true"]')
      )
        return
      if (e.isComposing || e.altKey) return
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        showTools('Overview')
        return
      }
      if (!e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase()
        if (key === '?') {
          e.preventDefault()
          closeTasks()
          showHelp(true)
          return
        }
        if (key === 'g') {
          e.preventDefault()
          toggleGuides()
          return
        }
        if (key === '0') {
          e.preventDefault()
          setZoom(1)
          return
        }
        if (key === '-' || key === '=' || key === '+') {
          e.preventDefault()
          setZoom(clamp(zoom + (key === '-' ? -0.25 : 0.25), 0.25, 2))
          return
        }
        if (!p.design) {
          if (key === 'home' || key === 'end') {
            e.preventDefault()
            go(key === 'home' ? 0 : count - 1)
            return
          }
          if (key === 'i' || key === 'o') {
            e.preventDefault()
            setting(
              key === 'i'
                ? { from: frame, to: Math.max(frame + 1, to) }
                : { from: Math.min(frame, from), to: frame + 1 },
            )
            return
          }
          if (key === 'm') {
            e.preventDefault()
            if (e.repeat) return
            const list = p.beatMarkers ?? []
            if (!list.includes(frame) && list.length >= 10000) return error('Marker limit reached.')
            edit({
              beatMarkers: list.includes(frame)
                ? list.filter((at) => at !== frame)
                : distinct([...list, frame]),
            })
            return
          }
          if (['[', ']'].includes(key)) {
            e.preventDefault()
            const list = distinct(p.beatMarkers ?? [])
            go(
              key === '['
                ? (list.findLast((n) => n < frame) ?? 0)
                : (list.find((n) => n > frame) ?? count - 1),
            )
            return
          }
          if (key === 'j' || key === 'l') {
            e.preventDefault()
            go(frame + (key === 'j' ? -1 : 1) * Math.round(p.rate.num / p.rate.den) * (e.shiftKey ? 5 : 1))
            return
          }
          if (key === 'k') {
            e.preventDefault()
            director?.pause()
            player.current?.pause()
            return
          }
        }
      }
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'k') {
          e.preventDefault()
          openSearch()
          return
        }
        if (director && !e.shiftKey && ['c', 'v', 'd'].includes(k)) {
          if (
            k === 'c' &&
            (window.getSelection()?.toString() || !picked.some((c) => c.id !== 'Blank canvas'))
          )
            return
          if (k === 'v' && !canvasClipboard.length) return
          if (k === 'd' && !picked.some((c) => c.id !== 'Blank canvas')) return
          e.preventDefault()
          canvasAction(k === 'c' ? 'copy' : k === 'v' ? 'paste' : 'duplicate')
          return
        }
        if (!['s', 'z', 'y', 'e', ...(p.design ? ['g', 'd', 'a'] : [])].includes(k)) return
        e.preventDefault()
        if (k === 'g') {
          if (picked.length > 1 && !picked.some((c) => c.locked))
            changeGroup(e.shiftKey ? 'ungroup' : 'group')
        } else if (k === 'a') {
          const ids = p.clips
            .filter((c) => c.kind !== 'audio' && !c.hidden && c.id !== 'Blank canvas')
            .map((c) => c.id)
          if (ids.length) {
            select(ids[0])
            multi(ids.slice(1))
            multiple(true)
          }
        } else if (k === 'd') {
          if (picked.length === 1 && !picked[0].locked) perform({ type: 'duplicate' })
        } else if (k === 's') copy()
        else if (k === 'e') void run(false)
        else if (k === 'y' || e.shiftKey) redo()
        else undo()
      } else if (e.key.toLowerCase() === 's' || e.key === 'Delete') {
        e.preventDefault()
        timelineAction(e.key === 'Delete' ? { type: 'delete' } : { type: 'split', at: frame })
      } else if (p.design && ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault()
        if (!picked.length || picked.some((c) => c.locked)) return
        const delta =
          (e.shiftKey ? 10 : 1) / (e.key === 'ArrowRight' || e.key === 'ArrowLeft' ? p.width : p.height)
        const horizontal = e.key === 'ArrowRight' || e.key === 'ArrowLeft'
        const sign = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
        edit({
          clips: p.clips.map((c) =>
            picked.includes(c)
              ? positionClip(
                  c,
                  frame,
                  clamp(layer(c, frame).x + (horizontal ? sign * delta : 0), 0, 1),
                  clamp(layer(c, frame).y + (horizontal ? 0 : sign * delta), 0, 1),
                )
              : c,
          ),
        })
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
  function pick(id: string, add = false) {
    const child = p.clips.find((clip) => clip.id === id)
    if (child?.sceneParent && child.sceneParent !== editingScene?.scene)
      id = p.clips.find((c) => c.scene === child.sceneParent)?.id ?? id
    if (add && id !== selected) {
      const current = picked.map((c) => c.id)
      if (current.includes(id)) {
        multi(extra.filter((v) => v !== id))
        return
      }
      multi(current)
    } else if (!add) multi([])
    select(id)
    focus(undefined)
    choose('Layers')
    if (inspectorVisible) setEditTask('all')
  }
  function addCanvasCopies(layers: Clip[], start: number) {
    if (!layers.length) return
    const first = Math.min(...layers.map((c) => c.start))
    const clips =
      p.clips.length === 1 && p.clips[0].id === 'Blank canvas' && !p.captions.length ? [] : [...p.clips]
    const groups = new Map<string, string>()
    const ids: string[] = []
    const names = new Set(clips.map((c) => c.id))
    const scenes = new Map(
      layers.flatMap((clip) => (clip.scene ? [[clip.scene, crypto.randomUUID()] as const] : [])),
    )
    const sources = new Map(layers.map((clip) => [clip.id, clip]))
    for (const clip of p.clips) {
      if (clip.sceneParent && scenes.has(clip.sceneParent) && !sources.has(clip.id))
        sources.set(clip.id, clip)
    }
    for (const c of sources.values()) {
      if (c.group && !groups.has(c.group)) groups.set(c.group, crypto.randomUUID())
      const id = uniqueLayerName(names, c.id + ' copy')
      names.add(id)
      const sceneParent = c.sceneParent ? scenes.get(c.sceneParent) : undefined
      if (!sceneParent) ids.push(id)
      const offset = c.kind === 'audio' || sceneParent ? 0 : 0.025
      clips.push({
        ...c,
        id,
        start: start + c.start - first,
        scene: c.scene ? scenes.get(c.scene) : undefined,
        sceneParent,
        group: c.group ? groups.get(c.group) : undefined,
        locked: false,
        x: clamp(c.x + offset, -4, 5),
        y: clamp(c.y + offset, -4, 5),
        keys: c.keys.map((key) =>
          key.property === 'x' || key.property === 'y'
            ? { ...key, value: clamp(key.value + offset, -4, 5) }
            : key,
        ),
      })
    }
    try {
      const next = parsePlan({ ...p, clips })
      edit({ clips: next.clips })
      const copy = next.clips.find((c) => c.id === ids.at(-1))!
      pick(copy.id)
      multi(ids.slice(0, -1))
      go(clamp(frame, copy.start, copy.start + copy.frames - 1), duration(next))
    } catch (e) {
      error(e instanceof Error ? e.message : 'Could not add the copied layers.')
    }
  }
  function canvasAction(command: CanvasAction) {
    const layers = picked.filter((c) => c.id !== 'Blank canvas')
    if (command === 'paste') return addCanvasCopies(canvasClipboard, p.design ? 0 : frame)
    if (!layers.length) return
    if (command === 'copy') {
      const scenes = new Set(layers.flatMap((clip) => (clip.scene ? [clip.scene] : [])))
      copyLayers([...layers, ...p.clips.filter((clip) => clip.sceneParent && scenes.has(clip.sceneParent))])
      return
    }
    if (command === 'lock' || command === 'unlock') return changeGroup(command)
    if (layers.some((c) => c.locked)) return
    if (command === 'duplicate') return addCanvasCopies(layers, Math.min(...layers.map((c) => c.start)))
    if (command === 'delete') return timelineAction({ type: 'delete' }, true)

    if (command === 'center-x' || command === 'center-y') {
      const axis = command === 'center-x' ? 'x' : 'y'
      const visual = layers.filter((c) => c.kind !== 'audio')
      if (!visual.length) return
      const poses = visual.map((c) => {
        const at = clamp(frame, c.start, c.start + c.frames - 1)
        return { c, at, pose: layer(c, at) }
      })
      const anchors = poses.map(({ pose }) => pose[axis])
      const delta = 0.5 - (Math.min(...anchors) + Math.max(...anchors)) / 2
      const aligned = new Map(
        poses.map(({ c, at, pose }) => [
          c.id,
          positionClip(
            c,
            at,
            axis === 'x' ? clamp(pose.x + delta) : pose.x,
            axis === 'y' ? clamp(pose.y + delta) : pose.y,
          ),
        ]),
      )
      edit({ clips: p.clips.map((c) => aligned.get(c.id) ?? c) })
      return
    }

    const chosen = new Set(layers)
    const rest = p.clips.filter((c) => !chosen.has(c))
    const clips = [...p.clips]
    switch (command) {
      case 'front':
        return edit({ clips: [...rest, ...layers] })
      case 'back':
        return edit({ clips: [...layers, ...rest] })
      case 'forward':
        for (let i = clips.length - 2; i >= 0; i--) {
          if (chosen.has(clips[i]) && !chosen.has(clips[i + 1]))
            [clips[i], clips[i + 1]] = [clips[i + 1], clips[i]]
        }
        break
      case 'backward':
        for (let i = 1; i < clips.length; i++) {
          if (chosen.has(clips[i]) && !chosen.has(clips[i - 1]))
            [clips[i], clips[i - 1]] = [clips[i - 1], clips[i]]
        }
        break
    }
    if (clips.some((c, i) => c !== p.clips[i])) edit({ clips })
  }
  function updateCanvasLayer(patch: Partial<Clip>) {
    const c = p.clips.find((item) => item.id === selected)
    if (!c || picked.some((item) => item.locked)) return
    edit({ clips: p.clips.map((item) => (item === c ? { ...c, ...patch } : item)) })
  }
  async function replaceCanvasMedia(file: File) {
    const c = p.clips.find((item) => item.id === selected)
    if (
      !c ||
      (c.kind !== 'video' && c.kind !== 'image') ||
      picked.some((item) => item.locked) ||
      replacement.current
    )
      return
    replacement.current = true
    setReplacing(true)
    const source = p
    try {
      const asset = await ingest(file, (kind, length) => {
        if (kind !== c.kind)
          throw Error(c.kind === 'image' ? 'Choose a replacement image.' : 'Choose a replacement video.')
        const needed = c.trim + seconds(c.head + c.frames + c.tail, p.rate) * c.speed
        if (c.kind === 'video' && length + 0.001 < needed)
          throw Error('Use a video long enough to cover the existing trim and duration.')
        if (latest.current !== source) throw Error('The project changed. Select the layer and retry.')
      })
      if (latest.current !== source) throw Error('The project changed. Select the layer and retry.')
      updateCanvasLayer({ src: asset.src })
    } catch (e) {
      error(e instanceof Error ? e.message : 'Could not replace the media.')
    } finally {
      replacement.current = false
      setReplacing(false)
    }
  }
  function openCanvasTool(tool: LayerTool) {
    openTask(tool)
    focus(undefined)
    requestAnimationFrame(() => {
      const controls = inspector.current?.querySelector<HTMLElement>('[data-layer-tool="' + tool + '"]')
      if (controls instanceof HTMLDetailsElement) controls.open = true
      controls?.scrollIntoView({ block: 'nearest' })
    })
  }
  async function extractSelectedAudio(c: Clip) {
    if (extracting || c.kind !== 'video' || c.locked) return
    setExtracting(c.id)
    try {
      const source = p
      const { copy } = await extract(source, c)
      if (latest.current !== source) throw Error('The project changed. Select the video and retry.')
      edit({ clips: [...source.clips.map((v) => (v.id === c.id ? { ...v, mute: true } : v)), copy] })
      pick(copy.id)
    } catch (e) {
      error((e as Error).message)
    } finally {
      setExtracting('')
    }
  }
  function perform(op: Operation, style?: Clip['animation']) {
    if (!selected && op.type !== 'title') return
    if (selectedScene && op.type === 'duplicate') return duplicateComposition(selectedScene)
    if (selectedScene && op.type === 'split') return error('Open the composition to split its layers.')
    try {
      const next = changeLayer(p, selected || p.clips[0].id, op)
      if (p.design && op.type === 'duplicate') {
        const copy = next.plan.clips.find((c) => c.id === next.selected)!,
          original = p.clips.find((c) => c.id === selected)!
        copy.start = original.start
        copy.x = clamp(copy.x + 0.03)
        copy.y = clamp(copy.y + 0.03)
        copy.group = undefined
      }
      if (p.design && op.type === 'title') {
        const title = next.plan.clips.find((c) => c.id === next.selected)!
        title.start = 0
        title.frames = duration(p)
        title.animation = 'none'
        title.intro = 0
      }
      if (style) {
        const added = next.plan.clips.find((c) => c.id === next.selected)!
        added.animation = style
        if (style === 'none') added.intro = 0
        else if (!added.intro) added.intro = Math.min(added.frames, 14)
        if (style === 'tracking') added.tracking = 6
      }
      edit({ clips: next.plan.clips })
      pick(next.selected)
      if (op.type === 'duplicate')
        go(next.plan.clips.find((c) => c.id === next.selected)!.start, duration(next.plan))
      if (op.type === 'title') {
        const title = next.plan.clips.find((c) => c.id === next.selected)!
        go(title.start + Math.min(title.frames - 1, title.intro))
      }
      if (op.type === 'title')
        requestAnimationFrame(() => {
          const el = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Title text"]')
          el?.focus()
          el?.select()
        })
    } catch {
      error(
        op.type === 'split'
          ? 'Place the playhead inside the selected clip.'
          : 'Keep at least one layer and check that the captions fit the new duration.',
      )
    }
  }
  function insert(c: Clip, n: number) {
    try {
      const next = changeLayer(p, c.id, { type: 'duplicate' })
      const layers = next.plan.clips
      const copy = layers.splice(
        layers.findIndex((item) => item.id === next.selected),
        1,
      )[0]
      layers.push({
        ...copy,
        locked: false,
        group: undefined,
        start: n,
        frames: c.head + c.frames + c.tail,
        head: 0,
        tail: 0,
        hidden: false,
      })
      edit({ clips: parsePlan({ ...p, clips: layers }).clips })
      pick(copy.id)
      go(n)
    } catch {
      error('Check your captions and text before adding a clip.')
    }
  }
  function transition(effect: Clip['transition']) {
    const c = p.clips.find((v) => v.id === selected)
    if (!c) return
    const span = Math.min(c.frames, Math.round((p.rate.num / p.rate.den) * 0.5))
    const overlap = effect === 'cut' ? 0 : Math.max(2, c.overlap || span)
    if (c.head && effect !== 'cut') {
      error('Restore the start edge before adding a new entrance.')
      return
    }
    edit({ clips: p.clips.map((v) => (v === c ? { ...c, transition: effect, overlap } : v)) })
    pick(c.id)
    go(c.start + Math.min(c.frames - 1, Math.floor(overlap / 2)))
  }
  const props = { plan: p, edit, frame, seek: go, error }
  const fps = +(p.rate.num / p.rate.den).toFixed(3)
  function setWidth(w: number) {
    const n = clamp(w, 304, 500)
    resize(n)
    localStorage.setItem('arlo-review-width', String(n))
  }
  const projectFonts = fontsOpen
    ? [
        ...new Map<string, Typeface>(
          p.clips
            .filter((c) => c.kind === 'text')
            .map((c) => [
              c.fontFile ?? c.font ?? 'Inter',
              { font: c.font ?? 'Inter', fontFile: c.fontFile, fontLabel: c.fontLabel },
            ]),
        ).values(),
      ]
    : []
  async function share() {
    setMoreOpen(false)
    setSharing(true)
    setShareMessage('Preparing portable project…')
    try {
      setShareMessage(await shareProject(p))
    } catch (cause) {
      error(String(cause))
      setShareMessage('')
    } finally {
      setSharing(false)
    }
  }
  const featureGroups: [EditTask | 'Captions' | 'Output', string][] = [
    [
      'all',
      'Layers|Selected layer|Layer name|Layer stack|Create composition|Open composition|Duplicate composition',
    ],
    [
      'text',
      'Title text|Text alignment|Line height|Size · px|Fill|Typeface|Entrance|Frames|Motion presets|Save motion preset|Import presets|Export presets|Staggered text|Animate by|Delay|Duration|Rise',
    ],
    [
      'style',
      'Shape & effects|Photo frame|Frame only|Visual effect|Stretch width %|Stretch height %|Flip horizontally|Flip vertically|Border width|Fill style|Second color',
    ],
    ['shape', 'Shape|Width|Height|Shape fill'],
    [
      'position',
      'Transform|Scale|Opacity|Position X|Position Y|Rotation|Reset transform and motion keys|Fit|Bring forward|Send backward',
    ],
    ['crop', 'Crop source|Crop left %|Crop right %|Crop top %|Crop bottom %|Reset crop'],
    [
      'adjust',
      'Adjust|Brightness|Contrast|Saturation|Reset color|Colour grade|Cinema|Amber|Blue hour|Mono|Matte|Reset grade|Import LUT|Curves|Exposure|Temperature|Tint|Shadows|Highlights|Hue|Lightness|Intensity',
    ],
    [
      'timing',
      'Timing & layer order|Start · frame|Restore edges|Trim to in|Trim to out|Speed & curves|Playback speed|Apply speed curve|Rush|Slow focus|Ramp up|Extract audio',
    ],
    ['audio', 'Source audio|Mute|Gain|Pan|Fade in|Fade out'],
    [
      'appearance',
      'Blend mode|Mask|Animated mask|Mask shape|Mask center X|Mask center Y|Mask width|Mask height|Mask feather|Portrait cutout|Remove background',
    ],
    [
      'keyframes',
      'Keyframes|Property|Add key|Previous key|Next key|Value|Easing|Delete key|Copy animation|Paste at playhead|Custom easing and speed graph|Segment starts at|Apply curve|Reset curve',
    ],
    [
      'tracking',
      'Object tracking|Tracking video|Capture start frame|Mark tracking point|Track and attach|Cancel tracking',
    ],
    ['beats', 'Beat markers|Beat source|Detect beats|Add marker at playhead|Remove marker|Clear markers'],
    ['brand', 'Brand kit|Brand color|Save color|Background|Layer fill|Add brand logo|Save selected font'],
    [
      'Captions',
      'Captions|Auto captions|Spoken audio|Transcribe clip|Replace captions in clip|Burn in captions|Highlight spoken words|Word colour|Style|Offset|Apply offset|Import SRT or VTT|Append imports after last caption|Add caption at playhead|Find captions|Save SRT|Save VTT|Split at playhead|Merge with next|Delete caption|First frame|End excl.|Use even spacing',
    ],
    [
      'Output',
      'Output|Export|Export all pages (PNG)|Export frame|Export settings|File name|Format|Resolution|Check export|Encode every frame|Quality|Batch export|Export selected sizes|Export range|Last frame (included)|Set in|Set out|Include source audio|Master gain',
    ],
  ]
  const featureCommands = searchOpen
    ? featureGroups
        .flatMap(([task, labels]) =>
          labels.split('|').map((name) => ({
            name: name + (name === 'First frame' ? ' · captions' : ''),
            detail: String(task === 'Captions' || task === 'Output' ? task : taskNames[task]),
            run: () => {
              if (name === 'Layers' || name === 'Layer stack') {
                closeTasks()
                setLayersOpen(true)
                return
              }
              openTask(task)
              requestAnimationFrame(() => {
                const nodes = [
                  ...(inspector.current?.querySelectorAll<HTMLElement>(
                    'button, input, select, textarea, summary, label',
                  ) ?? []),
                ]
                const node = nodes.find(
                  (el) =>
                    (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().toLowerCase() ===
                    name.toLowerCase(),
                )
                let parent = node?.parentElement
                while (parent && parent !== inspector.current) {
                  if (parent instanceof HTMLDetailsElement) parent.open = true
                  parent = parent.parentElement
                }
                if (node instanceof HTMLDetailsElement) node.open = true
                if (node?.tagName === 'SUMMARY' && node.parentElement instanceof HTMLDetailsElement)
                  node.parentElement.open = true
                node?.scrollIntoView({ block: 'nearest' })
                node?.focus({ preventScroll: true })
              })
            },
          })),
        )
        .concat([
          { name: 'Editing tools', detail: 'Review and edit · Ctrl + /', run: () => showTools('Overview') },
          ...sectionsFor(p).map(([name, detail]) => ({ name, detail, run: () => showTools(name) })),
          {
            name: 'Canvas zoom · Fit canvas',
            detail: 'View',
            run: () => {
              closeTasks()
              document.querySelector<HTMLSelectElement>('.canvas-view-controls select')?.focus()
            },
          },
          ...(p.design
            ? [
                {
                  name: 'Pages · Add, duplicate, rename, reorder or delete',
                  detail: 'Page actions',
                  run: () => {
                    closeTasks()
                    collapse(false)
                    const options = document.querySelector<HTMLDetailsElement>('.page-options')
                    if (options) {
                      options.open = true
                      options.querySelector('summary')?.focus()
                    }
                  },
                },
              ]
            : []),
          {
            name: 'Canvas background',
            detail: 'Background color and colour',
            run: () => {
              closeTasks()
              pick('')
              requestAnimationFrame(() =>
                document.querySelector<HTMLInputElement>('.canvas-background input')?.focus(),
              )
            },
          },
          {
            name: 'Fonts · browse and import fonts',
            detail: 'Catalog, Saved, Device, Style and Character set',
            run: openFontPanel,
          },
          ...(['Templates', 'Elements', 'Text', 'Media', 'Audio', 'Transitions'] as AddTool[]).map(
            (tool) => ({
              name: tool + ' library',
              detail: 'Add and find assets',
              run: () => openAdd(tool),
            }),
          ),
          {
            name: 'Projects · backup, restore and recovery',
            detail: 'On-device project management',
            run: () => {
              closeTasks()
              manage?.(p)
            },
          },
          {
            name: 'Keyboard shortcuts',
            detail: 'Help',
            run: () => {
              closeTasks()
              showHelp(true)
            },
          },
          {
            name: 'Carlo',
            detail: 'Editing assistant',
            run: () => {
              closeTasks()
              ask(true)
            },
          },
        ])
    : []
  return (
    <div
      className={
        'arlo editor workspace' +
        (preferences.includes('Larger controls') ? ' big-controls' : '') +
        (preferences.includes('High contrast') ? ' strong-contrast' : '') +
        (preferences.includes('Reduced motion') ? ' no-effects' : '') +
        (preferences.includes('Dark stage') ? ' dark-stage' : '') +
        (p.design ? ' design-mode' : '') +
        (p.transparent ? ' alpha' : '') +
        (fontsOpen ? ' fonts-open' : '') +
        (searchOpen ? ' search-open' : '') +
        (assistant || helpOpen || moreOpen ? ' utility-open' : '') +
        (layersOpen ? ' layers-open' : '') +
        (collapsed ? ' panel-collapsed' : '') +
        (mediaVisible ? '' : ' media-closed') +
        (inspectorVisible ? '' : ' inspector-closed')
      }
      style={{ '--sidebar': width + 'px' } as React.CSSProperties}
    >
      <header inert={!!director && !!active} className="workspace-header">
        {home && (
          <button
            className="workspace-home-button"
            title="Project Home"
            aria-label="Home"
            disabled={!!active || p !== persistedPlan}
            onClick={() => {
              director?.pause()
              home(projectThumbnail(document.querySelector<HTMLCanvasElement>('.ar-picture canvas')))
            }}
          >
            <img src={mark} alt="" />
            <House aria-hidden="true" />
            <span>Home</span>
          </button>
        )}
        {naming ? (
          <input
            className="project-name"
            aria-label="Project name"
            autoFocus
            maxLength={180}
            defaultValue={p.name}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.key === 'Escape') {
                event.currentTarget.value = p.name
                nameMode(false)
              }
            }}
            onBlur={(event) => {
              const value = event.currentTarget.value.trim()
              if (value && value !== p.name) {
                edit({ name: value })
                rename(clean(value))
              }
              nameMode(false)
            }}
          />
        ) : (
          <button className="project-name" title="Rename project" onClick={() => nameMode(true)}>
            <b>{p.name}</b>
            <Pencil />
          </button>
        )}
        <span className="header-divider" />
        <IconButton label="Undo" click={undo} disabled={!past.length}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo" click={redo} disabled={!future.length}>
          <Redo2 />
        </IconButton>
        <small className="draft-status" role="status" title={lastSaved?.toLocaleString()}>
          {saved === 'Synced' ? <CloudCheck /> : saved === 'Sync failed' ? <CloudOff /> : <FolderCheck />}
          <span>{saved}</span>
          {saved === 'Saved on device' && lastSaved && (
            <time>{lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          )}
        </small>
        <span className="ar-push" />
        <button
          onClick={openSearch}
          title="Search tools (Ctrl or ⌘ + K)"
          aria-label="Search features"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Search />
          <span>Find tools</span>
          <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
        </button>
        {director && (
          <button className="share-project" disabled={sharing} onClick={share}>
            <Share2 />
            <span>{sharing ? 'Preparing…' : 'Share'}</span>
          </button>
        )}
        <div className="export-actions">
          <button
            className="ar-primary"
            disabled={!!active}
            onClick={() => void run()}
            aria-label={png ? 'Export frame' : 'Export'}
          >
            <ArrowUpFromLine /> Export{png && <span> frame</span>}
          </button>
          <button
            aria-label="Export settings"
            title="Export settings"
            disabled={!!active}
            onClick={() => openTask('Output')}
          >
            <ChevronDown />
          </button>
        </div>
        <button
          aria-label="More"
          aria-expanded={moreOpen}
          aria-controls="workspace-more"
          onClick={(event) => {
            toolbarTrigger.current = event.currentTarget
            closeTasks()
            setMoreOpen(!moreOpen)
          }}
        >
          <Ellipsis />
          <span>More</span>
        </button>
      </header>
      {upload && (
        <div className="workspace-message" role="status">
          {upload}
        </div>
      )}
      {(shareMessage || issue) && (
        <div className="workspace-message" role={issue ? 'alert' : 'status'}>
          <span>{issue || shareMessage}</span>
          <button
            aria-label="Dismiss message"
            onClick={() => {
              error('')
              setShareMessage('')
            }}
          >
            <X />
          </button>
        </div>
      )}
      <main inert={!!director && !!active}>
        {moreOpen && (
          <section
            className="workspace-more workspace-utility"
            id="workspace-more"
            aria-label="More project actions"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMoreOpen(false)
            }}
          >
            <div className="task-heading">
              <h2>Project menu</h2>
              <button aria-label="Close More" onClick={() => setMoreOpen(false)}>
                <X />
              </button>
            </div>
            <div className="menu-summary">
              <strong>{p.name}</strong>
              <small>
                {p.width} × {p.height} · {saved}
              </small>
            </div>
            <div className="menu-actions">
              <button onClick={() => showTools('Overview')}>
                <SlidersHorizontal />
                Editing tools
              </button>
              <button onClick={openSearch}>
                <Search /> Find tools
              </button>
              {director && (
                <button disabled={sharing} onClick={share}>
                  <Share2 /> Share
                </button>
              )}
            </div>
            <h3>Project</h3>
            <div className="workspace-command-grid">
              {manage && (
                <button
                  disabled={!!active || saved === 'Saving…'}
                  onClick={() => {
                    director?.pause()
                    setMoreOpen(false)
                    manage(p)
                  }}
                >
                  <FolderOpen />
                  Projects
                </button>
              )}
              <button
                onClick={() => {
                  copy()
                  setMoreOpen(false)
                }}
                title="Download settings only. Choose Backup to include media."
              >
                <Save />
                Save plan
              </button>
              {director && (
                <button
                  disabled={backingUp}
                  onClick={async () => {
                    setMoreOpen(false)
                    setBackingUp(true)
                    try {
                      await backup(p, projectId)
                    } catch (cause) {
                      error(String(cause))
                    } finally {
                      setBackingUp(false)
                    }
                  }}
                >
                  <Download />
                  Backup
                </button>
              )}
              <button onClick={() => openTask('Output')}>
                <ArrowUpFromLine /> Export settings
              </button>
              {director && (
                <button onClick={() => openTask('brand')}>
                  <Palette /> Brand kit
                </button>
              )}
            </div>
            <h3>Tools and account</h3>
            <div className="workspace-command-grid">
              <button onClick={openMediaPanel}>
                <PanelLeft />
                Media
              </button>
              <button onClick={() => openAdd('Transitions')}>
                <Blend /> Transitions
              </button>
              <button onClick={() => openTask('all')}>
                <SlidersHorizontal />
                Edit
              </button>
              {director && (
                <button
                  onClick={() => {
                    closeTasks()
                    setMoreOpen(false)
                    director.pause()
                    ask(true)
                  }}
                >
                  <Sparkles />
                  Carlo assistant
                </button>
              )}
              <button
                onClick={() => {
                  closeTasks()
                  setMoreOpen(false)
                  showHelp(true)
                }}
              >
                <Keyboard />
                Keyboard shortcuts
              </button>
              {account && (
                <button disabled={saved === 'Saving…'} onClick={account.signOut}>
                  <LogOut />
                  Sign out
                </button>
              )}
            </div>
          </section>
        )}
        <WorkspaceRail design={!!p.design} current={mediaVisible ? addTool : undefined} choose={openAdd} />
        {tools && (
          <Toolbox
            initial={tools}
            close={() => toolsOpen('')}
            plan={p}
            picked={picked}
            frame={frame}
            go={go}
            pick={pick}
            edit={edit}
            settings={settings}
            setting={setting}
            guides={guides}
            setGuides={setGuides}
            preferences={preferences}
            setPreferences={setPreferences}
            preview={
              director
                ? (a, b) => {
                    toolsOpen('')
                    void director.play(a, b).catch((cause) => error(String(cause)))
                  }
                : undefined
            }
            openOutput={() => {
              toolsOpen('')
              openTask('Output')
            }}
            undo={undo}
            canUndo={!!past.length}
          />
        )}
        {searchOpen && <FeatureSearch close={closeTasks} features={featureCommands} />}
        {fontsOpen && (
          <FontLibrary
            activeFont={textLayer ? { ...textLayer, font: textLayer.font ?? 'Inter' } : undefined}
            target={textLayer && !picked.some((clip) => clip.locked) ? textLayer.id : undefined}
            projectFonts={projectFonts}
            close={closeFontPanel}
            useFont={(font) =>
              updateCanvasLayer({
                font: font.font,
                fontFile: font.fontFile,
                fontLabel: font.fontLabel,
              })
            }
          />
        )}
        <Library
          visible={mediaVisible}
          page={addTool}
          shape={(shape, outlineOnly) => {
            const id = unique(p, shape)
            edit({
              clips: shapeClip(p, id, shape, p.design ? 0 : frame, Math.max(1, count - frame)).map((c) =>
                c.id === id
                  ? {
                      ...c,
                      outlineOnly,
                      strokeWidth: outlineOnly ? 12 : undefined,
                      strokeColor: '#8b5cf6',
                    }
                  : c,
              ),
            })
            pick(id)
          }}
          template={create && p === persistedPlan ? (id) => create(designPlan(id, '')) : undefined}
          selected={selected}
          select={(c) => {
            pick(c.id)
            go(c.start)
          }}
          plan={p}
          previews={previews}
          add={(c) => insert(c, frame)}
          title={(style) => perform({ type: 'title', at: frame, text: 'New title' }, style)}
          transition={transition}
          close={closeTasks}
        >
          <ImportMedia
            plan={p}
            frame={frame}
            endpoint={endpoint}
            fail={error}
            commit={(next, id) => {
              player.current?.pause()
              director?.pause()
              edit(next)
              pick(id)
              update(next.clips.find((c) => c.id === id)!.start)
            }}
          />
        </Library>
        <Monitor
          setGuides={setGuides}
          guides={guides}
          preferences={preferences}
          selectionTools={
            picked.length > 1 ? (
              <>
                <button onClick={() => openTask('position')}>Position</button>
                {picked.every((clip) => clip.group && clip.group === picked[0].group) ? (
                  <button
                    disabled={picked.some((clip) => clip.locked)}
                    onClick={() => changeGroup('ungroup')}
                  >
                    Ungroup
                  </button>
                ) : (
                  <button disabled={picked.some((clip) => clip.locked)} onClick={() => changeGroup('group')}>
                    Group
                  </button>
                )}
                {picked.some((clip) => clip.locked) ? (
                  <button onClick={() => changeGroup('unlock')}>Unlock</button>
                ) : (
                  <button onClick={() => changeGroup('lock')}>Lock</button>
                )}
                {!editingScene && <button onClick={compose}>Create composition</button>}
              </>
            ) : editingScene ? (
              <button onClick={() => viewComposition()}>Back to main timeline</button>
            ) : selectedScene ? (
              <>
                <button onClick={() => viewComposition(selectedScene)}>Open composition</button>
                <button onClick={() => duplicateComposition(selectedScene)}>Duplicate composition</button>
              </>
            ) : undefined
          }
          zoom={zoom}
          surfaceKey={[
            mediaVisible,
            layersOpen,
            inspectorVisible,
            fontsOpen,
            searchOpen,
            moreOpen,
            assistant,
            helpOpen,
          ].join(',')}
          openMenu={() => {
            closeTasks()
            setMoreOpen(false)
          }}
          deselect={() => {
            select('')
            multi([])
            showInspector(false)
          }}
          director={director}
          openComposition={editingScene?.scene}
          setBackground={(background) => edit({ background, transparent: false })}
          updateMotionKeys={(id, keys) =>
            edit({ clips: p.clips.map((clip) => (clip.id === id ? { ...clip, keys } : clip)) })
          }
          motionError={error}
          selectedIds={picked.map((c) => c.id)}
          select={(id, add) => {
            if (id !== selected) inspectorScroll.current?.scrollTo({ top: 0 })
            pick(id, add)
          }}
          multiSelect={p.design && multiMode}
          openLayerTool={openCanvasTool}
          openFonts={openFontPanel}
          updateLayer={updateCanvasLayer}
          replaceLayer={(file) => void replaceCanvasMedia(file)}
          replacingLayer={replacing}
          action={canvasAction}
          canPaste={canvasClipboard.length > 0}
          movie={movie}
          onPlay={setPlaying}
          selected={selected}
          position={(clip, memberIds) => {
            const origin = p.clips.find((c) => c.id === clip.id)
            if (!origin) return
            const members = memberIds
              ? p.clips.filter((c) => memberIds.includes(c.id))
              : picked.some((c) => c.id === origin.id)
                ? picked
                : [origin]
            const dx = layer(clip, frame).x - layer(origin, frame).x
            const dy = layer(clip, frame).y - layer(origin, frame).y
            edit({
              clips: p.clips.map((c) =>
                c.id === clip.id
                  ? clip
                  : members.includes(c) && (dx || dy)
                    ? frame < c.start || frame >= c.start + c.frames
                      ? {
                          ...c,
                          x: clamp(c.x + dx, 0, 1),
                          y: clamp(c.y + dy, 0, 1),
                          keys: c.keys.map((k) =>
                            k.property === 'x' || k.property === 'y'
                              ? { ...k, value: clamp(k.value + (k.property === 'x' ? dx : dy), 0, 1) }
                              : k,
                          ),
                        }
                      : positionClip(
                          c,
                          frame,
                          clamp(layer(c, frame).x + dx, 0, 1),
                          clamp(layer(c, frame).y + dy, 0, 1),
                        )
                    : c,
              ),
            })
          }}
          plan={p}
          frame={frame}
          update={update}
          go={go}
          playback={player}
          busy={!!active}
          run={() => void run(true)}
        />
        <div
          className="ar-grip"
          role="separator"
          tabIndex={0}
          aria-label="Resize editing panel"
          aria-orientation="vertical"
          aria-valuemin={304}
          aria-valuemax={500}
          aria-valuenow={width}
          onKeyDown={(event) => {
            if (['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) {
              event.preventDefault()
              setWidth(
                event.key === 'Home'
                  ? 354
                  : Math.max(260, Math.min(560, width + (event.key === 'ArrowLeft' ? 16 : -16))),
              )
            }
          }}
          title="Drag to resize · Double-click to reset"
          onDoubleClick={() => setWidth(354)}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              setWidth(
                Math.max(
                  260,
                  Math.min(560, e.currentTarget.parentElement!.getBoundingClientRect().right - e.clientX),
                ),
              )
          }}
        />
        <aside ref={inspector} data-task={tab === 'Layers' ? editTask : tab}>
          <TaskHeading
            title={tab === 'Layers' ? taskNames[editTask] : tab === 'Output' ? 'Export' : tab}
            close={closeTasks}
          />
          <nav hidden={tab !== 'Layers' || editTask !== 'all'}>
            <button className="lib-toggle" onClick={openMediaPanel} aria-label="Media library">
              <PanelLeft />
              Media
            </button>
            {tabs.map((t, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => {
                    setEditTask('all')
                    focus(undefined)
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
                          (c.kind === 'video' || c.kind === 'image') &&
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
          <div className="ar-scroll" key={tab} ref={inspectorScroll}>
            {tab === 'Output' ? (
              <>
                <section>
                  <h3>Export settings</h3>
                  {director && (
                    <small>
                      {png
                        ? 'Save the current frame on this device.'
                        : exact
                          ? 'Each frame is encoded at the project frame rate.'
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
                  {director && (
                    <div className="tool-options">
                      <button disabled={checking || !!active} onClick={() => void checkExport()}>
                        {checking ? 'Checking export…' : 'Check export'}
                      </button>
                      {checks && (
                        <div role="status">
                          {!checks.errors.length && !checks.warnings.length && (
                            <small>Media and fonts are ready for export.</small>
                          )}
                          {checks.errors.map((v) => (
                            <small className="ar-warn" key={v}>
                              {v}
                            </small>
                          ))}
                          {checks.warnings.map((v) => (
                            <small key={v}>{v}</small>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {director && !formats.includes('mp4') && (
                    <small>
                      This browser cannot record MP4.{' '}
                      {formats.includes('webm')
                        ? 'Choose WebM for video.'
                        : 'Use another browser for video export.'}
                    </small>
                  )}
                  {director && !png && <Switch label="Encode every frame" on={exact} set={setExact} />}
                  {scale > 1 && <small className="ar-warn">Upscaling cannot recover missing detail.</small>}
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
                {director && (
                  <section aria-label="Batch export">
                    <h3>Batch export</h3>
                    {p.design && (
                      <button disabled={!!active} onClick={() => void runBatch(true)}>
                        Export all pages (PNG)
                      </button>
                    )}
                    <div className="ar-row">
                      {batchSizes.map((size) => (
                        <label key={size.id}>
                          <input
                            type="checkbox"
                            checked={batchSizesSelected.includes(size.id)}
                            onChange={(e) =>
                              selectBatchSizes((old) =>
                                e.target.checked ? [...old, size.id] : old.filter((id) => id !== size.id),
                              )
                            }
                          />
                          {size.id}
                        </label>
                      ))}
                    </div>
                    <button disabled={!!active || !batchSizesSelected.length} onClick={() => void runBatch()}>
                      Export selected sizes
                    </button>
                    {batchResults.map((item) => (
                      <div className="ar-row" key={item.id}>
                        <small>
                          {item.id} · {item.message}
                        </small>
                        {item.href && (
                          <a href={item.href} download={item.name}>
                            Download {item.id.toLowerCase()}
                          </a>
                        )}
                      </div>
                    ))}
                  </section>
                )}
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
                        label="First frame"
                        value={from}
                        max={to - 1}
                        set={(from) => setting({ from })}
                      />
                      <Field
                        label="Last frame (included)"
                        min={from}
                        max={count - 1}
                        value={to - 1}
                        set={(last) => setting({ to: last + 1 })}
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
                      <Switch label="Include source audio" on={audio} set={(audio) => setting({ audio })} />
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
                  {!png && (
                    <small>
                      {audio &&
                      p.master > 0 &&
                      p.clips.some(
                        (c) =>
                          c.src &&
                          ['audio', 'video'].includes(c.kind) &&
                          !c.mute &&
                          c.start < to &&
                          c.start + c.frames > from,
                      )
                        ? 'Audio enabled for this range.'
                        : 'This range will export silently.'}
                    </small>
                  )}
                  <Switch label="Burn in captions" on={p.burn} set={(burn) => edit({ burn })} />
                </section>
              </>
            ) : tab === 'Layers' ? (
              <>
                {(editingScene || selectedScene || picked.length > 1) && (
                  <section aria-label="Compositions">
                    {editingScene ? (
                      <button onClick={() => viewComposition()}>Back to main timeline</button>
                    ) : selectedScene ? (
                      <div className="ar-row">
                        <button onClick={() => viewComposition(selectedScene)}>Open composition</button>
                        <button onClick={() => duplicateComposition(selectedScene)}>
                          Duplicate composition
                        </button>
                      </div>
                    ) : (
                      <button onClick={compose}>Create composition</button>
                    )}
                  </section>
                )}
                {inspectorVisible && selected && (
                  <Layers
                    arrange={canvasAction}
                    tool={editTask}
                    {...props}
                    selected={selected}
                    openComposition={editingScene?.scene}
                    picked={picked}
                    select={(id) => pick(id)}
                    openFonts={openFontPanel}
                    keyProperty={keyProperty}
                    setKeyProperty={setKeyProperty}
                  />
                )}
                {!selected && !['brand', 'beats', 'tracking'].includes(editTask) && (
                  <section>
                    <p>Select a layer on the canvas or in Layers to edit it.</p>
                    <button
                      onClick={() => {
                        closeTasks()
                        collapse(false)
                        setLayersOpen(true)
                      }}
                    >
                      Layers
                    </button>
                  </section>
                )}
                {director && (
                  <ProjectTools {...props} only={editTask} selected={selected} select={(id) => pick(id)} />
                )}
              </>
            ) : (
              <Captions
                selected={selected}
                focusCue={focusCue?.typing ? focusCue : undefined}
                {...props}
                name={clean(name)}
                from={from}
                to={to}
              />
            )}
          </div>
          {tab === 'Output' && !active && !output && (
            <div className="export-footer">
              <button className="ar-primary" onClick={() => void run()}>
                <ArrowUpFromLine /> Export {format.toUpperCase()}
              </button>
            </div>
          )}
          {director && projectId && !cloudSaved && !active && !output && (
            <BackupNotice plan={p} projectId={projectId} error={error} />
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
                  progress && ['rendering', 'mixing'].includes(progress.phase) ? progress.fraction : undefined
                }
              />
              {progress && (
                <small>
                  {progress.frames} / {progress.total} frames ·{' '}
                  {!director && progress.encoded + ' encoded · '} {progress.seconds.toFixed(1)} s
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
            <div
              className="ar-summary"
              hidden={tab === 'Captions' || (tab === 'Layers' && editTask !== 'all')}
            >
              {tab === 'Layers' ? (
                <>
                  <button
                    className="quick-title"
                    onClick={() => perform({ type: 'title', at: frame, text: 'New title' })}
                  >
                    <Plus />
                    Add text
                  </button>
                  {p.motionGraphics && !p.design && (
                    <select
                      aria-label="Add shape"
                      value=""
                      onChange={(event) => {
                        const shape = event.target.value as Clip['shape']
                        if (!shape) return
                        const id = unique(p, shape)
                        edit({ clips: shapeClip(p, id, shape, frame, Math.max(1, count - frame)) })
                        pick(id)
                      }}
                    >
                      <option value="" disabled>
                        Add shape
                      </option>
                      <option value="rectangle">Rectangle</option>
                      <option value="ellipse">Ellipse</option>
                      <option value="triangle">Triangle</option>
                    </select>
                  )}
                  <span className="ar-push" />
                  <small>{p.clips.length} layers</small>
                </>
              ) : (
                <>
                  {png ? <Image /> : <Film />}
                  <strong>{png ? 'Frame ' + frame : clock(to - from, p.rate)}</strong>
                  <span className="ar-push" />
                  <span>{png ? 'PNG' : to - from + ' frames · ' + format.toUpperCase()}</span>
                </>
              )}
            </div>
          )}
        </aside>
        {layersOpen && (
          <DesignRail
            close={() => setLayersOpen(false)}
            picked={picked}
            group={changeGroup}
            multiMode={multiMode}
            multiple={(v) => {
              multiple(v)
              if (!v) multi([])
            }}
            plan={p}
            edit={edit}
            selected={selected}
            select={(id, add) => pick(id, add)}
            frame={frame}
            action={perform}
            seek={go}
          />
        )}
        <div className="workspace-bottom">
          <div className="workspace-bottom-nav">
            <button
              className="collapse-bottom"
              title={
                collapsed
                  ? 'Show ' + (p.design ? 'pages' : 'timeline')
                  : 'Hide ' + (p.design ? 'pages' : 'timeline')
              }
              aria-label={
                collapsed
                  ? 'Show ' + (p.design ? 'pages' : 'timeline')
                  : 'Hide ' + (p.design ? 'pages' : 'timeline')
              }
              aria-expanded={!collapsed}
              onClick={() => {
                setLayersOpen(false)
                collapse(!collapsed)
              }}
            >
              {collapsed ? <PanelBottomOpen /> : <PanelBottomClose />}
            </button>
            <button
              aria-pressed={layersOpen}
              onClick={() => {
                if (!layersOpen) {
                  closeTasks()
                  collapse(false)
                }
                setLayersOpen(!layersOpen)
              }}
            >
              <Stack /> Layers
            </button>
            <button onClick={() => openTask('Captions')}>
              <CC /> Captions
            </button>
            <button onClick={() => openTask('keyframes')}>
              <Diamond /> Animate
            </button>
            {!p.design && (
              <button onClick={() => openTask('beats')}>
                <AudioLines /> Beats
              </button>
            )}
            {director && (
              <button
                onClick={() => {
                  edit({ design: !p.design })
                  setting({ format: p.design ? formats[0] : 'png' })
                  choose('Layers')
                  focus(undefined)
                  closeTasks()
                }}
              >
                {p.design ? <Film /> : <Image />}
                {p.design ? 'Timeline mode' : 'Design mode'}
              </button>
            )}
            <span className="ar-push" />
            <div className="canvas-view-controls" role="group" aria-label="Canvas view">
              <button
                aria-label="Zoom canvas out"
                disabled={zoom <= 0.25}
                onClick={() => setZoom(Math.max(0.25, zoom - 0.25))}
              >
                −
              </button>
              <label>
                Canvas zoom
                <select
                  aria-label="Canvas zoom"
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                >
                  {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => (
                    <option key={value} value={value}>
                      {value * 100}%
                    </option>
                  ))}
                </select>
              </label>
              <button
                aria-label="Zoom canvas in"
                disabled={zoom >= 2}
                onClick={() => setZoom(Math.min(2, zoom + 0.25))}
              >
                +
              </button>
              <button onClick={() => setZoom(1)}>Fit canvas</button>
            </div>
          </div>
          {p.design && (
            <Pages
              plan={p}
              error={error}
              change={(next) => {
                commitPlan(next)
                if (next.pageId !== p.pageId) {
                  select('')
                  multi([])
                  update(0)
                  setOpenComposition(undefined)
                  focus(undefined)
                  closeTasks()
                }
              }}
            />
          )}
          {!p.design && (
            <Tracks
              plan={p}
              openComposition={editingScene?.scene}
              keyProperty={keyProperty}
              setKeyProperty={setKeyProperty}
              frame={frame}
              go={go}
              edit={edit}
              select={pick}
              picked={picked}
              group={changeGroup}
              multiMode={multiMode}
              multiple={(v) => {
                multiple(v)
                if (!v) multi([])
              }}
              selected={selected}
              error={error}
              playing={playing}
              previews={previews}
              peaks={movie?.peaks}
              from={png ? frame : from}
              to={png ? frame + 1 : to}
              action={timelineAction}
              extractAudio={browserBuild ? extractSelectedAudio : undefined}
              extracting={extracting}
              insert={insert}
              cueIndex={cueIndex}
              cue={(index, typing = true) => {
                openTask('Captions')
                focus({ index, typing })
              }}
            />
          )}
        </div>
        {director && assistant && (
          <Assistant
            p={p}
            picked={picked}
            close={closeTasks}
            apply={(result) => {
              edit(result)
              if (result.captions !== p.captions) {
                openTask('Captions')
                const first = result.captions.find((c) => !p.captions.includes(c))
                if (first) go(first.start)
              }
            }}
          />
        )}
        {helpOpen && (
          <section
            className="shortcuts workspace-utility"
            aria-label="Keyboard shortcuts"
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeTasks()
            }}
          >
            <div className="ar-row">
              <h3>Keyboard shortcuts</h3>
              <span className="ar-push" />
              <IconButton label="Close shortcuts" click={() => showHelp(false)}>
                <X />
              </IconButton>
            </div>
            {[
              ['Play or pause', 'Space'],
              ['Split selected clip', 'S'],
              ['Delete selected clip', 'Delete'],
              ['Step one frame', '←   →'],
              ['Step ten frames', 'Shift + ←   →'],
              ['Find tools', 'Ctrl + K'],
              ['Editing tools', 'Ctrl + /'],
              ['Shortcut help', '?'],
              ['Guides', 'G'],
              ['Fit or zoom', '0 · − / +'],
              ...(!p.design
                ? [
                    ['First / last frame', 'Home / End'],
                    ['Back / forward 1 second', 'J / L'],
                    ['Jump 5 seconds', 'Shift + J / L'],
                    ['Pause playback', 'K'],
                    ['Range in / out', 'I / O'],
                    ['Toggle marker', 'M'],
                    ['Previous / next marker', '[ / ]'],
                  ]
                : []),
              ['Undo / redo', 'Ctrl + Z / Y'],
              ...(p.design
                ? [
                    ['Select all layers', 'Ctrl + A'],
                    ['Group / ungroup', 'Ctrl + G / Ctrl + Shift + G'],
                    ['Duplicate layer', 'Ctrl + D'],
                    ['Nudge selection', 'Arrow keys · Shift for 10 px'],
                  ]
                : []),
              ['Save plan', 'Ctrl + S'],
              ['Export', 'Ctrl + E'],
              ['Bypass snapping', 'Alt + drag'],
            ].map(([label, key]) => (
              <div className="ar-row" key={label}>
                {label}
                <span className="ar-push" />
                <kbd>{key}</kbd>
              </div>
            ))}
          </section>
        )}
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
