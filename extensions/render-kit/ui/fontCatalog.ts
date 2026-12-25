import { cachedCatalogFont, maxFontBytes, storeFont } from './browserStorage.ts'
import { z } from 'zod'

const catalogUrl = 'https://api.fontsource.org/v1/fonts'
const variablePackage = 'https://cdn.jsdelivr.net/npm/@fontsource-variable/'
const families = z.array(
  z.object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    family: z.string(),
    category: z.string(),
    defSubset: z.string(),
  }),
)
export type CatalogFamily = z.infer<typeof families>[number]
export type CatalogFace = { weight: number | string; style: string; subset: string; url: string }

function trustedFile(value: string) {
  const url = new URL(value)
  return (
    url.origin === 'https://cdn.jsdelivr.net' &&
    (url.pathname.startsWith('/fontsource/fonts/') ||
      url.pathname.startsWith('/npm/@fontsource-variable/')) &&
    /\.woff2?$/.test(url.pathname)
  )
}
const faceUrls = z.object({ url: z.object({ woff2: z.url().optional(), woff: z.url().optional() }) })
const details = z.object({
  variants: z.record(z.string(), z.record(z.string(), z.record(z.string(), faceUrls))),
})

async function request(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw Error('Fontsource could not complete the request. Try again.')
  return response
}
let catalog: Promise<CatalogFamily[]> | undefined
export function browseFonts() {
  return (catalog ??= request(catalogUrl)
    .then((r) => r.json())
    .then((rows) => families.parse(rows).sort((a, b) => a.family.localeCompare(b.family)))
    .catch((error) => {
      catalog = undefined
      throw error
    }))
}
const revisions = z.record(z.string(), z.object({ variable: z.string().optional() }))
let versions: Promise<z.infer<typeof revisions>> | undefined
async function variableFaces(family: CatalogFamily): Promise<CatalogFace[]> {
  versions ??= request('https://api.fontsource.org/v1/packages')
    .then((r) => r.json())
    .then((data) => revisions.parse(data))
    .catch((error) => {
      versions = undefined
      throw error
    })
  const version = (await versions)[family.id]?.variable
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return []
  const base = variablePackage + encodeURIComponent(family.id) + '@' + version + '/'
  const response = await request(base + 'index.css')
  const faces: CatalogFace[] = []
  for (const rule of (await response.text()).matchAll(/@font-face\s*\{([^}]+)\}/g)) {
    const path = rule[1].match(/url\(\.\/files\/([a-z0-9-]+\.woff2)\)/i)?.[1]
    if (!path?.startsWith(family.id + '-')) continue
    const axes = path.match(/-(?:wght|standard|full)-(?:normal|italic)\.woff2$/)?.[0]
    const weight = rule[1].match(/font-weight:\s*(\d+(?:\s+\d+)?)/)?.[1]?.replace(/\s+/, '–')
    if (!axes || !weight) continue
    faces.push({
      subset: path.slice(family.id.length + 1, -axes.length),
      weight,
      style: axes.includes('-italic') ? 'italic' : 'normal',
      url: base + 'files/' + path,
    })
  }
  return faces
}
async function requestFaces(family: CatalogFamily) {
  const response = await request(catalogUrl + '/' + encodeURIComponent(family.id))
  const { variants } = details.parse(await response.json())
  const result: CatalogFace[] = []
  for (const [weight, styles] of Object.entries(variants)) {
    for (const [style, subsets] of Object.entries(styles)) {
      for (const [subset, v] of Object.entries(subsets)) {
        const url = v.url.woff2 ?? v.url.woff
        if (url && trustedFile(url)) result.push({ weight: Number(weight), style, subset, url })
      }
    }
  }
  return result.length ? result : variableFaces(family)
}
const faceCache = new Map<string, Promise<CatalogFace[]>>()
export function fontFaces(family: CatalogFamily) {
  const cached = faceCache.get(family.id)
  if (cached) return cached
  if (faceCache.size >= 160) faceCache.delete(faceCache.keys().next().value!)
  const request = requestFaces(family).catch((error) => {
    if (faceCache.get(family.id) === request) faceCache.delete(family.id)
    throw error
  })
  faceCache.set(family.id, request)
  return request
}
export function defaultCatalogFace(family: CatalogFamily, faces: CatalogFace[]) {
  return (
    faces.find((v) => v.subset === family.defSubset && v.style === 'normal' && v.weight === 700) ??
    faces.find((v) => v.subset === family.defSubset && v.style === 'normal' && v.weight === 400) ??
    faces.find((v) => v.subset === family.defSubset) ??
    faces[0]
  )
}
export async function importCatalogFace(family: CatalogFamily, face: CatalogFace) {
  if (!trustedFile(face.url)) throw Error('This catalog font has an unsupported file URL.')
  const saved = await cachedCatalogFont(face.url)
  if (saved) return saved
  const response = await request(face.url)
  if (Number(response.headers.get('content-length')) > maxFontBytes)
    throw Error('This font file is larger than 8 MB.')
  const blob = await response.blob()
  const ext = new URL(face.url).pathname.endsWith('.woff2') ? 'woff2' : 'woff'
  const variant = [face.subset, face.weight, face.style].join('-')
  return storeFont(new File([blob], family.id + '-' + variant + '.' + ext), {
    label: family.family + ' · ' + face.weight + ' ' + face.style + ' · ' + face.subset,
    source: face.url,
  })
}
