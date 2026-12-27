import { fixture } from './scenery.ts'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import { syncPages } from './pages.ts'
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
async function record<T>(key: string, value?: T) {
  const db = await database()
  return new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction('files', value === undefined ? 'readonly' : 'readwrite')
    const s = t.objectStore('files')
    const req = value === undefined ? s.get(key) : s.put(value, key)
    t.oncomplete = () => resolve(req.result as T | undefined)
    t.onabort = () => reject(t.error)
  })
}
// Some WebKit private stores reject Blob writes. Keep the same asset key and MIME
// type, and limit the fallback allocation on memory-constrained devices.
type StoredBytes = { carloBytes: ArrayBuffer; type: string }
async function store<T>(key: string, value?: T) {
  if (!key.startsWith('asset/')) return record<T>(key, value)
  try {
    const result = await record<T | StoredBytes>(key, value)
    if (
      result &&
      typeof result === 'object' &&
      'carloBytes' in result &&
      result.carloBytes instanceof ArrayBuffer
    )
      return new Blob([result.carloBytes], { type: result.type }) as T
    return result as T | undefined
  } catch (cause) {
    if (
      !(value instanceof Blob) ||
      value.size > 32 * 1024 * 1024 ||
      (cause instanceof DOMException && cause.name === 'QuotaExceededError')
    )
      throw cause
    await record<StoredBytes>(key, { carloBytes: await value.arrayBuffer(), type: value.type })
    return undefined
  }
}
type DraftDetails = { updatedAt?: number; thumbnail?: string }
export type Draft = DraftDetails & { id: string; plan: Plan; cloud?: boolean; syncing?: boolean }
export type Revision = { time: number; plan: Plan }
export async function revisions(id: string) {
  return (await store<Revision[]>('history/' + id)) ?? []
}
// Keep the previous changed draft as a recovery point, at most once per minute.
// Plans share the existing media blobs. Save the checkpoint and draft atomically.
// Opening an existing cloud version only updates its local cache. It must not
// change its edit time or publish an upload-in-progress record on other devices.
type FileProgress = (file: number, total: number) => void
export async function saveDraft(
  id: string,
  plan: Plan,
  options?: { cloudTime?: number; progress?: FileProgress },
) {
  const cached = !!options && 'cloudTime' in options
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
      if (changed || !previous.result || cached)
        files.put({ ...details.result, updatedAt: options?.cloudTime ?? time }, 'details/' + id)
      files.put(plan, key)
    }
    tx.onabort = () => reject(tx.error ?? Error('Project save interrupted'))
    tx.oncomplete = () => resolve()
  })
  if (!cached && id !== 'sample' && cloudSession) {
    try {
      await syncCloudDraft(id, plan, options?.progress)
      return true
    } catch (error) {
      window.dispatchEvent(
        new CustomEvent('arlo-cloud-error', {
          detail: error instanceof Error ? error.message : 'Cloud sync failed.',
        }),
      )
    }
  }
  return cached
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
export async function mediaFile(src: string) {
  const file = fixtures.has(src) ? await fixture(src) : await store<Blob>('asset/' + src)
  if (!file) throw Error('Missing media. Open this project in the original browser.')
  return file
}
async function loadSource(src: string) {
  const f = await mediaFile(src)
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
        m.onerror = () => fail(Error('Cannot decode ' + file.name + ' in this browser. Try H.264 or WAV.'))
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
  if (fixtures.has(src)) return true
  const db = await database()
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction('files', 'readonly')
    const check = tx.objectStore('files').getKey('asset/' + src)
    tx.oncomplete = () => resolve(check.result !== undefined)
    tx.onabort = () => reject(tx.error)
  })
}
export function assetPaths(plan: Plan) {
  return [
    ...plan.clips.flatMap((clip) => [clip.src, clip.fontFile]),
    ...(plan.pages?.flatMap((page) => page.canvas.clips.flatMap((clip) => [clip.src, clip.fontFile])) ?? []),
    ...(plan.brand?.logos.map((logo) => logo.src) ?? []),
    ...(plan.brand?.fonts.map((font) => font.fontFile) ?? []),
  ].filter((src): src is string => !!src && !fixtures.has(src))
}
export function hasImportedMedia(plan: Plan) {
  return assetPaths(plan).length > 0
}
async function archive(plan: Plan) {
  const p = parsePlan(syncPages(plan))
  const files: Blob[] = []
  const manifest = []
  for (const src of new Set(assetPaths(p))) {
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
export async function shareProject(plan: Plan): Promise<string> {
  const file = new File([await archive(plan)], plan.name.replace(/[^\p{L}\p{N} _.-]/gu, '_') + '.arlo', {
    type: 'application/octet-stream',
  })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: plan.name })
      return 'Project shared'
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return 'Sharing cancelled'
      // Some browsers lose transient activation while preparing large projects.
      if (!(cause instanceof DOMException && cause.name === 'NotAllowedError')) throw cause
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  return 'Portable project downloaded. Share the .arlo file with its media.'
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
  const required = new Set(assetPaths(p))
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
  const allClips = [...p.clips, ...(p.pages?.flatMap((page) => page.canvas.clips) ?? [])]
  for (const c of allClips) {
    if (c.src) c.src = names.get(c.src) ?? c.src
    if (c.fontFile) {
      c.fontFile = names.get(c.fontFile) ?? c.fontFile
      c.font = fontFamily(c.fontFile)
    }
  }
  if (p.brand) {
    for (const logo of p.brand.logos) logo.src = names.get(logo.src) ?? logo.src
    for (const font of p.brand.fonts) {
      if (font.fontFile) {
        font.fontFile = names.get(font.fontFile) ?? font.fontFile
        font.font = fontFamily(font.fontFile)
      }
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
    for (const c of [...allClips, ...(p.brand?.fonts ?? [])]) {
      if (c.fontFile && c.font && assets.has(c.fontFile)) {
        const face: SavedFont = {
          font: c.font,
          fontFile: c.fontFile,
          fontLabel: c.fontLabel ?? 'Restored font',
        }
        s.put(face, 'font-library/' + c.fontFile)
      }
    }
    s.add(p, 'plan/' + id)
    s.add({ updatedAt: Date.now() }, 'details/' + id)
  })
  return { id, plan: p }
}
export type SavedFont = { font: string; fontFile: string; fontLabel: string }
const loaded = new Map<string, Promise<void>>()
const fontExtensions = /\.(otf|ttf|woff2?)$/i
export const maxFontBytes = 8 * 1024 * 1024

function fontFamily(src: string) {
  return 'Arlo' + src.replace(/[^a-zA-Z0-9]/g, '')
}
export async function loadFont(c: { fontFile?: string; font?: string }) {
  if (!c.fontFile || !c.font) return
  const src = c.fontFile
  const family = c.font
  const key = src + ':' + family
  const existing = loaded.get(key)
  if (existing) return existing
  const request = (async () => {
    const url = await address(src)
    const face = new FontFace(family, 'url(' + url + ')', { weight: '900' })
    await face.load()
    document.fonts.add(face)
  })()
  loaded.set(key, request)
  try {
    await request
  } catch (e) {
    loaded.delete(key)
    throw e
  }
}

export async function savedFonts() {
  const db = await database()
  return new Promise<SavedFont[]>((resolve, reject) => {
    const tx = db.transaction('files')
    const files = tx.objectStore('files')
    const fonts = new Map<string, SavedFont>()
    const indexed = files.getAll(IDBKeyRange.bound('font-library/', 'font-library/\uffff'))
    indexed.onsuccess = () => {
      for (const font of indexed.result as SavedFont[]) fonts.set(font.fontFile, font)
    }
    // Fonts imported before the library existed used this asset prefix.
    const legacy = files.openKeyCursor(IDBKeyRange.bound('asset/font-', 'asset/font-\uffff'))
    legacy.onsuccess = () => {
      const cursor = legacy.result
      if (!cursor) return
      const fontFile = String(cursor.key).slice(6)
      if (!fonts.has(fontFile) && fontExtensions.test(fontFile)) {
        const asset = files.get(cursor.key)
        asset.onsuccess = () =>
          fonts.set(fontFile, {
            font: fontFamily(fontFile),
            fontFile,
            fontLabel: asset.result instanceof File ? asset.result.name.slice(0, 140) : 'Imported font',
          })
      }
      cursor.continue()
    }
    tx.onabort = () => reject(tx.error ?? Error('Could not open the font library.'))
    tx.oncomplete = () => resolve([...fonts.values()].sort((a, b) => a.fontLabel.localeCompare(b.fontLabel)))
  })
}
export function cachedCatalogFont(url: string) {
  return store<SavedFont>('font-source/' + url)
}
export async function storeFont(f: File, options?: { label?: string; source?: string }) {
  const extension = fontExtensions.exec(f.name)?.[1]?.toLowerCase()
  if (!extension || !f.size || f.size > maxFontBytes)
    throw Error('Use a TTF, OTF, WOFF or WOFF2 file up to 8 MB.')
  const fontFile = 'font-' + crypto.randomUUID() + '.' + extension
  const font = fontFamily(fontFile)
  const fontLabel = (options?.label?.trim() || f.name).slice(0, 140)
  const face = new FontFace(font, await f.arrayBuffer(), { weight: '900' })
  await face.load()
  const saved = { font, fontFile, fontLabel }
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite')
    const files = tx.objectStore('files')
    files.add(f, 'asset/' + fontFile)
    files.add(saved, 'font-library/' + fontFile)
    if (options?.source) files.put(saved, 'font-source/' + options.source)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('Could not save the font.'))
  })
  return saved
}

type CarloCloudSession = {
  access_token: string
  refresh_token: string
  expires_at: number
  user: { id: string; email?: string }
}
const cloudUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '')
const cloudKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const cloudBucket = 'carlo-project-media'
const sessionStorageKey = 'carlo-cloud-session'
let cloudSession: CarloCloudSession | undefined
const uploadedAssets = new Set<string>()
try {
  const saved = localStorage.getItem(sessionStorageKey)
  if (saved) cloudSession = JSON.parse(saved) as CarloCloudSession
} catch {
  cloudSession = undefined
}

function persistCloudSession(session?: CarloCloudSession) {
  if (cloudSession?.user.id !== session?.user.id) uploadedAssets.clear()
  cloudSession = session
  try {
    if (session) localStorage.setItem(sessionStorageKey, JSON.stringify(session))
    else localStorage.removeItem(sessionStorageKey)
  } catch {
    /* Session remains available in memory for this page. */
  }
}

async function cloudResponse(response: Response) {
  let data: Record<string, unknown> = {}
  try {
    data = (await response.json()) as Record<string, unknown>
  } catch {
    /* Keep the service error generic when the response is not JSON. */
  }
  if (!response.ok) {
    const message = [data.msg, data.message, data.error_description, data.error].find(
      (value) => typeof value === 'string',
    ) as string | undefined
    throw Error(message || 'Carlo could not reach cloud storage. Try again.')
  }
  return data
}

async function authRequest(path: string, body: Record<string, unknown>) {
  if (!cloudUrl || !cloudKey) throw Error('Carlo cloud sign-in is not configured yet.')
  const response = await fetch(cloudUrl + '/auth/v1/' + path, {
    method: 'POST',
    headers: { apikey: cloudKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return cloudResponse(response)
}

function acceptCloudSession(data: Record<string, unknown>) {
  const user = data.user as CarloCloudSession['user'] | undefined
  if (typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string' || !user?.id)
    return undefined
  const session: CarloCloudSession = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() / 1000 + Number(data.expires_in || 3600),
    user,
  }
  persistCloudSession(session)
  return session
}

let refreshingCloudSession: Promise<CarloCloudSession | undefined> | undefined
async function refreshCloudSession() {
  if (refreshingCloudSession) return refreshingCloudSession
  if (!cloudSession) return undefined
  refreshingCloudSession = authRequest('token?grant_type=refresh_token', {
    refresh_token: cloudSession.refresh_token,
  }).then(acceptCloudSession)
  try {
    return await refreshingCloudSession
  } finally {
    refreshingCloudSession = undefined
  }
}

async function activeCloudSession() {
  if (!cloudUrl || !cloudKey) throw Error('Carlo cloud sign-in is not configured yet.')
  if (!cloudSession) return undefined
  if (cloudSession.expires_at * 1000 < Date.now() + 60_000) {
    try {
      return await refreshCloudSession()
    } catch {
      persistCloudSession(undefined)
      return undefined
    }
  }
  return cloudSession
}

export async function cloudSignIn(email: string, password: string) {
  const data = await authRequest('token?grant_type=password', { email, password })
  return acceptCloudSession(data)
}

export async function cloudSignUp(email: string, password: string) {
  const data = await authRequest('signup', { email, password })
  return acceptCloudSession(data)
}

async function adoptCloudCallback() {
  if (!cloudUrl || !cloudKey || !window.location.hash) return undefined
  const params = new URLSearchParams(window.location.hash.slice(1))
  const access_token = params.get('access_token')
  const refresh_token = params.get('refresh_token')
  if (!access_token || !refresh_token) return undefined
  const response = await fetch(cloudUrl + '/auth/v1/user', {
    headers: { apikey: cloudKey, Authorization: 'Bearer ' + access_token },
    cache: 'no-store',
  })
  const user = await cloudResponse(response)
  if (typeof user.id !== 'string' || typeof user.email !== 'string') return undefined
  const session: CarloCloudSession = {
    access_token,
    refresh_token,
    expires_at: Date.now() / 1000 + Number(params.get('expires_in') || 3600),
    user: { id: user.id, email: user.email },
  }
  persistCloudSession(session)
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  return session
}

export async function cloudCurrentUser() {
  await adoptCloudCallback()
  const session = await activeCloudSession()
  if (!session) return undefined
  const response = await fetch(cloudUrl + '/auth/v1/user', {
    headers: { apikey: cloudKey!, Authorization: 'Bearer ' + session.access_token },
    cache: 'no-store',
  })
  const user = await cloudResponse(response)
  if (typeof user.id !== 'string' || typeof user.email !== 'string') {
    persistCloudSession(undefined)
    return undefined
  }
  return { id: user.id, email: user.email }
}

export async function cloudSignOut() {
  const session = await activeCloudSession()
  try {
    if (session)
      await fetch(cloudUrl + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: cloudKey!, Authorization: 'Bearer ' + session.access_token },
      })
  } finally {
    persistCloudSession(undefined)
  }
}

async function cloudRequest(path: string, init: RequestInit = {}) {
  const session = await activeCloudSession()
  if (!session) throw Error('Sign in to sync this project.')
  const headers = new Headers(init.headers)
  headers.set('apikey', cloudKey!)
  headers.set('Authorization', 'Bearer ' + session.access_token)
  const response = await fetch(cloudUrl + path, { ...init, headers })
  return { response, session }
}

export async function cloudProjects() {
  const { response } = await cloudRequest(
    '/rest/v1/carlo_projects?select=id,name,plan,updated_at,deleted_at&order=updated_at.desc',
    { headers: { Accept: 'application/json' }, cache: 'no-store' },
  )
  const rows = (await cloudResponse(response)) as unknown as Array<{
    id: string
    name: string
    deleted_at: string | null
    plan: Plan & { _carloSyncing?: boolean }
    updated_at: string
  }>
  const deleted = new Set(rows.filter((row) => row.deleted_at).map((row) => row.id))
  const drafts: Draft[] = rows
    .filter((row) => !row.deleted_at)
    .map((row) => {
      const { _carloSyncing, ...plan } = row.plan
      return {
        id: row.id,
        plan: parsePlan(plan),
        updatedAt: new Date(row.updated_at).getTime(),
        cloud: true,
        syncing: _carloSyncing === true,
      }
    })
  return { drafts, deleted }
}

export async function deleteProject(draft: Draft, signedIn: boolean) {
  const { id } = draft
  if (signedIn && id !== 'sample') {
    const session = await activeCloudSession()
    if (!session) throw Error('Sign in again to delete this project.')
    const { response } = await cloudRequest('/rest/v1/carlo_projects?on_conflict=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id,
        owner_id: session.user.id,
        name: draft.plan.name,
        plan: draft.plan,
        deleted_at: new Date().toISOString(),
      }),
    })
    await cloudResponse(response)
  }
  await removeDeviceDraft(id)
}

export async function removeDeviceDraft(id: string) {
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite')
    for (const prefix of ['plan/', 'details/', 'history/']) tx.objectStore('files').delete(prefix + id)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('Could not remove local draft.'))
  })
  if (localStorage.getItem('arlo-last') === id) localStorage.removeItem('arlo-last')
}

function cloudObjectPath(userId: string, projectId: string, src: string) {
  return [userId, projectId, src].map((part) => encodeURIComponent(part)).join('/')
}

async function writeCloudDraft(id: string, plan: Plan, syncing: boolean) {
  const session = await activeCloudSession()
  if (!session) throw Error('Sign in again to sync this project.')
  const current = parsePlan(syncPages(plan))
  const { response } = await cloudRequest('/rest/v1/carlo_projects?on_conflict=id', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      id,
      owner_id: session.user.id,
      name: current.name,
      plan: syncing ? { ...current, _carloSyncing: true } : current,
      updated_at: new Date().toISOString(),
    }),
  })
  await cloudResponse(response)
}

export async function prepareCloudDraft(id: string, plan: Plan) {
  if (id !== 'sample') await writeCloudDraft(id, plan, true)
}

async function performCloudDraftSync(id: string, plan: Plan, progress?: FileProgress) {
  if (!cloudSession || id === 'sample') return
  const session = await activeCloudSession()
  if (!session) throw Error('Sign in again to sync this project.')
  const current = parsePlan(syncPages(plan))
  // A text edit or a move can be published in one write. Reserve the waiting
  // state for drafts with actual files to upload.
  const paths = new Set(assetPaths(current))
  let started = false
  let fileNumber = 0
  for (const src of paths) {
    fileNumber++
    const key = session.user.id + '/' + id + '/' + src
    if (uploadedAssets.has(key)) continue
    if (await store<boolean>('cloud-uploaded/' + key)) {
      uploadedAssets.add(key)
      continue
    }
    const file = await store<Blob>('asset/' + src)
    if (!file) throw Error('A project file is missing from this browser. Restore a backup before syncing.')
    if (!started) {
      await writeCloudDraft(id, current, true)
      started = true
    }
    progress?.(fileNumber, paths.size)
    const path = cloudObjectPath(session.user.id, id, src)
    const { response } = await cloudRequest('/storage/v1/object/' + cloudBucket + '/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: file,
    })
    await cloudResponse(response)
    uploadedAssets.add(key)
    await store('cloud-uploaded/' + key, true)
  }
  await writeCloudDraft(id, current, false)
}

export async function hydrateCloudDraft(draft: Draft, progress?: FileProgress) {
  if (draft.syncing) throw Error('Media is still uploading. Keep Carlo open on the original device.')
  const session = await activeCloudSession()
  if (!session) throw Error('Sign in again to open cloud projects.')
  const current = parsePlan(draft.plan)
  const paths = new Set(assetPaths(current))
  let count = 0
  for (const src of paths) {
    progress?.(++count, paths.size)
    if (await hasAsset(src)) continue
    const path = cloudObjectPath(session.user.id, draft.id, src)
    const { response } = await cloudRequest('/storage/v1/object/authenticated/' + cloudBucket + '/' + path, {
      cache: 'no-store',
    })
    if (!response.ok) await cloudResponse(response)
    const file = await response.blob()
    await store('asset/' + src, file)
    const key = session.user.id + '/' + draft.id + '/' + src
    uploadedAssets.add(key)
    await store('cloud-uploaded/' + key, true)
  }
  await saveDraft(draft.id, current, { cloudTime: draft.updatedAt })
}

const pendingCloudSync = new Map<string, Promise<void>>()
export async function syncCloudDraft(id: string, plan: Plan, progress?: FileProgress) {
  if (id === 'sample' || !cloudSession) return
  const previous = pendingCloudSync.get(id) ?? Promise.resolve()
  const next = previous.catch(() => {}).then(() => performCloudDraftSync(id, plan, progress))
  pendingCloudSync.set(id, next)
  try {
    await next
  } finally {
    if (pendingCloudSync.get(id) === next) pendingCloudSync.delete(id)
  }
}
