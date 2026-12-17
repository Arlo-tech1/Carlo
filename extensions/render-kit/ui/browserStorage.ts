import { fixture } from './scenery.ts'
import { parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'
import demoData from './demo.json' with { type: 'json' }

export const demo = parsePlan(demoData)
export const browserBuild = import.meta.env.MODE === 'web'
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
export const saveDraft = (id: string, p: Plan) => store('plan/' + id, p)
export async function projects() {
  const db = await database()
  return new Promise<{ id: string; plan: Plan }[]>((resolve, reject) => {
    const result: { id: string; plan: Plan }[] = []
    const cursor = db
      .transaction('files')
      .objectStore('files')
      .openCursor(IDBKeyRange.bound('plan/', 'plan/\uffff'))
    cursor.onerror = () => reject(cursor.error)
    cursor.onsuccess = () => {
      const c = cursor.result
      if (!c) return resolve(result)
      const plan = parsePlan(c.value)
      result.push({ id: String(c.key).slice(5), plan })
      c.continue()
    }
  })
}
export async function address(src: string) {
  if (!addresses.has(src)) {
    const f = fixtures.has(src) ? await fixture(src) : await store<File>('asset/' + src)
    if (!f) throw Error('Missing media. Open this project in the original browser.')
    if (!addresses.has(src)) addresses.set(src, URL.createObjectURL(f))
  }
  return addresses.get(src)!
}
export function releaseFiles() {
  for (const url of addresses.values()) URL.revokeObjectURL(url)
  addresses.clear()
}
export async function ingest(file: File) {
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
    await store('asset/' + src, file)
    addresses.set(src, url)
    return { src, kind, seconds }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}
