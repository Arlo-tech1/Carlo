import { fixture } from './scenery.ts'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import demoData from './demo.json' with { type: 'json' }

export const demo = parsePlan(demoData)
export const browserBuild = import.meta.env.MODE === 'web' || import.meta.env.MODE === 'hosted'
const fixtures = new Set(demo.clips.map((c) => c.src).filter(Boolean))
const addresses = new Map<string, string>()
let db: Promise<IDBDatabase> | undefined
function database() {
  return (db ??= new Promise((resolve, reject) => {
    const open = indexedDB.open('arlo-studio', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('files')
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  }))
}
async function store<T>(key: string, value?: T) {
  const db = await database()
  return new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction('files', value === undefined ? 'readonly' : 'readwrite')
    const s = t.objectStore('files')
    const req = value === undefined ? s.get(key) : s.put(value, key)
    t.oncomplete = () => resolve(req.result as T | undefined)
    t.onabort = () => reject(t.error)
  })
}
type DraftDetails = { updatedAt?: number; thumbnail?: string }
export type Draft = DraftDetails & { id: string; plan: Plan }
export type Revision = { time: number; plan: Plan }
export async function revisions(id: string) {
  return (await store<Revision[]>('history/' + id)) ?? []
}
// Keep the previous changed draft as a recovery point, at most once per minute.
// Plans share the existing media blobs. Save the checkpoint and draft atomically.
export async function saveDraft(id: string, plan: Plan) {
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite')
    const files = tx.objectStore('files')
    const key = 'plan/' + id
    const previous = files.get(key)
    const history = files.get('history/' + id)
    const details = files.get('details/' + id)
    details.onsuccess = () => {
      const old = (previous.result ?? (id === 'sample' ? demo : undefined)) as Plan | undefined
      const list: Revision[] = history.result ?? []
      const time = Date.now()
      const changed = JSON.stringify(old) !== JSON.stringify(plan)
      if (old && changed && (!list.length || time - list[0].time >= 60000))
        files.put([{ time, plan: old }, ...list.slice(0, 7)], 'history/' + id)
      if (changed || !previous.result) files.put({ ...details.result, updatedAt: time }, 'details/' + id)
      files.put(plan, key)
    }
    tx.onabort = () => reject(tx.error ?? Error('Project save interrupted'))
    tx.oncomplete = () => resolve()
  })
}
export async function saveDraftThumbnail(id: string, thumbnail: string) {
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite')
    const files = tx.objectStore('files')
    const key = 'details/' + id
    const read = files.get(key)
    read.onsuccess = () => files.put({ ...read.result, thumbnail }, key)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('Could not save project thumbnail'))
  })
}
export async function projects() {
  const db = await database()
  return new Promise<Draft[]>((resolve, reject) => {
    const result: Draft[] = []
    const tx = db.transaction('files')
    const files = tx.objectStore('files')
    const cursor = files.openCursor(IDBKeyRange.bound('plan/', 'plan/\uffff'))
    tx.onabort = () => reject(tx.error ?? Error('Could not read drafts'))
    cursor.onsuccess = () => {
      const c = cursor.result
      if (!c) return resolve(result.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)))
      try {
        const plan = parsePlan(c.value)
        const id = String(c.key).slice(5)
        const details = files.get('details/' + id)
        details.onsuccess = () => {
          result.push({ ...details.result, id, plan })
          c.continue()
        }
      } catch (error) {
        reject(error)
      }
    }
  })
}
// The player and media bin can request the same asset during the same render.
const pending = new Map<string, Promise<string>>()
export async function address(src: string) {
  const existing = addresses.get(src)
  if (existing) return existing
  let request = pending.get(src)
  if (!request) {
    request = loadSource(src)
    pending.set(src, request)
  }
  try {
    return await request
  } finally {
    if (pending.get(src) === request) pending.delete(src)
  }
}
async function loadSource(src: string) {
  const f = fixtures.has(src) ? await fixture(src) : await store<File>('asset/' + src)
  if (!f) throw Error('Missing media. Open this project in the original browser.')
  if (!addresses.has(src)) addresses.set(src, URL.createObjectURL(f))
  return addresses.get(src)!
}
export function releaseFiles() {
  for (const url of addresses.values()) URL.revokeObjectURL(url)
  addresses.clear()
}
export async function ingest(
  file: File,
  validate?: (kind: 'image' | 'video' | 'audio', seconds: number) => void,
) {
  const kind =
    /^image\//.test(file.type) || /\.(jpg|jpeg|webp|bmp|png)$/i.test(file.name)
      ? 'image'
      : /^audio\//.test(file.type) || /\.(wav|mp3|m4a|aac|ogg|flac)$/i.test(file.name)
        ? 'audio'
        : 'video'
  const ext =
    file.name
      .split('.')
      .at(-1)
      ?.replace(/[^a-z0-9]/gi, '')
      .slice(0, 10) || 'bin'
  const src = 'media-' + crypto.randomUUID() + '.' + ext
  const url = URL.createObjectURL(file)
  let seconds = 0
  try {
    if (kind === 'image') {
      const img = new Image()
      img.src = url
      await img.decode()
    } else {
      const m = document.createElement(kind)
      await new Promise<void>((ok, fail) => {
        m.onloadedmetadata = () => ok()
        m.onerror = () =>
          fail(Error('Cannot decode ' + file.name + ' in this browser. Try H.264 or WAV.'))
        m.preload = 'metadata'
        m.src = url
      })
      seconds = m.duration
      if (!Number.isFinite(seconds) || seconds <= 0) throw Error('Missing duration for ' + file.name)
    }
    validate?.(kind, seconds)
    await store('asset/' + src, file)
    addresses.set(src, url)
    return { src, kind, seconds }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

// A four-byte header length, a UTF-8 manifest, then each unique imported file once.
// Blob slices keep large videos out of JSON and out of the JS heap.
const maxHeader = 16 * 1024 * 1024
export async function hasAsset(src: string) {
  return fixtures.has(src) || !!(await store<Blob>('asset/' + src))
}
export function hasImportedMedia(plan: Plan) {
  return plan.clips.some((c) => (c.src && !fixtures.has(c.src)) || c.fontFile)
}
async function archive(plan: Plan) {
  const p = parsePlan(plan)
  const files: Blob[] = []
  const manifest = []
  for (const src of new Set(p.clips.flatMap((c) => [c.src, c.fontFile]))) {
    if (!src || fixtures.has(src)) continue
    const file = await store<Blob>('asset/' + src)
    if (!file) throw Error('Missing media. Keep your original files.')
    manifest.push({ src, size: file.size, type: file.type })
    files.push(file)
  }
  const header = new TextEncoder().encode(JSON.stringify({ format: 'arlo-project/1', plan: p, manifest }))
  if (header.length > maxHeader) throw Error('Project metadata exceeds 16 MB.')
  const prefix = new DataView(new ArrayBuffer(4))
  prefix.setUint32(0, header.length)
  return new Blob([prefix.buffer, header, ...files], { type: 'application/octet-stream' })
}
export async function backupSize(plan: Plan) {
  return (await archive(plan)).size
}
export async function backup(plan: Plan, projectId?: string) {
  const blob = await archive(plan)
  const link = document.createElement('a')
  link.download = plan.name.replace(/[^\p{L}\p{N} _.-]/gu, '_') + '.arlo'
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  if (projectId) {
    try {
      localStorage.setItem('arlo-backup/' + projectId, String(Date.now()))
    } catch {
      /* Download still succeeds. */
    }
    window.dispatchEvent(new CustomEvent('arlo-backup', { detail: projectId }))
  }
}
export async function restore(file: File) {
  const invalid = Error('This backup is incomplete or has an unsupported format.')
  if (file.size < 5) throw invalid
  const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0)
  let offset = 4 + length
  if (length > maxHeader || offset > file.size) throw invalid
  const data = JSON.parse(await file.slice(4, offset).text())
  if (data?.format !== 'arlo-project/1' || !Array.isArray(data.manifest)) throw invalid
  const p = parsePlan(data.plan)
  const required = new Set(
    p.clips.flatMap((c) => [c.src, c.fontFile]).filter((s) => s && !fixtures.has(s)),
  )
  const assets = new Map<string, Blob>()
  const names = new Map<string, string>()
  for (const { src, size, type } of data.manifest) {
    if (
      !required.delete(src) ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > file.size - offset ||
      typeof type !== 'string'
    )
      throw invalid
    const ext = /\.[a-z0-9]{1,10}$/i.exec(src)?.[0] || '.bin'
    const key = 'media-' + crypto.randomUUID() + ext
    assets.set(key, file.slice(offset, offset + size, type))
    names.set(src, key)
    offset += size
  }
  if (offset !== file.size || required.size) throw invalid
  for (const c of p.clips) {
    if (c.src) c.src = names.get(c.src) ?? c.src
    if (c.fontFile) {
      c.fontFile = names.get(c.fontFile) ?? c.fontFile
      c.font = 'Arlo' + c.fontFile.replace(/[^a-zA-Z0-9]/g, '')
    }
  }
  p.name = p.name.slice(0, 185) + ' (restored)'
  const id = crypto.randomUUID()
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite')
    const s = tx.objectStore('files')
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve()
    for (const [key, blob] of assets) s.add(blob, 'asset/' + key)
    s.add(p, 'plan/' + id)
    s.add({ updatedAt: Date.now() }, 'details/' + id)
  })
  return { id, plan: p }
}
const loaded = new Map<string, Promise<void>>()
export async function loadFont(c: { fontFile?: string; font?: string }) {
  if (!c.fontFile || !c.font) return
  const src = c.fontFile
  const existing = loaded.get(src)
  if (existing) return existing
  const family = c.font
  const request = (async () => {
    const url = await address(src)
    const face = new FontFace(family, 'url(' + url + ')', { weight: '900' })
    await face.load()
    document.fonts.add(face)
  })()
  loaded.set(src, request)
  try {
    await request
  } catch (e) {
    loaded.delete(src)
    throw e
  }
}
export async function storeFont(f: File) {
  if (f.size > 8 * 1024 * 1024 || !/[.](otf|ttf|woff2?)$/i.test(f.name)) throw Error('Unsupported font')
  const fontFile = 'font-' + crypto.randomUUID() + '.' + f.name.split('.').at(-1)
  const font = 'Arlo' + crypto.randomUUID().replaceAll('-', '')
  const fontLabel = f.name.slice(0, 140)
  const face = new FontFace(font, await f.arrayBuffer(), { weight: '900' })
  await face.load()
  await store('asset/' + fontFile, f)
  document.fonts.add(face)
  loaded.set(fontFile, Promise.resolve())
  return { font, fontFile, fontLabel }
}
