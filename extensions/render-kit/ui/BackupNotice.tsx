import { useEffect, useState } from 'react'
import type { Plan } from '../src/plan.ts'
import { backup, backupSize, hasImportedMedia } from './browserStorage.ts'
export function BackupNotice({
  plan,
  projectId,
  error,
}: {
  plan: Plan
  projectId: string
  error: (message: string) => void
}) {
  const [hidden, hide] = useState(() => {
    try {
      const last = Math.max(
        Number(localStorage.getItem('arlo-backup/' + projectId)),
        Number(localStorage.getItem('arlo-backup-dismiss/' + projectId)),
      )
      return Date.now() - last < 86400000
    } catch {
      return false
    }
  })
  const [size, setSize] = useState<number>()
  const [busy, setBusy] = useState(false)
  const imported = hasImportedMedia(plan)
  useEffect(() => {
    const done = (event: Event) => {
      if ((event as CustomEvent<string>).detail === projectId) hide(true)
    }
    window.addEventListener('arlo-backup', done)
    return () => window.removeEventListener('arlo-backup', done)
  }, [projectId])
  const sources = JSON.stringify(plan.clips.map((c) => [c.src, c.fontFile]))
  useEffect(() => {
    let active = true
    setSize(undefined)
    if (imported && !hidden)
      void backupSize(plan)
        .then((bytes) => {
          if (active) setSize(bytes)
        })
        .catch(() => {})
    return () => {
      active = false
    }
  }, [sources, hidden, imported])
  if (hidden || !imported) return null
  return (
    <div className="ar-notice" role="status">
      <div>
        <small>Your imported files are saved in this browser. Keep a portable backup.</small>
        {size !== undefined && <small>About {(size / 1048576).toFixed(1)} MB including media.</small>}
        <div className="ar-row">
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await backup(plan, projectId)
              } catch (e) {
                error(String(e))
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Preparing backup…' : 'Download backup'}
          </button>
          <button
            onClick={() => {
              hide(true)
              try {
                localStorage.setItem('arlo-backup-dismiss/' + projectId, String(Date.now()))
              } catch {
                /* Session dismissal still works. */
              }
            }}
          >
            Remind me tomorrow
          </button>
        </div>
      </div>
    </div>
  )
}
