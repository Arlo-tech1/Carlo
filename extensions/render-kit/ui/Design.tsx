import { useState, useRef, useEffect } from 'react'
import {
  Square,
  Circle,
  Triangle,
  Type,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Undo2,
  Redo2,
  Layers,
  Copy,
  Trash2,
  Scissors,
  Lock,
  LockOpen,
  Group,
  Ungroup,
  AlignCenter,
  AlignCenterVertical,
  SquareDashedMousePointer,
} from 'lucide-react'
import { Field, Select, Switch, IconButton } from './Controls.tsx'
import { address, ingest, browserBuild } from './browserStorage.ts'
import { infer } from './inference.ts'
import { unique } from './cut.ts'
import { shapeClip } from './design.ts'
import { duration, layer } from '../src/plan.ts'
import { positionClip } from './timeline.ts'
import type { Clip, Plan } from '../src/plan.ts'
import type { Inspector } from './Captions.tsx'
import type { Operation } from '../src/edits.ts'
import type { EditTask } from './Workspace.tsx'
export function DesignRail({
  plan: p,
  edit,
  selected,
  select,
  frame,
  action,
  undo,
  redo,
  seek,
  picked,
  group,
  multiMode,
  multiple,
}: Omit<Inspector, 'error'> & {
  selected: string
  select: (s: string, add?: boolean) => void
  action: (o: Operation) => void
  undo?: () => void
  redo?: () => void
  picked: Clip[]
  group: (op: 'group' | 'ungroup' | 'lock' | 'unlock') => void
  multiMode: boolean
  multiple: (value: boolean) => void
}) {
  const c = p.clips.find((v) => v.id === selected) ?? p.clips[0]
  const [filter, setFilter] = useState('')
  const i = p.clips.indexOf(c)
  function move(d: number) {
    edit({ clips: p.clips.with(i, p.clips[i + d]).with(i + d, c) })
  }
  function align(axis: 'x' | 'y') {
    if (picked.some((v) => v.locked)) return
    const clips = p.clips.map((v) =>
      picked.includes(v)
        ? positionClip(
            v,
            frame,
            axis === 'x' ? 0.5 : layer(v, frame).x,
            axis === 'y' ? 0.5 : layer(v, frame).y,
          )
        : v,
    )
    edit({ clips })
  }
  function distribute(axis: 'x' | 'y') {
    if (picked.length < 3 || picked.some((v) => v.locked)) return
    const order = [...picked].sort((a, b) => layer(a, frame)[axis] - layer(b, frame)[axis])
    const start = layer(order[0], frame)[axis],
      end = layer(order.at(-1)!, frame)[axis]
    edit({
      clips: p.clips.map((v) => {
        const i = order.indexOf(v)
        if (i < 1 || i === order.length - 1) return v
        const target = start + ((end - start) * i) / (order.length - 1)
        return positionClip(
          v,
          frame,
          axis === 'x' ? target : layer(v, frame).x,
          axis === 'y' ? target : layer(v, frame).y,
        )
      }),
    })
  }
  function shape(kind: Clip['shape']) {
    const id = unique(p, kind!)
    edit({ clips: shapeClip(p, id, kind, 0, duration(p)) })
    select(id)
  }
  return (
    <div className="design-rail">
      <div className="ar-row">
        <IconButton label="Undo" disabled={!undo} click={() => undo?.()}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo" disabled={!redo} click={() => redo?.()}>
          <Redo2 />
        </IconButton>
        <button onClick={() => shape('rectangle')}>
          <Square />
          Rectangle
        </button>
        <button onClick={() => shape('ellipse')}>
          <Circle />
          Ellipse
        </button>
        <button onClick={() => shape('triangle')}>
          <Triangle />
          Triangle
        </button>
        <button onClick={() => action({ type: 'title', text: 'New title', at: frame })}>
          <Type />
          Text
        </button>
        <span className="ar-push" />
        <label className="ar-row">
          Background{' '}
          <input
            type="color"
            aria-label="Canvas background"
            value={p.background}
            onChange={(e) => edit({ background: e.target.value, transparent: false })}
          />
        </label>
        <Switch
          label="Transparent PNG"
          on={!!p.transparent}
          set={(transparent) => edit({ transparent })}
        />
      </div>
      <div className="ar-row">
        <Layers />
        <strong>Layer stack</strong>
        <small>Shift-click layers to select together</small>
        <IconButton label="Select multiple layers" active={multiMode} click={() => multiple(!multiMode)}>
          <SquareDashedMousePointer />
        </IconButton>
        {picked.length > 1 && (
          <button
            disabled={!picked.length || picked.some((v) => v.locked)}
            aria-label={
              picked.every((v) => v.group && v.group === picked[0].group)
                ? 'Ungroup layers'
                : 'Group layers'
            }
            onClick={() =>
              group(picked.every((v) => v.group && v.group === picked[0].group) ? 'ungroup' : 'group')
            }
          >
            {picked.every((v) => v.group && v.group === picked[0].group) ? <Ungroup /> : <Group />}
            {picked.length}
          </button>
        )}
        <IconButton
          label={picked.some((v) => v.locked) ? 'Unlock position' : 'Lock position'}
          disabled={!picked.length}
          click={() => group(picked.some((v) => v.locked) ? 'unlock' : 'lock')}
        >
          {picked.some((v) => v.locked) ? <Lock /> : <LockOpen />}
        </IconButton>
        <IconButton
          label="Center horizontally"
          disabled={picked.some((v) => v.locked)}
          click={() => align('x')}
        >
          <AlignCenter />
        </IconButton>
        <IconButton
          label="Center vertically"
          disabled={picked.some((v) => v.locked)}
          click={() => align('y')}
        >
          <AlignCenterVertical />
        </IconButton>
        {picked.length > 2 && (
          <>
            <button disabled={picked.some((v) => v.locked)} onClick={() => distribute('x')}>
              Space across
            </button>
            <button disabled={picked.some((v) => v.locked)} onClick={() => distribute('y')}>
              Space down
            </button>
          </>
        )}
        <IconButton
          label="Move up"
          disabled={!selected || i === p.clips.length - 1 || c.locked}
          click={() => move(1)}
        >
          <ArrowUp />
        </IconButton>
        <IconButton label="Move down" disabled={!selected || i === 0 || c.locked} click={() => move(-1)}>
          <ArrowDown />
        </IconButton>
        <IconButton
          label="Duplicate layer"
          disabled={c.locked}
          click={() => action({ type: 'duplicate' })}
        >
          <Copy />
        </IconButton>
        <IconButton
          label="Remove layer"
          disabled={!selected || c.id === 'Blank canvas' || c.locked}
          click={() => action({ type: 'delete' })}
        >
          <Trash2 />
        </IconButton>
        <input
          aria-label="Filter layers"
          type="search"
          placeholder="Find layer"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {filter && !p.clips.some((v) => v.id.toLowerCase().includes(filter.toLowerCase())) && (
          <small>No matching layers</small>
        )}
        {[...p.clips]
          .reverse()
          .filter((v) => v.id.toLowerCase().includes(filter.toLowerCase()))
          .map((v) => (
            <div key={v.id} className={'design-item' + (picked.includes(v) ? ' active' : '')}>
              <button
                aria-label={'Select layer ' + v.id}
                aria-pressed={picked.includes(v)}
                aria-current={selected === v.id || undefined}
                onClick={(e) => {
                  select(v.id, e.shiftKey || e.metaKey || e.ctrlKey || multiMode)
                  if (frame < v.start || frame >= v.start + v.frames) seek(v.start)
                }}
              >
                <i style={{ background: v.color }} />
                {v.id}
                {v.locked ? <Lock size={12} /> : v.group ? <Group size={12} /> : null}
              </button>
              <IconButton
                label={'Visibility ' + v.id}
                disabled={v.locked}
                click={() =>
                  edit({ clips: p.clips.map((a) => (a === v ? { ...v, hidden: !v.hidden } : a)) })
                }
              >
                {v.hidden ? <EyeOff /> : <Eye />}
              </IconButton>
            </div>
          ))}
      </div>
    </div>
  )
}
export function DesignTools({
  c,
  update,
  error,
  plan,
  tool = 'all',
}: {
  tool?: EditTask
  c: Clip
  update: (patch: Partial<Clip>) => void
  error: (s: string) => void
  plan: Plan
}) {
  const [busy, status] = useState('')
  const [result, show] = useState<Blob>()
  const controller = useRef<AbortController | undefined>(undefined)
  const active = useRef(c)
  active.current = c
  useEffect(() => {
    status('')
    show(undefined)
    return () => controller.current?.abort()
  }, [c.src])
  async function remove() {
    const job = new AbortController()
    controller.current = job
    status('Opening photo…')
    try {
      const photo = await (await fetch(await address(c.src!))).blob()
      const result = await infer<Blob>({ task: 'portrait', photo }, job.signal, status)
      if (!job.signal.aborted) show(result)
    } catch (e) {
      if (!job.signal.aborted) error((e as Error).message)
    } finally {
      if (!job.signal.aborted) status('')
    }
  }
  const preview = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (result && preview.current) {
      const url = URL.createObjectURL(result)
      preview.current.src = url
      return () => URL.revokeObjectURL(url)
    }
  }, [result])
  async function apply() {
    if (!result) return
    const file = new File([result], 'Cutout.png', { type: 'image/png' })
    try {
      const asset = await ingest(file)
      if (active.current === c && !controller.current?.signal.aborted) update({ src: asset.src })
    } catch (e) {
      error((e as Error).message)
    }
  }
  return (
    <>
      {['all', 'crop'].includes(tool) && ['image', 'video'].includes(c.kind) && (
        <details className="tool-options" data-layer-tool="crop" open={tool === 'crop' || undefined}>
          <summary>Crop source</summary>
          <small>
            Trim the source edges, then fit the remaining picture to the canvas. Original media stays
            intact.
          </small>
          <fieldset disabled={c.locked} style={{ border: 0, padding: 0, minWidth: 0 }}>
            {(['x', 'y'] as const).map((axis) => {
              const crop = c.crop ?? { x: 0, y: 0, width: 1, height: 1 }
              const span = axis === 'x' ? 'width' : 'height'
              const start = crop[axis],
                end = 1 - start - crop[span]
              return (
                <div className="ar-row" key={axis}>
                  <Field
                    label={axis === 'x' ? 'Crop left %' : 'Crop top %'}
                    value={Math.round(start * 100)}
                    max={Math.floor((0.950001 - end) * 100)}
                    set={(v) =>
                      update({
                        crop: {
                          ...crop,
                          [axis]: v / 100,
                          [span]: Number((1 - end - v / 100).toFixed(6)),
                        },
                      })
                    }
                  />
                  <Field
                    label={axis === 'x' ? 'Crop right %' : 'Crop bottom %'}
                    value={Math.round(end * 100)}
                    max={Math.floor((0.950001 - start) * 100)}
                    set={(v) =>
                      update({ crop: { ...crop, [span]: Number((1 - start - v / 100).toFixed(6)) } })
                    }
                  />
                </div>
              )
            })}
            <button disabled={!c.crop} onClick={() => update({ crop: undefined })}>
              Reset crop
            </button>
          </fieldset>
        </details>
      )}
      {['all', 'shape'].includes(tool) && c.kind === 'shape' && (
        <>
          <div className="ar-row">
            <Select
              label="Shape"
              choices={['rectangle', 'ellipse', 'triangle']}
              value={c.shape!}
              set={(shape) => update({ shape })}
            />
            <label className="ar-field">
              Fill
              <input
                type="color"
                aria-label="Shape fill"
                value={c.color}
                onChange={(e) => update({ color: e.target.value })}
              />
            </label>
          </div>
          <div className="ar-row">
            <Field label="Width" value={c.w!} min={1} max={16384} set={(w) => update({ w })} />
            <Field label="Height" value={c.h!} min={1} max={16384} set={(h) => update({ h })} />
          </div>
        </>
      )}
      {['all', 'appearance'].includes(tool) &&
        (plan.design || c.kind === 'image' || c.kind === 'video') && (
          <div className="ar-row">
            <Select
              label="Blend mode"
              choices={[
                'source-over',
                'multiply',
                'screen',
                'overlay',
                'soft-light',
                'darken',
                'lighten',
                'difference',
              ]}
              value={c.blend ?? 'source-over'}
              names={[
                'Normal',
                'Multiply',
                'Screen',
                'Overlay',
                'Soft light',
                'Darken',
                'Lighten',
                'Difference',
              ]}
              set={(blend) => update({ blend })}
            />
            {['image', 'video'].includes(c.kind) && (
              <Select
                label="Mask"
                value={c.mask ?? 'none'}
                choices={['none', 'circle', 'rounded', 'diamond', 'oval']}
                set={(mask) => update({ mask })}
              />
            )}
          </div>
        )}
      {['all', 'appearance'].includes(tool) && browserBuild && c.kind === 'image' && (
        <details className="tool-options">
          <summary>
            <Scissors />
            Portrait cutout
          </summary>
          <small>
            Works best with one person. MODNet runs on this device. First use downloads the model and
            runtime.
          </small>
          {busy ? (
            <button
              onClick={() => {
                controller.current?.abort()
                status('')
              }}
            >
              Cancel · {busy}
            </button>
          ) : result ? (
            <>
              <img className="cutout-preview" ref={preview} alt="Portrait cutout preview" />
              <div className="ar-row">
                <button onClick={apply}>Apply cutout</button>
                <button onClick={() => show(undefined)}>Discard</button>
              </div>
            </>
          ) : (
            <button disabled={c.locked} onClick={remove}>
              Remove background
            </button>
          )}
        </details>
      )}
    </>
  )
}
