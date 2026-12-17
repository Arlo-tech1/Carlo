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
} from 'lucide-react'
import { Field, Select, Switch, IconButton } from './Controls.tsx'
import { address, ingest, browserBuild } from './browserStorage.ts'
import { infer } from './inference.ts'
import { unique } from './cut.ts'
import { shapeClip } from './design.ts'
import { duration } from '../src/plan.ts'
import type { Clip, Plan } from '../src/plan.ts'
import type { Inspector } from './Captions.tsx'
import type { Operation } from '../src/edits.ts'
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
}: Omit<Inspector, 'error'> & {
  selected: string
  select: (s: string) => void
  action: (o: Operation) => void
  undo?: () => void
  redo?: () => void
}) {
  const c = p.clips.find((v) => v.id === selected) ?? p.clips[0]
  const i = p.clips.indexOf(c)
  function move(d: number) {
    edit({ clips: p.clips.with(i, p.clips[i + d]).with(i + d, c) })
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
        <IconButton label="Move up" disabled={i === p.clips.length - 1 || c.locked} click={() => move(1)}>
          <ArrowUp />
        </IconButton>
        <IconButton label="Move down" disabled={i === 0 || c.locked} click={() => move(-1)}>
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
          disabled={c.id === 'Blank canvas' || c.locked}
          click={() => action({ type: 'delete' })}
        >
          <Trash2 />
        </IconButton>
        {[...p.clips].reverse().map((v) => (
          <div key={v.id} className={'design-item' + (c === v ? ' active' : '')}>
            <button
              aria-label={'Select layer ' + v.id}
              onClick={() => {
                select(v.id)
                if (frame < v.start || frame >= v.start + v.frames) seek(v.start)
              }}
            >
              <i style={{ background: v.color }} />
              {v.id}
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
}: {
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
      {c.kind === 'shape' && (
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
      {(plan.design || c.kind === 'image' || c.kind === 'video') && (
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
      {browserBuild && c.kind === 'image' && (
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
