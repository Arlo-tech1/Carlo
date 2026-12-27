import { shapes, shapePath } from '../src/shapes.ts'
import { useEffect, useRef } from 'react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Search,
  X,
  LayoutGrid,
  List,
  Plus,
  Film,
  Image,
  AudioLines,
  ArrowRight,
  FolderOpen,
} from 'lucide-react'
import type { Plan, Clip } from '../src/plan.ts'
import { effects, seconds } from '../src/plan.ts'
import { IconButton } from './Controls.tsx'
import type { Previews } from './previews.ts'
import { time } from './previews.ts'
import { Waveform } from './Waveform.tsx'
import { templates, designPlan } from './design.ts'
import { PagePreview } from './Pages.tsx'
import type { AddTool } from './Workspace.tsx'
const previewsById = new Map(templates.map((item) => [item.id, designPlan(item.id, '')]))
const styles = ['none', 'rise', 'typewriter', 'tracking', 'pop', 'fade', 'slide'] as const
const names = ['Plain text', 'Rise up', 'Typewriter', 'Wide tracking', 'Pop in', 'Soft fade', 'Slide in']
export function Library({
  visible,
  plan,
  previews,
  selected,
  select,
  add,
  children,
  close,
  transition,
  title,
  page,
  shape,
  template,
}: {
  visible: boolean
  page: AddTool
  shape: (kind: NonNullable<Clip['shape']>, frame?: boolean) => void
  template?: (id: string) => void
  plan: Plan
  previews: Previews
  selected: string
  select: (c: Clip) => void
  add: (c: Clip) => void
  children: ReactNode
  close: () => void
  transition: (effect: Clip['transition']) => void
  title: (style: Clip['animation']) => void
}) {
  const [queries, setQueries] = useState<Partial<Record<AddTool, string>>>({}),
    [open, find] = useState(true),
    [list, show] = useState(false)
  const query = queries[page] ?? ''
  const search = (value: string) => setQueries((old) => ({ ...old, [page]: value }))
  const seen = new Set<string>()
  const current = plan.clips.find((c) => c.id === selected)
  const items = !visible
    ? []
    : plan.clips.filter((c) => {
        const source = c.kind + '/' + c.src
        if (!c.src || seen.has(source) || (page === 'Audio' && c.kind !== 'audio')) return false
        seen.add(source)
        return c.id.toLowerCase().includes(query.toLowerCase())
      })
  return (
    <div className="library" aria-label={page + ' library'}>
      <div className="task-heading">
        <h2>{page}</h2>
        <button onClick={close} aria-label="Close media">
          <X />
        </button>
      </div>
      <div className="media-actions" hidden={!['Media', 'Audio'].includes(page)}>
        {children}
        <span className="ar-push" />
        <IconButton
          click={() => {
            find(!open)
            search('')
          }}
          active={open}
          label="Search media"
        >
          <Search />
        </IconButton>
        <IconButton click={() => show(!list)} label={list ? 'Grid view' : 'List view'}>
          {list ? <LayoutGrid /> : <List />}
        </IconButton>
      </div>
      {(open || !['Media', 'Audio'].includes(page)) && (
        <input
          type="search"
          aria-label="Search assets"
          placeholder="Search by name"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className="lib-scroll">
        {!visible ? null : page === 'Templates' ? (
          <>
            <p>Start a separate project from a design template.</p>
            <div className="template-list">
              {templates
                .filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
                .map((item) => (
                  <button
                    key={item.id}
                    disabled={!template}
                    onClick={() => template?.(item.id)}
                    className="template-tile"
                  >
                    <span className="template-view" style={{ background: item.background }}>
                      <PagePreview plan={previewsById.get(item.id)!} size={280} />
                    </span>
                    {item.name}
                    <small>
                      {item.width} × {item.height}
                    </small>
                  </button>
                ))}
            </div>
          </>
        ) : page === 'Elements' ? (
          <>
            <h3>Frames</h3>
            <p>Add an outline frame. For photos, choose Effects → Photo frame.</p>
            <div className="tool-grid">
              {shapes
                .filter(
                  (kind) =>
                    ['rounded', 'ellipse', 'arch', 'heart', 'star', 'diamond'].includes(kind) &&
                    kind.includes(query.toLowerCase()),
                )
                .map((kind) => (
                  <button key={kind} onClick={() => shape(kind, true)}>
                    <ShapePreview shape={kind} frame />
                    {kind} frame
                  </button>
                ))}
            </div>
            <h3>Add shape</h3>
            <div className="tool-grid">
              {shapes
                .filter((kind) => kind.includes(query.toLowerCase()))
                .map((kind) => (
                  <button key={kind} onClick={() => shape(kind)}>
                    <ShapePreview shape={kind} />
                    {kind[0].toUpperCase() + kind.slice(1)}
                  </button>
                ))}
            </div>
          </>
        ) : page === 'Text' ? (
          <>
            <h3>{plan.design ? 'Add text' : 'Add text at playhead'}</h3>
            <div className="tool-grid">
              {styles.map(
                (s, i) =>
                  names[i].toLowerCase().includes(query.toLowerCase()) && (
                    <button key={s} className={'type-preview ' + s} onClick={() => title(s)}>
                      <strong>Aa</strong>
                      {names[i]}
                    </button>
                  ),
              )}
            </div>
          </>
        ) : page === 'Transitions' ? (
          <>
            <h3>Clip entrance</h3>
            <small>
              {current && ['image', 'video'].includes(current.kind)
                ? 'Apply to ' + current.id
                : 'Select a video or image on the timeline.'}
            </small>
            <div className="tool-grid">
              {effects
                .filter((t) => t.includes(query.toLowerCase()))
                .map((t) => (
                  <button
                    key={t}
                    disabled={!current || !['image', 'video'].includes(current.kind) || current.frames < 2}
                    aria-pressed={current?.transition === t}
                    onClick={() => transition(t)}
                  >
                    <span className={'effect ' + t}>
                      <ArrowRight />
                    </span>
                    {t[0].toUpperCase() + t.slice(1)}
                  </button>
                ))}
            </div>
            <small>Overlap two clips to reveal the incoming shot over the previous one.</small>
          </>
        ) : (
          <>
            <div className="bin-heading">
              <h3>{page === 'Media' ? 'Project media' : 'Audio clips'}</h3>
              <small>{items.length}</small>
            </div>
            <div className={'media-items' + (list ? ' list' : '')}>
              {items.map((c) => {
                const { poster, peaks, width, height, duration } = previews.get(c.src!) || {}
                const Icon = c.kind === 'video' ? Film : c.kind === 'image' ? Image : AudioLines
                const n = c.frames + c.head + c.tail
                return (
                  <div key={c.id} className={'asset ' + (current?.src === c.src ? 'picked' : '')}>
                    <button
                      className="asset-open"
                      aria-label={'Locate ' + c.id}
                      title={'Show ' + c.id + ' on timeline'}
                      onClick={() => select(c)}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'copy'
                        e.dataTransfer.setData('application/x-arlo-clip', c.id)
                      }}
                    >
                      <span className={'asset-art ' + c.kind}>
                        {poster ? (
                          <img alt="" src={poster} draggable={false} />
                        ) : peaks ? (
                          <Waveform peaks={peaks} />
                        ) : (
                          <Icon />
                        )}
                        <i>
                          <Icon />
                        </i>
                        <em>
                          {seconds(n, plan.rate) < 1 ? seconds(n, plan.rate).toFixed(2) + 's' : time(n, plan)}
                        </em>
                      </span>
                      <span className="asset-label">{c.id}</span>
                      {(width || duration) && (
                        <small className="asset-label">
                          {width && height ? width + ' × ' + height : ''}
                          {duration ? (width ? ' · ' : '') + duration.toFixed(1) + ' s source' : ''}
                        </small>
                      )}
                    </button>
                    <button
                      className="asset-add"
                      aria-label={'Insert ' + c.id + ' at playhead'}
                      title="Insert at playhead"
                      onClick={() => add(c)}
                    >
                      <Plus />
                    </button>
                  </div>
                )
              })}
            </div>
            {!items.length && (
              <div className="bin-empty">
                <FolderOpen />
                <strong>
                  {query ? 'No matches' : page === 'Audio' ? 'No audio clips' : 'Your media goes here'}
                </strong>
                <small>{query ? 'Try another name.' : 'Import files or drop them into the editor.'}</small>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function ShapePreview({ shape, frame = false }: { shape: (typeof shapes)[number]; frame?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, 88, 64)
    ctx.save()
    ctx.translate(44, 32)
    shapePath(ctx, shape, 52, 44)
    const g = ctx.createLinearGradient(-26, -22, 26, 22)
    g.addColorStop(0, '#7c3aed')
    g.addColorStop(1, '#fb7185')
    ctx.fillStyle = g
    ctx.strokeStyle = '#7c3aed'
    ctx.lineWidth = 3
    if (frame) ctx.stroke()
    else ctx.fill()
    ctx.restore()
  }, [shape, frame])
  return <canvas ref={ref} width={88} height={64} aria-hidden="true" />
}
