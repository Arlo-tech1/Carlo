import { browserBuild, ingest } from './browserStorage.ts'
import { useRef, useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import { parsePlan, frames } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
export function ImportMedia({
  plan,
  endpoint,
  commit,
  fail,
  frame,
}: {
  plan: Plan
  endpoint: string
  commit: (p: Plan, id: string) => void
  fail: (msg: string) => void
  frame: number
}) {
  const [status, set] = useState('')
  const current = useRef(plan)
  const picker = useRef<HTMLInputElement>(null)
  current.current = plan
  async function load(files: File[]) {
    if (!files.length || status) return
    try {
      const assets = []
      const failures: string[] = []
      for (const [index, f] of files.entries()) {
        set('Copying ' + (index + 1) + ' / ' + files.length)
        try {
          if (browserBuild) {
            const data = await ingest(f)
            assets.push({ ...data, label: f.name })
            continue
          }
          const res = await fetch(endpoint + 'import', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'X-Asset-Name': encodeURIComponent(f.name),
            },
            body: f,
          })
          const data = await res.json()
          if (!res.ok) throw Error(f.name + ' · ' + data.error)
          assets.push({ ...data, label: f.name })
        } catch (e) {
          failures.push(f.name + ' — ' + (e instanceof Error ? e.message : String(e)))
        }
      }
      if (!assets.length) throw Error(failures.join('\n'))
      const p = current.current
      const empty =
        p.clips.length === 1 &&
        ['Starter title', 'Blank canvas'].includes(p.clips[0].id) &&
        !p.captions.length
      const clips = empty ? [] : [...p.clips]
      const ids = new Set(clips.map((c) => c.id))
      let end = clips.reduce((n, c) => (c.kind === 'video' ? Math.max(n, c.start + c.frames) : n), 0)
      const first = empty || p.design ? 0 : frame
      const added = assets.map((a) => {
        const label = a.label.slice(0, 170)
        let id = label,
          i = 2
        while (ids.has(id)) id = label + ' ' + i++
        ids.add(id)
        const length =
          a.kind === 'image'
            ? frames(4, p.rate)
            : Math.max(1, Math.floor((a.seconds * p.rate.num) / p.rate.den + 0.00001))
        const start = a.kind === 'video' ? end : first
        if (a.kind === 'video') end += length
        return { id, kind: a.kind, src: a.src, start, frames: length }
      })
      const videos = parsePlan({ ...p, clips: added, captions: [] }).clips.filter(
        (c) => c.kind === 'video',
      )
      const at = clips.findLastIndex((c) => c.kind === 'video') + 1
      clips.splice(at, 0, ...videos)
      const extras = added.filter((c) => c.kind !== 'video')
      const next = parsePlan({ ...p, clips: p.design ? [...extras, ...clips] : [...clips, ...extras] })
      commit(next, (videos[0] || added[0]).id)
      if (failures.length)
        fail('Imported ' + assets.length + ' of ' + files.length + '. ' + failures.join('\n'))
    } catch (e) {
      fail(String(e))
    } finally {
      set('')
    }
  }
  useEffect(() => {
    function drop(e: DragEvent) {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      if (e.type === 'drop' && !document.querySelector('dialog[open],main[inert],.project-screen'))
        void load(Array.from(e.dataTransfer.files))
    }
    window.addEventListener('dragover', drop)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', drop)
      window.removeEventListener('drop', drop)
    }
  })
  return (
    <>
      <input
        ref={picker}
        hidden
        type="file"
        multiple
        aria-label="Choose media files"
        accept=".mp4,.mov,.mkv,.avi,.webm,.jpg,.jpeg,.png,.webp,.bmp,.wav,.mp3,.m4a,.aac,.ogg,.flac"
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files || [])
          e.currentTarget.value = ''
          void load(files)
        }}
      />
      <button
        className="import-main"
        title={
          browserBuild
            ? 'Import into this browser. Videos append, other layers start at the playhead.'
            : 'Copy media into this project. Videos append, other layers start at the playhead.'
        }
        disabled={!!status}
        onClick={() => picker.current?.click()}
      >
        <Plus />
        {status || 'Import media'}
      </button>
    </>
  )
}
