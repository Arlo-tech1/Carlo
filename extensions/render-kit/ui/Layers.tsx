import { changeLayer } from '../src/edits.ts'
import type { Operation } from '../src/edits.ts'
import { useState } from 'react'
import { ArrowDown, ArrowUp, Diamond, Plus, Trash2, Copy, Scissors, Type } from 'lucide-react'
import type { Inspector } from './Captions.tsx'
import type { Clip, Property } from '../src/plan.ts'
import { properties, animations, easings, effects, channels } from '../src/plan.ts'
import { Select, Field, Switch, IconButton } from './Controls.tsx'

const limits: Record<Property, [number, number]> = {
  x: [-4, 5],
  y: [-4, 5],
  scale: [0.001, 20],
  opacity: [0, 1],
  volume: [0, 4],
  rotation: [-36000, 36000],
}
export function Layers({
  plan: p,
  edit,
  frame,
  seek,
  selected,
  select,
  error,
}: Inspector & { selected: string; select: (s: string) => void }) {
  const [prop, property] = useState<Property>('x')
  const i = Math.max(
    0,
    p.clips.findIndex((c) => c.id === selected),
  )
  const c = p.clips[i],
    at = frame - c.start + c.head
  const inside = at >= c.head && at < c.frames + c.head
  function perform(op: Operation) {
    try {
      const next = changeLayer(p, c.id, op)
      edit({ clips: next.plan.clips })
      select(next.selected)
    } catch {
      error('Check that titles and cues are valid and the edit leaves room for all captions.')
    }
  }
  function update(patch: Partial<Clip>) {
    edit({ clips: p.clips.with(i, { ...c, ...patch }) })
  }
  function move(dir: number) {
    edit({ clips: p.clips.with(i, p.clips[i + dir]).with(i + dir, c) })
  }
  const visual = c.kind !== 'audio',
    audio = c.kind === 'video' || c.kind === 'audio'
  const allowed = properties.filter((k) => (k === 'volume' ? audio : visual))
  const channel = allowed.includes(prop) ? prop : allowed[0]
  const sorted = c.keys.filter((k) => k.property === channel).sort((a, b) => a.at - b.at)
  const field = (k: Property, label: string) => (
    <Field
      label={label}
      min={limits[k][0]}
      max={limits[k][1]}
      step={0.01}
      value={c[k]}
      set={(v) => update({ [k]: v })}
    />
  )
  return (
    <>
      <section>
        <Select
          label="Layer · front to back"
          choices={p.clips.map((c) => c.id).reverse()}
          value={c.id}
          names={p.clips.map((c) => c.id).reverse()}
          set={(id) => {
            select(id)
            seek(p.clips.find((t) => t.id === id)!.start)
          }}
        />
        <div className="ar-row">
          <small>{c.frames} fr</small>
          <span className="ar-push" />
          <IconButton
            label="Add title at playhead"
            click={() => perform({ type: 'title', at: frame, text: 'New title' })}
          >
            <Type />
          </IconButton>
          <IconButton
            label="Split layer"
            disabled={!inside || frame === c.start}
            click={() => perform({ type: 'split', at: frame })}
          >
            <Scissors />
          </IconButton>
          <IconButton label="Duplicate layer" click={() => perform({ type: 'duplicate' })}>
            <Copy />
          </IconButton>
          <IconButton
            label="Delete layer"
            disabled={p.clips.length === 1}
            click={() => perform({ type: 'delete' })}
          >
            <Trash2 />
          </IconButton>
          <IconButton label="Bring forward" disabled={i === p.clips.length - 1} click={() => move(1)}>
            <ArrowUp />
          </IconButton>
          <IconButton label="Send backward" disabled={!i} click={() => move(-1)}>
            <ArrowDown />
          </IconButton>
        </div>
        {visual && <Switch label="Show layer" on={!c.hidden} set={(v) => update({ hidden: !v })} />}
        <div className="ar-row">
          <Field
            label="Start · frame"
            value={c.start}
            set={(start) => perform({ type: 'move', start })}
          />
          <button disabled={!c.head && !c.tail} onClick={() => perform({ type: 'restore' })}>
            Restore edges
          </button>
        </div>
        <div className="ar-row">
          <button
            disabled={!inside || frame === c.start}
            onClick={() => perform({ type: 'trim', from: frame, to: c.start + c.frames })}
          >
            Trim to in
          </button>
          <button
            disabled={!inside || frame + 1 === c.start + c.frames}
            onClick={() => perform({ type: 'trim', from: c.start, to: frame + 1 })}
          >
            Trim to out
          </button>
        </div>
        {c.src && <small>{c.src}</small>}
        {c.kind === 'text' && (
          <>
            <textarea
              aria-label="Title text"
              value={c.text}
              onChange={(e) => update({ text: e.target.value })}
            />
            <div className="ar-row">
              <Field
                label="Size · px"
                min={1}
                max={2000}
                value={c.size}
                set={(size) => update({ size })}
              />
              <label className="ar-field">
                Fill
                <input type="color" value={c.color} onChange={(e) => update({ color: e.target.value })} />
              </label>
            </div>
            <div className="ar-row">
              <Select
                label="Entrance"
                value={c.animation}
                choices={animations}
                set={(animation) => update({ animation, intro: c.intro || Math.min(18, c.frames) })}
              />
              <Field label="Frames" value={c.intro} max={c.frames} set={(intro) => update({ intro })} />
            </div>
          </>
        )}
      </section>
      {visual && (
        <section>
          <h3>Transform</h3>
          <div className="ar-row">
            {field('x', 'X · ratio')}
            {field('y', 'Y · ratio')}
          </div>
          <div className="ar-row">
            {field('scale', 'Scale')}
            {field('rotation', 'Rotation °')}
          </div>
          <div className="ar-row">
            {field('opacity', 'Opacity')}
            {c.kind !== 'text' && (
              <Select
                label="Fit"
                choices={['contain', 'cover']}
                value={c.fit}
                set={(fit) => update({ fit })}
              />
            )}
          </div>
          {c.kind !== 'text' && (
            <>
              <div className="ar-row">
                {(['brightness', 'contrast', 'saturation'] as const).map((k) => (
                  <Field
                    key={k}
                    label={k[0].toUpperCase() + k.slice(1)}
                    value={c[k]}
                    step={0.05}
                    max={3}
                    set={(v) => update({ [k]: v })}
                  />
                ))}
              </div>
              {c.frames >= 2 && (
                <div className="ar-row">
                  <Select
                    label="Transition"
                    choices={effects}
                    value={c.transition}
                    set={(transition) =>
                      update({
                        transition,
                        overlap: transition === 'cut' ? 0 : c.overlap || Math.min(12, c.frames),
                      })
                    }
                  />
                  {c.transition !== 'cut' && (
                    <Field
                      label="Frames"
                      value={c.overlap}
                      min={2}
                      max={c.frames}
                      set={(overlap) => update({ overlap })}
                    />
                  )}
                </div>
              )}
              <small>Transitions reveal this layer over the layers below it.</small>
            </>
          )}
        </section>
      )}
      {audio && (
        <section>
          <h3>Source audio</h3>
          <Switch label="Mute" on={c.mute} set={(mute) => update({ mute })} />
          <div className="ar-row">
            {field('volume', 'Gain')}
            <Field
              label="Pan"
              value={c.pan}
              min={-1}
              max={1}
              step={0.05}
              set={(pan) => update({ pan })}
            />
          </div>
          <div className="ar-row">
            <Field
              label="Fade in · fr"
              value={c.fadeIn}
              max={c.frames - c.fadeOut}
              set={(fadeIn) => update({ fadeIn })}
            />
            <Field
              label="Fade out · fr"
              value={c.fadeOut}
              max={c.frames - c.fadeIn}
              set={(fadeOut) => update({ fadeOut })}
            />
          </div>
        </section>
      )}
      <section>
        <h3>
          <Diamond size={14} /> Keyframes
        </h3>
        <div className="ar-row">
          <Select label="Property" choices={allowed} value={channel} set={property} />
          <button
            disabled={!inside || sorted.some((k) => k.at === at)}
            onClick={() =>
              update({
                keys: [
                  ...c.keys,
                  { property: channel, at, value: channels(c)(channel, at), ease: 'linear' },
                ],
              })
            }
          >
            <Plus /> Add key
          </button>
        </div>
        <small>Keys override the base value. Time starts at the original, untrimmed layer edge.</small>
        {sorted.map((k) => {
          const idx = c.keys.indexOf(k)
          return (
            <div className="ar-row" key={k.at}>
              <button
                className="ar-time"
                disabled={k.at < c.head || k.at >= c.head + c.frames}
                onClick={() => seek(c.start + k.at - c.head)}
              >
                {k.at}f
              </button>
              <Field
                label="Value"
                value={k.value}
                min={limits[channel][0]}
                max={limits[channel][1]}
                step={0.01}
                set={(value) => update({ keys: c.keys.with(idx, { ...k, value }) })}
              />
              <Select
                label="Easing"
                choices={easings}
                value={k.ease}
                set={(ease) => update({ keys: c.keys.with(idx, { ...k, ease }) })}
              />
              <IconButton label="Delete key" click={() => update({ keys: c.keys.toSpliced(idx, 1) })}>
                <Trash2 />
              </IconButton>
            </div>
          )
        })}
      </section>
    </>
  )
}
