import { useRef, useState } from 'react'
import {
  ArrowRight,
  Clapperboard,
  Diamond,
  Image,
  Layers,
  LogOut,
  Maximize,
  Upload,
  X,
  Search,
} from 'lucide-react'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import type { Draft } from './browserStorage.ts'
import { designPlan, templates } from './design.ts'
import './project-home.css'

const categories = [
  { id: 'video', name: 'Video', detail: 'Landscape, vertical, square', icon: Clapperboard },
  { id: 'motion', name: 'Motion Graphics', detail: 'Animate text and layers', icon: Diamond },
  { id: 'design', name: 'Design', detail: 'Posts, stories, covers', icon: Layers },
  { id: 'photo', name: 'Photo', detail: 'A still image canvas', icon: Image },
  { id: 'custom', name: 'Custom size', detail: 'Set your own dimensions', icon: Maximize },
] as const
type Category = (typeof categories)[number]['id']
const sizes = [
  { name: 'Landscape', width: 1920, height: 1080 },
  { name: 'Vertical', width: 1080, height: 1920 },
  { name: 'Square', width: 1080, height: 1080 },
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
    name:
      name.trim() || (motion ? 'Untitled motion graphic' : design ? 'Untitled design' : 'Untitled video'),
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
  lastId: string | null
  busy: boolean
  problem: string
  syncStatus?: string
  account?: { signOut: () => void }
  create: (plan: Plan) => void
  remove: (draft: Draft) => void
  resume: (draft: Draft) => void
  restore: (file: File) => void
  sample: () => void
}

export function ProjectHome({
  drafts,
  lastId,
  busy,
  problem,
  syncStatus,
  account,
  create,
  remove,
  resume,
  restore,
  sample,
}: Props) {
  const [category, setCategory] = useState<Category>('video')
  const [preset, setPreset] = useState(0)
  const [draftQuery, setDraftQuery] = useState('')
  const [createError, setCreateError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const last = drafts.find((draft) => draft.id === lastId)
  const recent = (last ? [last, ...drafts.filter((draft) => draft.id !== last.id)] : drafts).filter(
    (draft) => draft.plan.name.toLowerCase().includes(draftQuery.toLowerCase()),
  )
  const kind = categories.find(({ id }) => id === category)!
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

  function showCategory(id: Category) {
    setCategory(id)
    setPreset(0)
    setCreateError('')
    dialog.current?.showModal()
  }

  return (
    <main className="carlo-home">
      <header className="ch-header">
        <div className="ch-brand">
          <span aria-hidden="true">C</span> Carlo
        </div>
        <div className="ch-header-actions">
          <button
            className="ch-quiet"
            disabled={busy}
            type="button"
            onClick={() => picker.current?.click()}
          >
            <Upload size={17} aria-hidden="true" /> Restore backup
          </button>
          {account && (
            <button
              className="ch-quiet ch-icon"
              disabled={busy}
              type="button"
              aria-label="Sign out"
              onClick={account.signOut}
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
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
        <section className="ch-start" aria-labelledby="ch-title">
          <h1 id="ch-title">Start a project</h1>
          <div className="ch-presets">
            {categories.map(({ id, name, detail, icon: Icon }) => (
              <button
                className="ch-preset"
                key={id}
                disabled={busy}
                type="button"
                onClick={() => showCategory(id)}
              >
                <span className={'ch-symbol ch-' + id}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <strong>{name}</strong>
                <small>{detail}</small>
              </button>
            ))}
          </div>
        </section>
        {busy && (
          <p className="ch-message" role="status">
            Opening project…
          </p>
        )}
        {problem && (
          <p className="ch-message ch-error" role="alert">
            {problem}
          </p>
        )}
        {syncStatus && (
          <p className="ch-message" role="status">
            {syncStatus}
          </p>
        )}

        <section className="ch-recent" aria-labelledby="ch-recent">
          <div className="ch-section-heading">
            <h2 id="ch-recent">Recent drafts</h2>
            <button className="ch-link" disabled={busy} type="button" onClick={sample}>
              Open sample <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <label className="home-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search drafts"
              placeholder="Search drafts"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
            />
          </label>
          {recent.length ? (
            <div className="ch-drafts">
              {recent.map((draft) => {
                const { id, plan, thumbnail, updatedAt } = draft
                const Icon = plan.design ? Image : Clapperboard
                return (
                  <div key={id} style={{ display: "grid", gap: 4, minWidth: 0 }}>
                  <button
                    type="button"
                    className="ch-draft"
                    disabled={busy || draft.syncing}
                    onClick={() => resume(draft)}
                  >
                    <span className="ch-thumb">
                      {thumbnail ? (
                        <img src={thumbnail} alt="" loading="lazy" />
                      ) : (
                        <Icon size={30} aria-hidden="true" />
                      )}
                    </span>
                    <span className="ch-draft-info">
                      <strong>{plan.name}</strong>
                      <small>
                        {plan.width} × {plan.height}
                        {updatedAt ? ' · ' + date.format(updatedAt) : ''}
                        {draft.syncing ? ' · Syncing from another device' : ''}
                      </small>
                    </span>
                  </button>
                  <button type="button" className="ch-quiet" disabled={busy}
                    aria-label={'Delete ' + plan.name}
                    onClick={() => {
                      const scope = account && id !== 'sample' ? 'your account on all devices' : 'this device'
                      if (window.confirm('Delete “' + plan.name + '” from ' + scope + '?')) remove(draft)
                    }}>Delete</button>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="ch-empty">
              {draftQuery
                ? 'No drafts match your search.'
                : 'Your saved drafts will appear here on this device.'}
            </p>
          )}
        </section>
      </div>

      <dialog ref={dialog} className="ch-dialog" aria-labelledby="ch-dialog-title">
        <form
          key={category}
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const name = String(data.get('name') ?? '').trim()
            try {
              const size = sizes[preset]
              const motion = category === 'motion' || data.get('mode') === 'motion'
              const plan =
                category === 'design'
                  ? designPlan(templates[preset].id, name)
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
              dialog.current?.close()
              create(plan)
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
              onClick={() => dialog.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <label className="ch-field">
            Project name
            <input name="name" maxLength={180} placeholder="Untitled" autoComplete="off" />
          </label>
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
                  defaultValue={1920}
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
                  defaultValue={1080}
                  required
                />
              </label>
              <label className="ch-field">
                Editor
                <select name="mode">
                  <option value="video">Video</option>
                  <option value="design">Design</option>
                  <option value="motion">Motion Graphics</option>
                </select>
              </label>
            </div>
          ) : (
            <fieldset className="ch-options">
              <legend>{category === 'design' ? 'Template' : 'Canvas size'}</legend>
              <div>
                {(category === 'design' ? templates : sizes).map((option, index) => (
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
          {category === 'motion' && (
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
          {(category === 'video' || category === 'motion' || category === 'custom') && (
            <label className="ch-field">
              Frame rate
              <select name="fps" defaultValue={30}>
                {[24, 25, 30, 60].map((fps) => (
                  <option key={fps} value={fps}>
                    {fps} fps
                  </option>
                ))}
              </select>
            </label>
          )}
          {createError && (
            <p className="ch-message ch-error" role="alert">
              {createError}
            </p>
          )}
          <button className="ch-primary" disabled={busy} type="submit">
            Create project <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </dialog>
    </main>
  )
}
