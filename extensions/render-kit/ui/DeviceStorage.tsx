import { useState } from 'react'
import { formatBytes } from './preferences.ts'
import type { Draft } from './browserStorage.ts'
import { hasAsset, assetPaths } from './browserStorage.ts'

export function DeviceStorage({ drafts }: { drafts: Draft[] }) {
  const [stats, show] = useState<StorageEstimate>()
  const [kept, keep] = useState<boolean>()
  const [notice, notify] = useState('')
  const [busy, work] = useState(false)
  const [missing, report] = useState<string[]>()
  async function inspect(request = false) {
    work(true)
    notify('')
    try {
      const storage = navigator.storage
      if (request && storage?.persist && !(await storage.persist()))
        notify('Storage protection was not granted. Keep a backup of local projects.')
      if (storage?.persisted) keep(await storage.persisted())
      if (storage?.estimate) show(await storage.estimate())
      else notify('This browser does not report storage usage.')
    } catch {
      notify('Storage information is unavailable for this tab.')
    } finally {
      work(false)
    }
  }
  async function audit() {
    work(true)
    report(undefined)
    notify('')
    try {
      const absent: string[] = []
      const cache = new Map<string, boolean>()
      for (const draft of drafts) {
        let count = 0
        for (const src of new Set(assetPaths(draft.plan))) {
          if (!cache.has(src)) cache.set(src, await hasAsset(src))
          if (!cache.get(src)) count++
        }
        if (count)
          absent.push(
            draft.plan.name +
              ' · ' +
              count +
              ' uncached · ' +
              (draft.syncing
                ? 'Waiting for upload'
                : draft.cloud
                  ? 'Open online to retrieve'
                  : 'Restore a backup'),
          )
      }
      report(absent)
    } catch {
      notify('Could not check the media on this device.')
    } finally {
      work(false)
    }
  }
  const used = stats?.usage ?? 0,
    quota = stats?.quota ?? 0
  const pending = drafts.filter((d) => d.syncing).length,
    synced = drafts.filter((d) => d.cloud && !d.syncing).length
  return (
    <details
      className="device-info"
      onToggle={(e) => {
        if (e.currentTarget.open) void inspect()
      }}
    >
      <summary>
        Storage &amp; sync{' '}
        <span>
          {synced} synced · {pending} waiting · {drafts.length - synced - pending} local
        </span>
      </summary>
      {stats && (
        <p>
          Browser estimate · {formatBytes(used)} used
          {quota > 0 && ' · ' + formatBytes(Math.max(0, quota - used)) + ' available'}
          {quota > 0 && <progress aria-label="Storage used" value={used} max={quota} />}
        </p>
      )}
      {quota > 0 && used > quota * 0.85 && (
        <p role="alert">Low on browser storage. Back up local projects before importing more files.</p>
      )}
      {kept !== undefined && (
        <p>{kept ? 'Persistent storage enabled' : 'Your browser may reclaim local storage.'}</p>
      )}
      <div>
        {kept === false && typeof navigator.storage?.persist === 'function' && (
          <button disabled={busy} onClick={() => void inspect(true)}>
            Request persistent storage
          </button>
        )}
        <button disabled={busy} onClick={() => void audit()}>
          Check local media
        </button>
        <button disabled={busy} onClick={() => void inspect()}>
          Refresh usage
        </button>
      </div>
      <div role="status">{busy ? 'Checking storage…' : notice}</div>
      {missing && (
        <div role="status">
          {missing.length ? (
            <ul>
              {missing.map((message, i) => (
                <li key={i}>{message}</li>
              ))}
            </ul>
          ) : (
            'All referenced files are present on this device.'
          )}
        </div>
      )}
    </details>
  )
}
