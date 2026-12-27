import { Plus, Copy, Trash2, ArrowLeft, ArrowRight } from 'lucide-react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { Plan } from '../src/plan.ts'
import { Director } from './director.ts'
import { addPage, movePage, pageList, removePage, selectPage } from './pages.ts'
export const PagePreview = memo(function PagePreview({ plan, size = 96 }: { plan: Plan; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, show] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) return
    const director = new Director()
    director.canvas = canvas.current!
    void director.setPlan(plan, 0)
    return () => director.destroy()
  }, [plan, visible])
  const scale = size / Math.max(plan.width, plan.height)
  return (
    <canvas
      ref={canvas}
      width={Math.max(1, Math.round(plan.width * scale))}
      height={Math.max(1, Math.round(plan.height * scale))}
      aria-hidden="true"
    />
  )
})
export function Pages({
  plan,
  change,
  error,
}: {
  plan: Plan
  change: (plan: Plan) => void
  error: (message: string) => void
}) {
  const pages = useMemo(() => pageList(plan), [plan]),
    active = plan.pageId ?? pages[0].id
  const selected = pages.find((page) => page.id === active)!,
    index = pages.indexOf(selected)
  function run(fn: () => Plan) {
    try {
      change(fn())
    } catch (cause) {
      error(cause instanceof Error ? cause.message : String(cause))
    }
  }
  return (
    <section className="workspace-pages" aria-label="Pages">
      <div className="page-list" role="group" aria-label="Project pages">
        {pages.map((page, i) => (
          <button
            key={page.id}
            className="page-choice"
            aria-pressed={page.id === active}
            onClick={() => {
              if (page.id !== active) run(() => selectPage(plan, page.id))
            }}
          >
            <span className="page-mini" style={{ background: page.canvas.background }} aria-hidden="true">
              <PagePreview plan={page.canvas} />
            </span>
            <span>
              {i + 1}. {page.name}
            </span>
          </button>
        ))}
        <button onClick={() => run(() => addPage(plan))} disabled={pages.length >= 100}>
          <Plus /> Add page
        </button>
      </div>
      <details className="page-options">
        <summary>Page actions</summary>
        <div className="page-actions">
          <label>
            Page name
            <input
              key={active + ':' + selected.name}
              aria-label="Page name"
              defaultValue={selected.name}
              maxLength={180}
              onBlur={(event) => {
                const name = event.currentTarget.value.trim()
                if (name && name !== selected.name)
                  change({
                    ...plan,
                    pageId: active,
                    pages: pages.map((page) => (page.id === active ? { ...page, name } : page)),
                  })
                else event.currentTarget.value = selected.name
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
                if (event.key === 'Escape') {
                  event.currentTarget.value = selected.name
                  event.currentTarget.blur()
                }
              }}
            />
          </label>
          <button
            aria-label="Move page left"
            title="Move page left"
            disabled={!index}
            onClick={() => run(() => movePage(plan, active, -1))}
          >
            <ArrowLeft />
          </button>
          <button
            aria-label="Move page right"
            title="Move page right"
            disabled={index === pages.length - 1}
            onClick={() => run(() => movePage(plan, active, 1))}
          >
            <ArrowRight />
          </button>
          <button onClick={() => run(() => addPage(plan, true))} disabled={pages.length >= 100}>
            <Copy /> Duplicate page
          </button>
          <button onClick={() => run(() => removePage(plan, active))} disabled={pages.length === 1}>
            <Trash2 /> Delete page
          </button>
        </div>
      </details>
    </section>
  )
}
