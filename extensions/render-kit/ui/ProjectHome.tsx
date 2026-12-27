import { matchesWords, usePreference, useOnline } from './preferences.ts'
import { DeviceStorage } from './DeviceStorage.tsx'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Clapperboard,
  ArrowUpRight,
  CloudCheck,
  RefreshCw,
  Grid2X2,
  List,
  Trash2,
  Ellipsis,
  Star,
  Copy,
  Download,
  FolderOpen,
  House,
  LayoutTemplate,
  Monitor,
  Play,
  Plus,
  UserRound,
  ChevronDown,
  Image,
  LogOut,
  Upload,
  X,
  Search,
} from 'lucide-react'
import { duration, parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import type { Draft } from './browserStorage.ts'
import { designPlan, templates } from './design.ts'
import './project-home.css'

import { Brand } from './Brand.tsx'
import { PagePreview } from './Pages.tsx'
import { hasImportedMedia, ingest } from './browserStorage.ts'
import velocity from './velocity.webp'

const categories = [
  { id: 'video', name: 'Video' },
  { id: 'motion', name: 'Motion Graphics' },
  { id: 'design', name: 'Design' },
  { id: 'photo', name: 'Photo' },
  { id: 'custom', name: 'Custom size' },
] as const

const sections = [
  { name: 'Home', icon: House },
  { name: 'Projects', icon: FolderOpen },
  { name: 'Templates', icon: LayoutTemplate },
] as const
function runtime(plan: Plan) {
  const seconds = Math.ceil((duration(plan) * plan.rate.den) / plan.rate.num)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
const gallery = templates.map((template) => designPlan(template.id, ''))

async function velocityPoster() {
  const response = await fetch(velocity)
  if (!response.ok) throw Error('Could not load the poster. Try again.')
  const { src } = await ingest(new File([await response.blob()], 'Runner.webp', { type: 'image/webp' }))
  const text = (id: string, text: string, x: number, y: number, size: number) => ({
    id,
    kind: 'text',
    text,
    size,
    x,
    y,
    color: '#ffffff',
    visualEffect: 'none',
    frames: 120,
    start: 0,
  })
  return parsePlan({
    schema: 'arlo.render/1',
    design: true,
    name: 'Velocity',
    width: 1080,
    height: 1350,
    background: '#ed3608',
    rate: { num: 30, den: 1 },
    clips: [
      { id: 'Runner', kind: 'image', src, fit: 'cover', frames: 120, start: 0 },
      { ...text('Headline', 'Velocity', 0.5, 0.766, 222), tracking: -10 },
      {
        id: 'Rule',
        kind: 'shape',
        shape: 'rectangle',
        w: 920,
        h: 3,
        x: 0.5,
        y: 0.88,
        color: '#ffffff',
        frames: 120,
        start: 0,
      },
      text('Club', 'LAGOS TRACK CLUB', 0.208, 0.92, 25),
      text('Edition', 'RUN SERIES / 01', 0.814, 0.92, 25),
    ],
  })
}

function medium(plan: Plan) {
  if (plan.motionGraphics) return 'Motion'
  return plan.design ? 'Design & photo' : 'Video'
}
type Category = (typeof categories)[number]['id']
const sizes = [
  { name: 'Landscape', width: 1920, height: 1080 },
  { name: 'Vertical', width: 1080, height: 1920 },
  { name: 'Square', width: 1080, height: 1080 },
  { name: 'Portrait post', width: 1080, height: 1350 },
  { name: 'Ultra HD', width: 3840, height: 2160 },
  { name: 'Cinema', width: 1920, height: 804 },
  { name: 'Thumbnail', width: 1280, height: 720 },
  { name: 'Classic 4:3', width: 1440, height: 1080 },
] as const

function newCanvas(
  name: string,
  width: number,
  height: number,
  design: boolean,
  fps: number,
  motion?: { seconds: number; animatedTitle: boolean },
) {
  const length = design ? 1 : fps * (motion?.seconds ?? 3)
  const intro = Math.min(length - 1, Math.round(fps * 0.6))
  return parsePlan({
    schema: 'arlo.render/1',
    name: name.trim() || (motion ? 'Untitled motion graphic' : design ? 'Untitled design' : 'Untitled video'),
    width,
    height,
    design,
    ...(motion ? { motionGraphics: true } : {}),
    background: design ? '#ffffff' : '#101014',
    rate: { num: fps, den: 1 },
    clips: motion?.animatedTitle
      ? [
          {
            id: 'Animated title',
            kind: 'text',
            text: 'Your title',
            start: 0,
            frames: length,
            size: Math.min(2000, Math.max(1, Math.round(Math.min(width, height) * 0.11))),
            keys: [
              { property: 'x', at: 0, value: 0.38, ease: 'out' },
              { property: 'x', at: intro, value: 0.5, ease: 'linear' },
              { property: 'opacity', at: 0, value: 0.2, ease: 'out' },
              { property: 'opacity', at: intro, value: 1, ease: 'linear' },
            ],
          },
        ]
      : [
          {
            id: 'Blank canvas',
            kind: 'shape',
            shape: 'rectangle',
            w: 1,
            h: 1,
            hidden: true,
            start: 0,
            frames: length,
          },
        ],
  })
}

type Props = {
  drafts: Draft[]
  uploading: string[]
  activity: string
  lastId: string | null
  busy: boolean
  problem: string
  syncStatus?: string
  account?: { email: string; signOut: () => void }
  refresh: () => void
  create: (plan: Plan) => void
  task: (draft: Draft, action: 'backup' | 'copy') => void
  remove: (draft: Draft) => void
  resume: (draft: Draft) => void
  restore: (file: File) => void
  sample: () => void
}

export function ProjectHome({
  drafts,
  uploading,
  activity,
  lastId,
  busy,
  problem,
  syncStatus,
  account,
  refresh,
  create,
  task,
  remove,
  resume,
  restore,
  sample,
}: Props) {
  const [category, setCategory] = useState<Category>('video')
  const [customMode, mode] = useState('video')
  const [dims, sizeCanvas] = useState([1920, 1080])
  const [ratio, lockRatio] = useState<number>()
  const [fileLabel, labelFile] = useState('')
  const [preset, setPreset] = useState(0)
  const [draftQuery, setDraftQuery] = useState('')
  const [createError, setCreateError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [section, setSection] = useState<(typeof sections)[number]['name']>('Home')
  const [filter, setFilter] = useState('All')
  const [layout, setLayout] = usePreference<'grid' | 'list'>('draft-layout', 'grid')
  const [stars, star] = usePreference<string[]>('starred', [])
  const [scope, setScope] = useState('All')
  const [item, setItem] = useState<Draft>()
  const details = useRef<HTMLDialogElement>(null)
  const online = useOnline()
  const find = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement && e.target.closest('input,textarea,select'))
      )
        return
      if (e.key === '/' && find.current) {
        e.preventDefault()
        find.current.focus()
        find.current.select()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])
  function clearFilters() {
    setFilter('All')
    setScope('All')
    setDraftQuery('')
  }
  const filtered = filter !== 'All' || scope !== 'All' || !!draftQuery.trim()
  const [sort, setSort] = useState('Recent')
  const [posterBusy, setPosterBusy] = useState(false)
  const [posterError, setPosterError] = useState('')
  const [deleting, setDeleting] = useState<Draft>()
  const confirmDelete = useRef<HTMLDialogElement>(null)
  const home = section === 'Home'
  const recent = drafts
    .filter(({ id, plan, cloud, syncing }) => {
      if (filter !== 'All' && medium(plan) !== filter) return false
      const pending = syncing || uploading.includes(id)
      if (scope === 'Starred' && !stars.includes(id)) return false
      if (scope === 'Synced' && (!cloud || pending)) return false
      if (scope === 'Local' && (cloud || pending)) return false
      if (scope === 'Waiting' && !pending) return false
      if (scope === 'Portrait' && plan.width >= plan.height) return false
      if (scope === 'Landscape' && plan.width <= plan.height) return false
      if (scope === 'Square' && plan.width !== plan.height) return false
      if (scope === 'Audio' && !plan.clips.some((c) => c.kind === 'audio')) return false
      if (scope === 'Captions' && !plan.captions.length) return false
      if (!draftQuery.trim()) return true
      const dims = plan.width + 'x' + plan.height
      return matchesWords(
        [
          plan.name,
          medium(plan),
          dims,
          ...plan.clips.flatMap((c) => [c.id, c.text]),
          ...plan.captions.map((c) => c.text),
          ...(plan.pages?.map((p) => p.name) ?? []),
        ].join(' '),
        draftQuery.replace(/(\d)\s*[×x]\s*(\d)/g, '$1x$2'),
      )
    })
    .sort((a, b) => {
      const diff = (b.updatedAt ?? 0) - (a.updatedAt ?? 0)
      const length = (p: Plan) => (duration(p) * p.rate.den) / p.rate.num
      if (sort === 'Oldest') return -diff
      if (sort === 'Longest') return length(b.plan) - length(a.plan)
      if (sort === 'Layers') return b.plan.clips.length - a.plan.clips.length
      if (sort === 'Name' || sort === 'Reverse')
        return (
          a.plan.name.localeCompare(b.plan.name, undefined, { numeric: true, sensitivity: 'base' }) *
          (sort === 'Reverse' ? -1 : 1)
        )
      if (home && a.id === lastId) return -1
      if (home && b.id === lastId) return 1
      return diff
    })
  function navigate(to: typeof section) {
    setSection(to)
    clearFilters()
    window.scrollTo(0, 0)
  }
  async function startPoster() {
    setPosterBusy(true)
    setPosterError('')
    try {
      create(await velocityPoster())
    } catch (error) {
      setPosterError(error instanceof Error ? error.message : 'Could not open template.')
    } finally {
      setPosterBusy(false)
    }
  }
  const kind = categories.find(({ id }) => id === category)!
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

  function showCategory(id: Category) {
    setCategory(id)
    mode('video')
    sizeCanvas([1920, 1080])
    lockRatio(undefined)
    labelFile('')
    setPreset(0)
    setCreateError('')
    dialog.current?.querySelector('form')?.reset()
    dialog.current?.showModal()
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLInputElement>('[name=name]')?.focus())
  }

  return (
    <main className="carlo-home">
      <header className="ch-header">
        <button className="ch-logo" aria-label="Carlo home" onClick={() => navigate('Home')}>
          <Brand />
        </button>
        <nav aria-label="Project navigation">
          {sections.map(({ name, icon: Icon }) => (
            <button
              key={name}
              aria-current={section === name ? 'page' : undefined}
              onClick={() => navigate(name)}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </nav>
        <div className="ch-header-actions">
          <button className="ch-quiet" disabled={busy || posterBusy} onClick={() => picker.current?.click()}>
            <Upload size={17} /> Restore backup
          </button>
          {account && (
            <details
              className="ch-user"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') e.currentTarget.open = false
              }}
            >
              <summary aria-label="Account">
                <span>{account.email?.[0]?.toUpperCase() || <UserRound size={19} />}</span>
                <ChevronDown size={14} />
              </summary>
              <div>
                <small>Signed in as</small>
                <strong>{account.email}</strong>
                <button disabled={busy || posterBusy} onClick={account.signOut}>
                  <LogOut size={16} /> Sign out
                </button>
              </div>
            </details>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          accept=".arlo"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) restore(file)
          }}
        />
      </header>

      <div className="ch-content">
        {!online && (
          <p className="ch-message" role="status">
            Offline · Cloud transfers need a connection. Keep this tab open until your changes sync.
          </p>
        )}
        {home && (
          <section className="ch-start" aria-labelledby="ch-title">
            <h1 id="ch-title">Start a project</h1>
            <div className="ch-presets">
              {categories.map(({ id, name }) => (
                <button
                  className={'ch-preset ch-' + id}
                  key={id}
                  disabled={busy || posterBusy}
                  onClick={() => showCategory(id)}
                >
                  <span className="preset-art" aria-hidden="true">
                    {id === 'video' && <Play fill="white" />}
                    {id === 'motion' &&
                      Array.from({ length: 7 }, (_, i) => (
                        <i
                          key={i}
                          style={{ transform: 'translateX(' + (i - 3) * 10 + 'px) rotate(' + i * 8 + 'deg)' }}
                        />
                      ))}
                    {id === 'design' && 'Aa'}
                    {id === 'photo' && <img src={velocity} alt="" />}
                    {id === 'custom' && <Plus />}
                  </span>
                  <strong>{name}</strong>
                  <ArrowUpRight size={17} />
                </button>
              ))}
            </div>
          </section>
        )}
        {busy && (
          <p className="ch-message" role="status">
            {activity || 'Updating projects…'}
          </p>
        )}
        {(problem || posterError) && (
          <p className="ch-message ch-error" role="alert">
            {problem || posterError}
          </p>
        )}
        {drafts.some((d) => d.syncing) && (
          <p className="ch-message" role="status">
            Waiting for media from another device. Keep Carlo open there. These drafts will unlock here
            automatically.
          </p>
        )}
        {syncStatus && (
          <p className="ch-message" role="status">
            {syncStatus}
          </p>
        )}

        {section === 'Projects' && <DeviceStorage drafts={drafts} />}
        {section !== 'Templates' && (
          <section className="ch-recent" aria-labelledby="ch-recent">
            <div className="ch-section-heading">
              <h2 id="ch-recent">{home ? 'Recent drafts' : 'All projects'}</h2>
              <div className="ch-views">
                {account && (
                  <button
                    title="Refresh projects"
                    aria-label="Refresh projects"
                    onClick={refresh}
                    disabled={busy || posterBusy}
                  >
                    <RefreshCw size={17} />
                  </button>
                )}
                <button
                  title="Grid view"
                  aria-label="Grid view"
                  aria-pressed={layout === 'grid'}
                  onClick={() => setLayout('grid')}
                >
                  <Grid2X2 size={17} />
                </button>
                <button
                  title="List view"
                  aria-label="List view"
                  aria-pressed={layout === 'list'}
                  onClick={() => setLayout('list')}
                >
                  <List size={19} />
                </button>
              </div>
            </div>
            <div className="ch-filters">
              <label className="home-search">
                <Search size={17} />
                <input
                  type="search"
                  aria-label="Search drafts"
                  ref={find}
                  placeholder="Search projects, layers or captions"
                  title="Press / to search"
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      recent.length === 1 &&
                      !busy &&
                      !posterBusy &&
                      !recent[0].syncing
                    )
                      resume(recent[0])
                  }}
                  value={draftQuery}
                  onChange={(event) => setDraftQuery(event.target.value)}
                />
              </label>
              <select aria-label="Project type" value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="All">All types</option>
                <option>Video</option>
                <option>Motion</option>
                <option>Design &amp; photo</option>
              </select>
              <select aria-label="Filter drafts" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="All">All projects</option>
                <option>Starred</option>
                <optgroup label="Storage">
                  <option>Synced</option>
                  <option value="Local">On device</option>
                  <option value="Waiting">In progress</option>
                </optgroup>
                <optgroup label="Canvas">
                  <option>Landscape</option>
                  <option>Portrait</option>
                  <option>Square</option>
                </optgroup>
                <optgroup label="Contents">
                  <option value="Audio">Audio tracks</option>
                  <option value="Captions">Has captions</option>
                </optgroup>
              </select>
              <select aria-label="Sort drafts" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="Recent">Most recent</option>
                <option value="Name">Name A–Z</option>
                <option value="Reverse">Name Z–A</option>
                <option value="Oldest">Oldest first</option>
                <option value="Longest">Longest first</option>
                <option value="Layers">Most layers</option>
              </select>
            </div>
            {filtered && !!recent.length && (
              <div className="draft-count">
                <span role="status">
                  {recent.length} of {drafts.length} projects
                </span>
                <button className="ch-link" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            )}
            {recent.length ? (
              <div className={'ch-drafts ch-' + layout}>
                {recent.map((draft) => {
                  const { id, plan, thumbnail, updatedAt } = draft
                  const Icon = plan.design ? Image : Clapperboard
                  const sending = uploading.includes(id)
                  const Status = draft.syncing || sending ? RefreshCw : draft.cloud ? CloudCheck : Monitor
                  const state = sending
                    ? 'Uploading'
                    : draft.syncing
                      ? 'Waiting for media'
                      : draft.cloud
                        ? 'Synced'
                        : 'On device'
                  return (
                    <article key={id}>
                      <button
                        type="button"
                        className="ch-draft"
                        disabled={busy || posterBusy || draft.syncing}
                        onClick={() => resume(draft)}
                      >
                        <span className="ch-thumb">
                          {thumbnail ? (
                            <img src={thumbnail} alt="" loading="lazy" />
                          ) : !hasImportedMedia(plan) && plan.clips.some((c) => !c.hidden) ? (
                            <PagePreview plan={plan} size={480} />
                          ) : (
                            <i className={plan.design ? 'ch-placeholder still' : 'ch-placeholder'}>
                              <Icon size={32} />
                            </i>
                          )}
                          {!plan.design && <small>{runtime(plan)}</small>}
                          <span>{plan.motionGraphics ? 'Motion' : plan.design ? 'Design' : 'Video'}</span>
                        </span>
                        <span className="ch-draft-info">
                          <strong title={plan.name}>
                            {stars.includes(id) && (
                              <Star size={13} fill="currentColor" aria-label="Starred" />
                            )}{' '}
                            {plan.name}
                          </strong>
                          <small>
                            {plan.width} × {plan.height}
                            {updatedAt ? ' · ' + date.format(updatedAt) : ''}
                          </small>
                          <small className={draft.syncing ? 'ch-pending' : ''}>
                            <Status size={14} />
                            {state}
                          </small>
                        </span>
                      </button>
                      <button
                        className="ch-delete"
                        disabled={busy || posterBusy || sending || draft.syncing}
                        title="Project actions"
                        aria-label={'Actions for ' + plan.name}
                        aria-haspopup="dialog"
                        onClick={() => {
                          setItem(draft)
                          details.current?.showModal()
                        }}
                      >
                        <Ellipsis size={18} />
                      </button>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="ch-empty">
                <FolderOpen size={31} />
                <strong>{drafts.length ? 'No matching projects' : 'No drafts yet'}</strong>
                {drafts.length ? (
                  <button
                    className="ch-link"
                    onClick={() => {
                      clearFilters()
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button className="ch-link" onClick={sample} disabled={busy || posterBusy}>
                    Open sample <ArrowRight size={16} />
                  </button>
                )}
              </div>
            )}
          </section>
        )}
        {section !== 'Projects' && (
          <section className="ch-gallery">
            <div className="ch-section-heading">
              <h2>{home ? 'Start from a template' : 'Templates'}</h2>
              {!!drafts.length || !home ? (
                <button className="ch-link" onClick={sample} disabled={busy || posterBusy}>
                  <Play size={15} /> Open sample
                </button>
              ) : null}
            </div>
            <div className="ch-templates">
              <button disabled={busy || posterBusy} onClick={() => void startPoster()}>
                <span className="ch-poster">
                  <img src={velocity} alt="" />
                  <b>Velocity</b>
                </span>
                <strong>{posterBusy ? 'Opening…' : 'Velocity'}</strong>
                <small>1080 × 1350</small>
              </button>
              {gallery.map((plan, i) => (
                <button
                  key={plan.name}
                  disabled={busy || posterBusy}
                  onClick={() => create(designPlan(templates[i].id, ''))}
                >
                  <span style={{ background: plan.background }}>
                    <PagePreview plan={plan} size={520} />
                  </span>
                  <strong>{plan.name}</strong>
                  <small>
                    {plan.width} × {plan.height}
                  </small>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <dialog
        className="ch-dialog draft-sheet"
        ref={details}
        aria-labelledby="draft-name"
        onClose={() => setItem(undefined)}
      >
        {item && (
          <>
            <div className="ch-dialog-heading">
              <h2 id="draft-name">{item.plan.name}</h2>
              <button
                className="ch-quiet ch-icon"
                aria-label="Close"
                onClick={() => details.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <p>
              {item.plan.width} × {item.plan.height} ·{' '}
              {item.plan.design
                ? (item.plan.pages?.length ?? 1) + ' pages'
                : runtime(item.plan) +
                  ' · ' +
                  (item.plan.rate.num / item.plan.rate.den).toFixed(2) +
                  ' fps'}{' '}
              · {item.plan.clips.length} layers
            </p>
            <p>{item.updatedAt ? 'Edited ' + new Date(item.updatedAt).toLocaleString() : ''}</p>
            <button
              onClick={() => {
                star((ids) =>
                  ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id],
                )
                details.current?.close()
              }}
            >
              <Star size={18} />
              {stars.includes(item.id) ? 'Remove star' : 'Star on this device'}
            </button>
            <button
              onClick={() => {
                details.current?.close()
                task(item, 'copy')
              }}
            >
              <Copy size={18} />
              Make a copy
            </button>
            <button
              onClick={() => {
                details.current?.close()
                task(item, 'backup')
              }}
            >
              <Download size={18} />
              Download backup
            </button>
            <button
              className="danger"
              onClick={() => {
                details.current?.close()
                setDeleting(item)
                confirmDelete.current?.showModal()
              }}
            >
              <Trash2 size={18} />
              Delete project
            </button>
          </>
        )}
      </dialog>
      <dialog
        className="ch-dialog"
        ref={confirmDelete}
        aria-labelledby="delete-title"
        onClose={() => setDeleting(undefined)}
      >
        <h2 id="delete-title">Delete “{deleting?.plan.name}”?</h2>
        <p>
          This will remove the project from{' '}
          {account && deleting?.id !== 'sample' ? 'your account on all devices' : 'this browser'}.
        </p>
        <div className="ch-confirm">
          <button className="ch-quiet" onClick={() => confirmDelete.current?.close()}>
            Cancel
          </button>
          <button
            className="ch-primary"
            disabled={busy || posterBusy}
            onClick={() => {
              if (deleting) remove(deleting)
              confirmDelete.current?.close()
            }}
          >
            Delete project
          </button>
        </div>
      </dialog>

      <dialog
        ref={dialog}
        onCancel={(e) => {
          if (posterBusy) e.preventDefault()
        }}
        className="ch-dialog"
        aria-labelledby="ch-dialog-title"
      >
        <form
          key={category}
          onSubmit={async (event) => {
            event.preventDefault()
            if (posterBusy || busy) return
            const data = new FormData(event.currentTarget)
            const name = String(data.get('name') ?? '').trim()
            try {
              const size = sizes[preset]
              const motion = category === 'motion' || data.get('mode') === 'motion'
              let plan =
                category === 'design'
                  ? preset === 0
                    ? newCanvas(name, 1080, 1080, true, 30)
                    : designPlan(templates[preset - 1].id, name)
                  : newCanvas(
                      name,
                      category === 'custom' ? Number(data.get('width')) : size.width,
                      category === 'custom' ? Number(data.get('height')) : size.height,
                      category === 'photo' || data.get('mode') === 'design',
                      Number(data.get('fps') ?? 30),
                      motion
                        ? {
                            seconds: Number(data.get('motionSeconds') ?? 5),
                            animatedTitle: data.get('motionStarter') !== 'blank',
                          }
                        : undefined,
                    )
              const file = data.get('source')
              if (file instanceof File && file.size) {
                setPosterBusy(true)
                try {
                  const imported = await ingest(file, (kind) => {
                    if (kind !== (category === 'photo' ? 'image' : 'video'))
                      throw Error('Choose a supported ' + category + ' file.')
                  })
                  const frames =
                    imported.kind === 'video'
                      ? Math.max(1, Math.floor((imported.seconds * plan.rate.num) / plan.rate.den))
                      : 1
                  plan = parsePlan({
                    ...plan,
                    name:
                      name ||
                      file.name
                        .replace(/\.[^.]+$/, '')
                        .trim()
                        .slice(0, 150) ||
                      plan.name,
                    clips: [
                      {
                        id: category === 'photo' ? 'Photo' : 'Video',
                        kind: imported.kind,
                        src: imported.src,
                        frames,
                        start: 0,
                        fit: data.get('fill') ? 'cover' : 'contain',
                      },
                    ],
                  })
                } catch {
                  setCreateError(
                    'Carlo could not open this file. Try a different ' +
                      category +
                      ' or start with a blank project.',
                  )
                  return
                } finally {
                  setPosterBusy(false)
                }
              }
              if (data.has('background') && data.get('customBackground'))
                plan.background = String(data.get('background'))
              if (plan.design && data.get('transparent')) plan.transparent = true
              if (!plan.design && !motion && plan.clips[0]?.id === 'Blank canvas' && data.get('seconds'))
                plan.clips[0].frames = Number(data.get('seconds')) * plan.rate.num
              dialog.current?.close()
              create(parsePlan(plan))
            } catch {
              setCreateError('Check the project name and use even dimensions from 2 to 8192 pixels.')
            }
          }}
        >
          <div className="ch-dialog-heading">
            <h2 id="ch-dialog-title">
              {category === 'custom' ? 'Custom size' : 'New ' + kind.name.toLowerCase()}
            </h2>
            <button
              className="ch-quiet ch-icon"
              type="button"
              aria-label="Close"
              disabled={posterBusy}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <label className="ch-field">
            Project name
            <input name="name" maxLength={180} placeholder="Untitled" autoComplete="off" />
          </label>
          {(category === 'photo' || category === 'video') && (
            <label className="ch-field ch-source">
              {category === 'photo' ? 'Start with a photo' : 'Start with a video'} (optional)
              <input
                type="file"
                name="source"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0]
                  labelFile(file ? file.name + ' · ' + (file.size / 1048576).toFixed(1) + ' MB' : '')
                }}
                disabled={posterBusy}
                accept={category === 'photo' ? 'image/*' : 'video/*'}
              />
            </label>
          )}
          {fileLabel && (
            <label className="home-check">
              <input name="fill" type="checkbox" />
              Fill canvas and crop edges · {fileLabel}
            </label>
          )}
          {category === 'custom' ? (
            <div className="ch-fields">
              <label className="ch-field">
                Width (px)
                <input
                  type="number"
                  name="width"
                  min={2}
                  max={8192}
                  step={2}
                  value={dims[0] || ''}
                  onChange={(e) => {
                    const next = [...dims]
                    next[0] = Number(e.target.value)
                    if (ratio) next[1] = Math.max(2, Math.round(Number(e.target.value) / ratio / 2) * 2)
                    sizeCanvas(next)
                  }}
                  required
                />
              </label>
              <label className="ch-field">
                Height (px)
                <input
                  type="number"
                  name="height"
                  min={2}
                  max={8192}
                  step={2}
                  value={dims[1] || ''}
                  onChange={(e) => {
                    const next = [...dims]
                    next[1] = Number(e.target.value)
                    if (ratio) next[0] = Math.max(2, Math.round((Number(e.target.value) * ratio) / 2) * 2)
                    sizeCanvas(next)
                  }}
                  required
                />
              </label>
              <button
                type="button"
                className="ch-link"
                onClick={() => {
                  sizeCanvas([dims[1], dims[0]])
                  if (ratio) lockRatio(1 / ratio)
                }}
              >
                Swap sides
              </button>
              <label className="home-check">
                <input
                  type="checkbox"
                  checked={!!ratio}
                  disabled={!dims[0] || !dims[1]}
                  onChange={(e) => lockRatio(e.target.checked ? dims[0] / dims[1] : undefined)}
                />
                Lock ratio
              </label>
              <label className="ch-field">
                Editor
                <select name="mode" value={customMode} onChange={(e) => mode(e.target.value)}>
                  <option value="video">Video</option>
                  <option value="design">Design</option>
                  <option value="motion">Motion Graphics</option>
                </select>
              </label>
            </div>
          ) : (
            <fieldset className="ch-options">
              <legend>{category === 'design' ? 'Starting point' : 'Canvas size'}</legend>
              <div>
                {(category === 'design'
                  ? [{ name: 'Blank square', width: 1080, height: 1080 }, ...templates]
                  : sizes
                ).map((option, index) => (
                  <label key={option.name} className="ch-option">
                    <input
                      type="radio"
                      name="preset"
                      checked={index === preset}
                      onChange={() => setPreset(index)}
                    />
                    <span>
                      <strong>{option.name}</strong>
                      <small>
                        {option.width} × {option.height}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {(category === 'motion' || (category === 'custom' && customMode === 'motion')) && (
            <div className="ch-motion-fields">
              <label className="ch-field">
                Start with
                <select name="motionStarter">
                  <option value="title">Animated title</option>
                  <option value="blank">Blank timeline</option>
                </select>
              </label>
              <label className="ch-field">
                Duration (seconds)
                <input
                  type="number"
                  name="motionSeconds"
                  min={1}
                  max={120}
                  step={1}
                  defaultValue={5}
                  required
                />
              </label>
            </div>
          )}
          {(category === 'video' ||
            category === 'motion' ||
            (category === 'custom' && customMode !== 'design')) && (
            <label className="ch-field">
              Frame rate
              <select name="fps" defaultValue={30}>
                {[12, 15, 24, 25, 30, 48, 50, 60, 120].map((fps) => (
                  <option key={fps} value={fps}>
                    {fps} fps
                  </option>
                ))}
              </select>
            </label>
          )}
          <details className="new-options">
            <summary>Canvas options</summary>
            <label className="home-check">
              <input name="customBackground" type="checkbox" />
              Set background
              <input
                type="color"
                aria-label="Starting background"
                name="background"
                defaultValue={category === 'design' || category === 'photo' ? '#ffffff' : '#101014'}
                onChange={(e) => {
                  const check = e.target.form?.elements.namedItem('customBackground')
                  if (check instanceof HTMLInputElement) check.checked = true
                }}
              />
            </label>
            {(['design', 'photo'].includes(category) ||
              (category === 'custom' && customMode === 'design')) && (
              <label className="home-check">
                <input name="transparent" type="checkbox" />
                Transparent design background
              </label>
            )}
            {(category === 'video' || (category === 'custom' && customMode === 'video')) && !fileLabel && (
              <label className="ch-field">
                Blank video duration (seconds)
                <input type="number" min="1" max="3600" step="1" defaultValue="3" name="seconds" />
              </label>
            )}
          </details>
          {createError && (
            <p className="ch-message ch-error" role="alert">
              {createError}
            </p>
          )}
          <button className="ch-primary" disabled={busy || posterBusy} type="submit">
            {posterBusy ? 'Importing…' : 'Create project'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </dialog>
    </main>
  )
}
