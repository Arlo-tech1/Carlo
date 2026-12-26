import { canvasSchema, parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'

export function pageCanvas(plan: Plan) {
  const canvas = { ...plan }
  delete canvas.pages
  delete canvas.pageId
  delete canvas.brand
  // In-progress titles and captions can be empty. Validate at save or page switch.
  return canvas
}
export function pageList(plan: Plan): NonNullable<Plan['pages']> {
  if (!plan.pages) return [{ id: 'page-1', name: 'Page 1', canvas: pageCanvas(plan) }]
  return plan.pages.map((page) =>
    page.id === plan.pageId ? { ...page, canvas: pageCanvas(plan) } : page,
  )
}
export function syncPages(plan: Plan): Plan {
  return plan.pages && plan.design ? { ...plan, pages: pageList(plan) } : plan
}
export function selectPage(plan: Plan, id: string): Plan {
  const pages = pageList(plan)
  const page = pages.find((item) => item.id === id)
  if (!page) throw Error('Page no longer exists.')
  return parsePlan({ ...page.canvas, name: plan.name, brand: plan.brand, pages, pageId: id })
}
export function addPage(plan: Plan, duplicate = false): Plan {
  const pages = pageList(plan)
  if (pages.length >= 100) throw Error('Keep up to 100 pages in a project.')
  const id = crypto.randomUUID()
  const canvas = canvasSchema.parse(pageCanvas(plan))
  if (!duplicate) {
    canvas.clips = canvasSchema.parse({
      ...canvas,
      captions: [],
      clips: [
        {
          id: 'Blank canvas',
          kind: 'shape',
          shape: 'rectangle',
          w: 1,
          h: 1,
          hidden: true,
          start: 0,
          frames: 1,
        },
      ],
    }).clips
    canvas.captions = []
    canvas.beatMarkers = []
  }
  const current = pages.findIndex((page) => page.id === (plan.pageId ?? 'page-1'))
  pages.splice(current + 1, 0, {
    id,
    name: duplicate ? pages[current].name.slice(0, 170) + ' copy' : 'Page ' + (pages.length + 1),
    canvas,
  })
  return parsePlan({ ...plan, ...canvas, pages, pageId: id })
}
export function removePage(plan: Plan, id: string): Plan {
  const pages = pageList(plan)
  if (pages.length === 1) throw Error('Keep at least one page.')
  const index = pages.findIndex((page) => page.id === id)
  if (index < 0) throw Error('Page no longer exists.')
  const kept = pages.filter((page) => page.id !== id)
  const nextId =
    plan.pageId === id || !plan.pageId ? kept[Math.min(index, kept.length - 1)].id : plan.pageId
  const next = kept.find((page) => page.id === nextId)!
  return parsePlan({ ...next.canvas, name: plan.name, brand: plan.brand, pages: kept, pageId: nextId })
}
export function movePage(plan: Plan, id: string, direction: -1 | 1): Plan {
  const pages = pageList(plan)
  const index = pages.findIndex((page) => page.id === id),
    target = index + direction
  if (index < 0 || target < 0 || target >= pages.length) return plan
  ;[pages[index], pages[target]] = [pages[target], pages[index]]
  return parsePlan({ ...plan, pages, pageId: plan.pageId ?? 'page-1' })
}
