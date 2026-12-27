import { syncPages } from './pages.ts'
import { resizedCopy } from './variants.ts'
import { templates, designPlan } from './design.ts'
import { useState, useEffect, useRef } from 'react'
import {
  backup,
  restore,
  demo,
  projects,
  releaseFiles,
  saveDraft,
  saveDraftThumbnail,
  revisions,
  cloudProjects,
  deleteProject,
  removeDeviceDraft,
  prepareCloudDraft,
  hydrateCloudDraft,
  syncCloudDraft,
} from './browserStorage.ts'
import type { Draft } from './browserStorage.ts'
import { ProjectHome } from './ProjectHome.tsx'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import { Panel } from './Panel.tsx'
import { Brand } from './Brand.tsx'
import { X, FolderOpen, Plus, Download, Upload } from 'lucide-react'
import { IconButton } from './Controls.tsx'
export function StudioWeb({ account }: { account?: { email: string; signOut: () => void } } = {}) {
  const [active, open] = useState<{ id: string; plan: Plan; synced?: boolean }>()
  const [list, update] = useState<Draft[]>([])
  const [problem, report] = useState('')
  const [syncStatus, setSyncStatus] = useState('')
  const [history, setHistory] = useState<Awaited<ReturnType<typeof revisions>>>([])
  const [variant, setVariant] = useState('1080x1920')
  const [storage, setStorage] = useState('')
  const selected = useRef<Plan>(demo)
  const picker = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [activity, setActivity] = useState('')
  const [uploading, setUploading] = useState<string[]>([])
  const sending = useRef(new Set<string>())
  async function transfer(action: () => Promise<void>) {
    setBusy(true)
    setActivity('')
    report('')
    try {
      await action()
    } catch (e) {
      report(e instanceof Error ? e.message : 'Transfer failed. Check browser storage.')
    } finally {
      setBusy(false)
      setActivity('')
    }
  }
  const [projectsOpen, showProjects] = useState(false)
  const screen = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!projectsOpen) return
    screen.current?.querySelector('button')?.focus()
    return () =>
      document.querySelector<HTMLButtonElement>('.workspace-header [aria-controls="workspace-more"]')?.focus()
  }, [projectsOpen])
  async function load() {
    try {
      let local = await projects()
      if (!account) {
        update(local)
        return local
      }
      try {
        const { drafts: cloud, deleted } = await cloudProjects()
        await Promise.all(
          local.filter((draft) => deleted.has(draft.id)).map((draft) => removeDeviceDraft(draft.id)),
        )
        local = local.filter((draft) => !deleted.has(draft.id))
        const cloudById = new Map(cloud.map((row) => [row.id, row]))
        const merged = new Map(cloudById)
        const resumesUpload = (draft: Draft, remote?: Draft) =>
          remote?.syncing && JSON.stringify(parsePlan(syncPages(draft.plan))) === JSON.stringify(remote.plan)
        const pending = local.filter((draft) => {
          const remote = cloudById.get(draft.id)
          return (
            !sending.current.has(draft.id) &&
            draft.id !== 'sample' &&
            (!remote || resumesUpload(draft, remote) || (draft.updatedAt ?? 0) > (remote.updatedAt ?? 0))
          )
        })
        for (const draft of local) {
          let remote = merged.get(draft.id)
          if (
            draft.id !== 'sample' &&
            (!remote || resumesUpload(draft, remote) || (draft.updatedAt ?? 0) > (remote.updatedAt ?? 0))
          )
            remote = draft
          if (remote?.cloud && draft.id === remote.id) {
            remote = { ...remote, thumbnail: draft.thumbnail }
          }
          merged.set(draft.id, remote ?? draft)
        }
        const rows = [...merged.values()].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        update(rows)
        if (pending.length) {
          for (const draft of pending) sending.current.add(draft.id)
          setUploading([...sending.current])
          setSyncStatus('Syncing drafts. Keep Carlo open on this device.')
          void (async () => {
            let completed = 0
            let failed = 0
            await Promise.all(pending.map((draft) => prepareCloudDraft(draft.id, draft.plan).catch(() => {})))
            for (const draft of pending) {
              try {
                await syncCloudDraft(draft.id, draft.plan, (file, total) =>
                  setSyncStatus(
                    'Uploading ' +
                      draft.plan.name +
                      ' · File ' +
                      file +
                      ' of ' +
                      total +
                      '. Keep Carlo open.',
                  ),
                )
                update((rows) =>
                  rows.map((row) =>
                    row.id === draft.id && row.plan === draft.plan
                      ? { ...row, cloud: true, syncing: false }
                      : row,
                  ),
                )
                completed++
              } catch {
                failed++
              } finally {
                sending.current.delete(draft.id)
                setUploading([...sending.current])
              }
              setSyncStatus(`Synced ${completed} of ${pending.length} drafts…`)
            }
            setSyncStatus(
              failed
                ? `${completed} of ${pending.length} drafts synced. Keep Carlo open and check imported files.`
                : `All ${completed} drafts are synced to your account.`,
            )
          })()
        } else if (!sending.current.size) {
          setSyncStatus('')
        }
        return rows
      } catch (error) {
        report(
          'Cloud drafts could not load. Local drafts are still available. ' +
            (error instanceof Error ? error.message : ''),
        )
        update(local)
        return local
      }
    } catch {
      report('Browser storage is unavailable. Enable site data to import and save media.')
      return []
    }
  }
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const currentId = window.history.state?.carloProject
    void load().then((rows) => {
      const previous = rows.find((row) => row.id === currentId)
      if (previous && !previous.syncing) void resumeDraft(previous)
      if (!previous && currentId === 'sample') open({ id: 'sample', plan: demo })
      setLoading(false)
    })
  }, [])
  useEffect(() => {
    const failed = (event: Event) => {
      const message = (event as CustomEvent<string>).detail
      report(message || 'Cloud sync failed. Your local draft is still saved.')
    }
    window.addEventListener('arlo-cloud-error', failed)
    return () => window.removeEventListener('arlo-cloud-error', failed)
  }, [])
  // Poll only while another device is sending media. A status refresh never
  // runs the local migration or starts uploads of its own.
  useEffect(() => {
    if (!account || busy || (active && !projectsOpen) || !list.some((d) => d.syncing)) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function checkReady() {
      if (document.visibilityState === 'visible') {
        try {
          const { drafts } = await cloudProjects()
          if (stopped) return
          const ready = new Map(drafts.filter((d) => !d.syncing).map((d) => [d.id, d]))
          if (list.some((d) => d.syncing && ready.has(d.id)))
            update((rows) => rows.map((row) => (row.syncing ? (ready.get(row.id) ?? row) : row)))
        } catch {
          // A failed status check leaves the last known state and local drafts in view.
        }
      }
      if (!stopped) timer = setTimeout(checkReady, 20000)
    }
    timer = setTimeout(checkReady, 12000)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [account, active, projectsOpen, busy, list])
  function enter(id: string, plan: Plan, synced = false) {
    window.history.replaceState({ ...window.history.state, carloProject: id }, '')
    localStorage.setItem('arlo-last', id)
    showProjects(false)
    releaseFiles()
    open({ id, plan, synced })
  }
  async function resumeDraft(draft: Draft) {
    await transfer(async () => {
      if (draft.syncing) throw Error('Keep Carlo open on the device uploading this project.')
      if (draft.cloud) {
        setActivity('Opening ' + draft.plan.name + '…')
        await hydrateCloudDraft(draft, (file, total) =>
          setActivity('Opening ' + draft.plan.name + ' · File ' + file + ' of ' + total),
        )
      }
      enter(draft.id, draft.plan, draft.cloud)
    })
  }
  async function launch(id: string, plan: Plan) {
    await transfer(async () => {
      setActivity('Creating ' + plan.name + '…')
      const synced = await saveDraft(id, plan, {
        progress: (file, total) => setActivity('Uploading ' + plan.name + ' · File ' + file + ' of ' + total),
      })
      enter(id, plan, synced)
    })
  }
  function restoreFile(file: File) {
    void transfer(async () => {
      setActivity('Restoring backup…')
      const project = await restore(file)
      let synced = false
      if (account) {
        try {
          await syncCloudDraft(project.id, project.plan, (file, total) =>
            setActivity('Restoring · File ' + file + ' of ' + total),
          )
          synced = true
        } catch (error) {
          report(
            'Restored on this device, but cloud sync failed. ' +
              (error instanceof Error ? error.message : ''),
          )
        }
      }
      enter(project.id, project.plan, synced)
    })
  }
  async function home(thumbnail?: string) {
    if (!active) return
    await transfer(async () => {
      if (thumbnail) await saveDraftThumbnail(active.id, thumbnail).catch(() => undefined)
      window.history.replaceState({ ...window.history.state, carloProject: null }, '')
      open(undefined)
      await load()
    })
  }
  if (loading) return <p className="boot">Opening Carlo…</p>
  if (!active)
    return (
      <ProjectHome
        drafts={list}
        activity={activity}
        uploading={uploading}
        refresh={() =>
          void transfer(async () => {
            await load()
          })
        }
        lastId={localStorage.getItem('arlo-last')}
        busy={busy}
        problem={problem}
        account={account}
        syncStatus={syncStatus}
        task={(draft, action) =>
          void transfer(async () => {
            if (draft.syncing || sending.current.has(draft.id))
              throw Error('Wait for the media to finish syncing.')
            if (draft.cloud)
              await hydrateCloudDraft(draft, (i, total) => setActivity('Opening file ' + i + ' of ' + total))
            if (action === 'backup') {
              setActivity('Preparing backup…')
              await backup(draft.plan, draft.id)
            } else {
              const name = draft.plan.name.slice(0, 170) + ' copy'
              let copy = name
              let index = 2
              while (list.some((d) => d.plan.name === copy)) copy = name + ' ' + index++
              const plan = parsePlan({ ...draft.plan, name: copy })
              const id = crypto.randomUUID()
              setActivity('Making a copy…')
              const uploaded = await saveDraft(id, plan, {
                progress: (i, n) => setActivity('Copying file ' + i + ' of ' + n),
              })
              enter(id, plan, uploaded)
            }
          })
        }
        remove={(draft) =>
          void transfer(async () => {
            await deleteProject(draft, !!account)
            update((rows) => rows.filter((row) => row.id !== draft.id))
          })
        }
        create={(plan) => void launch(crypto.randomUUID(), plan)}
        resume={(draft) => void resumeDraft(draft)}
        restore={restoreFile}
        sample={() => enter('sample', list.find((row) => row.id === 'sample')?.plan ?? demo)}
      />
    )
  return (
    <>
      <div hidden={projectsOpen}>
        <Panel
          create={(plan) => void launch(crypto.randomUUID(), plan)}
          key={active.id}
          initial={active.plan}
          synced={active.synced}
          account={account}
          projectId={active.id}
          home={(thumbnail) => void home(thumbnail)}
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
            showProjects(true)
          }}
        />
      </div>
      {projectsOpen && (
        <section
          ref={screen}
          className="arlo project-dialog project-screen"
          aria-label="Manage projects"
          onKeyDown={(event) => {
            if (event.key === 'Escape') showProjects(false)
          }}
        >
          <div className="ar-row manager-header">
            <Brand />
            <span className="ar-push" />
            <IconButton label="Close projects" click={() => showProjects(false)}>
              <X />
            </IconButton>
          </div>
          <div className="manager-heading">
            <h2>Manage projects</h2>
            <p>
              {selected.current.name} · {selected.current.width} × {selected.current.height}
            </p>
          </div>
          <div className="ar-row backup-buttons">
            <button disabled={busy} onClick={() => void transfer(() => backup(selected.current, active.id))}>
              <Download /> Back up project
            </button>
            <button disabled={busy} onClick={() => picker.current?.click()}>
              <Upload /> Restore backup
            </button>
            <input
              hidden
              type="file"
              ref={picker}
              accept=".arlo"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) restoreFile(file)
              }}
            />
          </div>
          <small>Backups include your media. Restoring one creates a separate copy.</small>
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
                onClick={() => {
                  const [width, height] = variant.split('x').map(Number)
                  void launch(crypto.randomUUID(), resizedCopy(selected.current, width, height))
                }}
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
          <details className="tool-options">
            <summary>Create a video</summary>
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
          </details>
          <h3>Switch project</h3>
          {busy && <p role="status">{activity || 'Working…'}</p>}
          {problem && <small role="alert">{problem}</small>}
          <div className="project-list">
            {[
              ...(list.some((row) => row.id === 'sample') ? [] : [{ id: 'sample', plan: demo } as Draft]),
              ...list,
            ].map((draft) => {
              const { id, plan } = draft
              return (
                <button
                  key={id}
                  disabled={busy || draft.syncing}
                  onClick={() => (id === active.id ? showProjects(false) : void resumeDraft(draft))}
                >
                  <FolderOpen />
                  <b title={plan.name}>{plan.name}</b>
                  <span className="ar-push" />
                  <small>
                    {id === active.id
                      ? 'Open'
                      : draft.syncing
                        ? 'Waiting for media'
                        : plan.width + ' × ' + plan.height}
                  </small>
                </button>
              )
            })}
          </div>
          <button className="ar-link" onClick={() => void launch(crypto.randomUUID(), demo)}>
            Open a fresh copy of Afterglow
          </button>
        </section>
      )}
    </>
  )
}
