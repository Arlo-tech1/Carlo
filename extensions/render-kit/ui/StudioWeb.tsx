import { resizedCopy } from './variants.ts'
import { templates, designPlan } from './design.ts'
import { useState, useEffect, useRef } from 'react'
import { backup, restore, demo, projects, releaseFiles, saveDraft, revisions } from './browserStorage.ts'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import { Panel } from './Panel.tsx'
import { X, FolderOpen, Plus } from 'lucide-react'
import { IconButton } from './Controls.tsx'
export function StudioWeb({ account }: { account?: { email: string; signOut: () => void } } = {}) {
  const [active, open] = useState<{ id: string; plan: Plan }>()
  const [list, update] = useState<{ id: string; plan: Plan }[]>([])
  const [problem, report] = useState('')
  const [history, setHistory] = useState<Awaited<ReturnType<typeof revisions>>>([])
  const [variant, setVariant] = useState('1080x1920')
  const [storage, setStorage] = useState('')
  const selected = useRef<Plan>(demo)
  const picker = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function transfer(action: () => Promise<void>) {
    setBusy(true)
    report('')
    try {
      await action()
    } catch (e) {
      report(e instanceof Error ? e.message : 'Transfer failed. Check browser storage.')
    } finally {
      setBusy(false)
    }
  }
  const dialog = useRef<HTMLDialogElement>(null)
  async function load() {
    try {
      const rows = await projects()
      update(rows)
      return rows
    } catch {
      report('Browser storage is unavailable. Enable site data to import and save media.')
      return []
    }
  }
  useEffect(() => {
    void load().then((rows) =>
      open(
        rows.find((v) => v.id === (localStorage.getItem('arlo-last') || 'sample')) ?? {
          id: 'sample',
          plan: demo,
        },
      ),
    )
  }, [])
  async function launch(id: string, plan: Plan) {
    try {
      await saveDraft(id, plan)
      localStorage.setItem('arlo-last', id)
      dialog.current?.close()
      releaseFiles()
      open({ id, plan })
    } catch (e) {
      report(String(e))
    }
  }
  if (!active) return <p className="boot">Opening Arlo Studio…</p>
  return (
    <>
      <Panel
        key={active.id}
        initial={active.plan}
        account={account}
        projectId={active.id}
        manage={(p) => {
          selected.current = p
          report('')
          void load()
          setHistory([])
          void revisions(active.id)
            .then(setHistory)
            .catch(() => report('Could not read recovery copies.'))
          void navigator.storage
            ?.estimate?.()
            .then(({ usage, quota }) => {
              if (usage !== undefined && quota)
                setStorage(
                  Math.ceil(usage / 1048576) +
                    ' MB used of about ' +
                    (quota / 1073741824).toFixed(1) +
                    ' GB for this site.',
                )
            })
            .catch(() => {})
          dialog.current?.showModal()
        }}
      />
      <dialog ref={dialog} className="arlo project-dialog">
        <div className="ar-row">
          <h3>Projects on this device</h3>
          <span className="ar-push" />
          <IconButton label="Close projects" click={() => dialog.current?.close()}>
            <X />
          </IconButton>
        </div>
        <small>
          Media stays in this browser. Keep your originals and download your finished work before clearing
          site data.
        </small>
        <div className="ar-row backup-buttons">
          <button
            disabled={busy}
            onClick={() => void transfer(() => backup(selected.current, active.id))}
          >
            Back up project
          </button>
          <button disabled={busy} onClick={() => picker.current?.click()}>
            Restore backup
          </button>
          <input
            hidden
            type="file"
            ref={picker}
            accept=".arlo"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file)
                void transfer(async () => {
                  const project = await restore(file)
                  await launch(project.id, project.plan)
                })
            }}
          />
        </div>
        <small>Backups include imported media. Restore opens a separate copy.</small>
        {storage && <small>{storage}</small>}
        {!!history.length && (
          <details className="tool-options">
            <summary>Recover an earlier edit</summary>
            <small>
              Open a separate project from before a saved change. Times show when each copy was kept.
            </small>
            {history.map(({ time, plan }) => (
              <button
                key={time}
                onClick={() =>
                  void launch(crypto.randomUUID(), {
                    ...plan,
                    name: plan.name.slice(0, 180) + ' (recovered)',
                  })
                }
              >
                {new Date(time).toLocaleString()} · {plan.name}
              </button>
            ))}
          </details>
        )}
        <details className="tool-options">
          <summary>Duplicate in another size</summary>
          <small>
            Copies this project. Text and shapes keep their relative spacing. Pictures and videos refit to
            the new canvas.
          </small>
          <div className="ar-row">
            <select
              aria-label="Copy dimensions"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
            >
              {['1920x1080', '1080x1920', '1080x1350', '1080x1080'].map((s) => (
                <option key={s} value={s}>
                  {s.replace('x', ' × ')}
                </option>
              ))}
            </select>
            <button
              disabled={busy}
              onClick={() =>
                void transfer(async () => {
                  const [width, height] = variant.split('x').map(Number)
                  await launch(crypto.randomUUID(), resizedCopy(selected.current, width, height))
                })
              }
            >
              Create resized copy
            </button>
          </div>
        </details>
        <details className="tool-options templates">
          <summary>Start from a design template</summary>
          <div className="template-list">
            {templates.map((t) => (
              <button
                key={t.id}
                style={{ background: t.background, color: t.ink }}
                onClick={() => void launch(crypto.randomUUID(), designPlan(t.id, ''))}
              >
                <i style={{ background: t.accent }} />
                {t.name}
                <span>
                  {t.width} × {t.height}
                </span>
              </button>
            ))}
          </div>
        </details>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const name = String(data.get('title')).trim() || 'Untitled'
            const size = String(data.get('size'))
            const rate = Number(data.get('fps'))
            const plan = parsePlan({
              schema: 'arlo.render/1',
              name,
              width: size === 'wide' ? 1920 : 1080,
              height: size === 'tall' ? 1920 : size === 'post' ? 1350 : 1080,
              rate: { num: rate, den: 1 },
              clips: [
                {
                  id: 'Starter title',
                  kind: 'text',
                  start: 0,
                  text: name,
                  frames: rate * 3,
                  animation: 'rise',
                  intro: 12,
                },
              ],
            })
            void launch(crypto.randomUUID(), plan)
          }}
        >
          <label className="ar-field">
            Project name
            <input name="title" autoComplete="off" maxLength={180} placeholder="Untitled" />
          </label>
          <div className="ar-row">
            <select aria-label="Canvas shape" name="size">
              <option value="wide">16:9 · Landscape</option>
              <option value="tall">9:16 · Portrait</option>
              <option value="post">4:5 · Social post</option>
              <option value="square">1:1 · Square</option>
            </select>
            <select aria-label="Frame rate" name="fps" defaultValue={30}>
              {[24, 25, 30, 60].map((n) => (
                <option value={n} key={n}>
                  {n} fps
                </option>
              ))}
            </select>
          </div>
          <button className="ar-primary">
            <Plus /> Create project
          </button>
        </form>
        {problem && <small role="alert">{problem}</small>}
        <div className="project-list">
          {[
            ...(list.some((row) => row.id === 'sample') ? [] : [{ id: 'sample', plan: demo }]),
            ...list,
          ].map(({ id, plan }) => (
            <button
              key={id}
              onClick={() => (id === active.id ? dialog.current?.close() : void launch(id, plan))}
            >
              <FolderOpen />
              <b>{plan.name}</b>
              <span className="ar-push" />
              <small>{id === active.id ? 'Open' : plan.width + ' × ' + plan.height}</small>
            </button>
          ))}
        </div>
        <button className="ar-link" onClick={() => void launch(crypto.randomUUID(), demo)}>
          Open a fresh copy of Afterglow
        </button>
      </dialog>
    </>
  )
}
