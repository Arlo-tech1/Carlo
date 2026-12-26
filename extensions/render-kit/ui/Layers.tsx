import { ElementStyle } from './ElementStyle.tsx'
import { DesignTools } from './Design.tsx'
import { TypeTools } from './TypeTools.tsx'
import { GradePanel } from './Grade.tsx'
import { Tempo } from './Tempo.tsx'
import { KeyGraph } from './KeyGraph.tsx'
import {
  AnimationClipboard,
  EasingEditor,
  StaggerControls,
  MaskControls,
  maskRanges,
} from './AnimationExtras.tsx'
import { canAddKeyframe, keyframeProperties, positionClip } from './timeline.ts'
import { changeLayer } from '../src/edits.ts'
import type { Operation } from '../src/edits.ts'
import {
  ArrowDown,
  ArrowUp,
  Diamond,
  Plus,
  RotateCcw,
  ChevronDown,
  Scaling,
  Palette,
  Trash2,
  Lock,
  EyeOff,
} from 'lucide-react'
import type { Inspector } from './Captions.tsx'
import type { Clip, Property } from '../src/plan.ts'
import { animations, easings, effects, channels, layer } from '../src/plan.ts'
import { Select, Field, Switch, IconButton } from './Controls.tsx'
import type { EditTask } from './Workspace.tsx'

const limits: Record<Property, readonly [number, number]> = {
  x: [-4, 5],
  y: [-4, 5],
  scale: [0.001, 20],
  opacity: [0, 1],
  volume: [0, 4],
  rotation: [-36000, 36000],
  ...maskRanges,
}
export function Layers({
  arrange,
  plan: p,
  edit,
  frame,
  seek,
  selected,
  picked,
  select,
  error,
  openFonts,
  openComposition,
  keyProperty,
  setKeyProperty,
  tool = 'all',
}: Inspector & {
  arrange: (action: 'center-x' | 'center-y' | 'front' | 'back' | 'forward' | 'backward') => void
  selected: string
  picked: Clip[]
  select: (s: string) => void
  openFonts: () => void
  openComposition?: string
  keyProperty: Property
  setKeyProperty: (property: Property) => void
  tool?: EditTask
}) {
  const show = (...tools: EditTask[]) => tool === 'all' || tools.includes(tool)
  const i = Math.max(
    0,
    p.clips.findIndex((c) => c.id === selected),
  )
  const visibleLayers = p.clips.filter((clip) =>
    openComposition ? clip.sceneParent === openComposition : !clip.sceneParent,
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
  const allowed = keyframeProperties(c)
  const channel = allowed.includes(keyProperty) ? keyProperty : allowed[0]
  const sorted = c.keys.filter((k) => k.property === channel).sort((a, b) => a.at - b.at)
  function slider(
    key: 'scale' | 'opacity' | 'brightness' | 'contrast' | 'saturation',
    label: string,
    max: number,
  ) {
    const anim = key === 'scale' || key === 'opacity' ? key : null
    const keyed = anim && c.keys.some((k) => k.property === anim)
    const v = anim && keyed ? channels(c)(anim, at) : c[key]
    const apply = (value: number) => {
      if (anim && keyed && inside) {
        const existing = c.keys.find((k) => k.property === anim && k.at === at)
        update({
          keys: existing
            ? c.keys.map((k) => (k === existing ? { ...k, value } : k))
            : [...c.keys, { at, property: anim, value, ease: 'smooth' }],
        })
      } else update({ [key]: value })
    }
    const min = key === 'scale' ? 1 : 0
    const hi = Math.max(max, Math.ceil(v * 100))
    return (
      <div className="control-line">
        <label htmlFor={'slide-' + key}>
          {label}
          {keyed && (
            <Diamond size={10} fill="currentColor">
              <title>Keyframed</title>
            </Diamond>
          )}
        </label>
        <input
          id={'slide-' + key}
          type="range"
          min={min}
          max={hi}
          value={Math.round(v * 100)}
          disabled={!!keyed && !inside}
          style={{ '--pct': ((v * 100 - min) / (hi - min)) * 100 + '%' } as React.CSSProperties}
          onDoubleClick={() => {
            if (!keyed || inside) apply(1)
          }}
          onChange={(e) => apply(Number(e.target.value) / 100)}
        />
        <div className="value-percent">
          <Field
            label={label + ' percentage'}
            min={min}
            max={key === 'scale' ? 2000 : max}
            value={Math.round(v * 100)}
            set={(v) => {
              if (!keyed || inside) apply(v / 100)
            }}
          />
          <span>%</span>
        </div>
      </div>
    )
  }
  const position = channels(c)
  function setPosition(axis: 'x' | 'y', v: number) {
    if (!inside) return update({ [axis]: v / 100 })
    update(
      positionClip(
        c,
        frame,
        axis === 'x' ? v / 100 : position('x', at),
        axis === 'y' ? v / 100 : position('y', at),
      ),
    )
  }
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
  function openLayer(id: string) {
    const clip = p.clips.find((item) => item.id === id)
    if (!clip) return
    select(id)
    if (frame < clip.start || frame >= clip.start + clip.frames) seek(clip.start)
  }
  const keyframes = (
    <section data-layer-tool="keyframes" aria-label="Keyframes">
      <h3>
        <Diamond size={14} /> Keyframes
      </h3>
      <div className="ar-row">
        <Select label="Property" choices={allowed} value={channel} set={setKeyProperty} />
        <button
          disabled={!canAddKeyframe(c, channel, at)}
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
      {!!sorted.length && (
        <div className="ar-row">
          {[-1, 1].map((direction) => {
            const key = (direction < 0 ? sorted.toReversed() : sorted).find(
              (k) => (k.at - at) * direction > 0 && k.at >= c.head && k.at < c.head + c.frames,
            )
            return (
              <button
                key={direction}
                disabled={!key}
                onClick={() => key && seek(c.start + key.at - c.head)}
              >
                {direction < 0 ? 'Previous key' : 'Next key'}
              </button>
            )
          })}
        </div>
      )}
      {c.id === 'Blank canvas' && <small>Add a layer to start animating.</small>}
      <AnimationClipboard clip={c} at={at} update={update} error={error} />
      <KeyGraph clip={c} keys={sorted} update={update} limits={[...limits[channel]]} seek={seek} />
      <EasingEditor clip={c} keys={sorted} at={at} update={update} />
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
              set={(ease) => update({ keys: c.keys.with(idx, { ...k, ease, curve: undefined }) })}
            />
            <IconButton label="Delete key" click={() => update({ keys: c.keys.toSpliced(idx, 1) })}>
              <Trash2 />
            </IconButton>
          </div>
        )
      })}
    </section>
  )
  return (
    <>
      {visual && show('style') && <ElementStyle clip={c} update={update} />}
      {show('keyframes') && p.motionGraphics && !p.design && keyframes}
      {show('text', 'shape', 'crop', 'appearance', 'adjust', 'timing') && (
        <section>
          {tool === 'all' && (
            <>
              <Select
                label="Selected layer"
                choices={visibleLayers.map((c) => c.id).reverse()}
                value={c.id}
                names={visibleLayers.map((c) => c.id).reverse()}
                set={openLayer}
              />
              {!p.design && (
                <details className="tool-options editor-layer-stack">
                  <summary>Layer stack</summary>
                  <ul aria-label="Layer stack">
                    {visibleLayers.toReversed().map((clip) => (
                      <li key={clip.id}>
                        <button
                          type="button"
                          aria-pressed={picked.includes(clip)}
                          aria-current={selected === clip.id || undefined}
                          onClick={() => openLayer(clip.id)}
                        >
                          <span>{clip.id}</span>
                          <small>{clip.kind}</small>
                          {clip.hidden && <EyeOff aria-label="Hidden" />}
                          {clip.locked && <Lock aria-label="Locked" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <label className="ar-field">
                Layer name
                <input
                  key={c.id}
                  defaultValue={c.id}
                  maxLength={200}
                  disabled={c.locked || c.id === 'Blank canvas'}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') e.currentTarget.value = c.id
                    if (['Enter', 'Escape'].includes(e.key)) e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const id = e.target.value.trim()
                    if (id === c.id) return
                    if (
                      !id ||
                      ['Blank canvas', 'Starter title'].includes(id) ||
                      p.clips.some((item) => item.id === id)
                    ) {
                      e.target.value = c.id
                      error('Choose a unique layer name.')
                      return
                    }
                    update({ id })
                    select(id)
                  }}
                />
              </label>
            </>
          )}
          {visual && show('appearance') && (
            <MaskControls clip={c} values={layer(c, frame)} update={update} />
          )}
          {visual && <DesignTools key={c.id} tool={tool} plan={p} c={c} update={update} error={error} />}
          {c.locked && <small>Position locked. Use the layer lock control to unlock.</small>}
          {show('adjust') && (c.kind === 'image' || c.kind === 'video') && (
            <GradePanel key={c.id} clip={c} update={update} error={error} />
          )}
          {audio && show('timing') && (
            <Tempo key={c.id + c.speed} plan={p} edit={edit} error={error} clip={c} select={select} />
          )}
          {c.kind === 'text' && show('text') && (
            <>
              <div className="ar-row">
                <Select
                  label="Text alignment"
                  choices={['left', 'center', 'right']}
                  value={c.align ?? 'center'}
                  set={(align) => update({ align })}
                />
                <Field
                  label="Line height"
                  min={0.5}
                  max={3}
                  step={0.05}
                  value={c.lineHeight ?? 1.24}
                  set={(lineHeight) => update({ lineHeight })}
                />
              </div>
              <StaggerControls clip={c} update={update} />
              <TypeTools key={c.id} c={c} update={update} error={error} openFonts={openFonts} />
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
                  <input
                    type="color"
                    value={c.color}
                    onChange={(e) => update({ color: e.target.value })}
                  />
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
      )}
      {visual && show('position', 'adjust', 'crop') && (
        <section data-layer-tool="position">
          <div hidden={!show('position') || (tool === 'position' && picked.length > 1)}>
            <div className="ar-row">
              <h3>
                <Scaling />
                Transform
              </h3>
              <span className="ar-push" />
              <IconButton
                label="Reset transform and motion keys"
                click={() =>
                  update({
                    x: 0.5,
                    y: 0.5,
                    scale: 1,
                    rotation: 0,
                    opacity: 1,
                    keys: c.keys.filter((k) => k.property === 'volume'),
                  })
                }
              >
                <RotateCcw />
              </IconButton>
            </div>
            {slider('scale', 'Scale', 300)}
            {slider('opacity', 'Opacity', 100)}
            <div className="ar-row positions">
              <Field
                label="Position X"
                min={-400}
                max={500}
                step={0.1}
                value={position('x', at) * 100}
                set={(v) => setPosition('x', v)}
              />
              <Field
                label="Position Y"
                min={-400}
                max={500}
                step={0.1}
                value={position('y', at) * 100}
                set={(v) => setPosition('y', v)}
              />
              {field('rotation', 'Rotation °')}
            </div>
          </div>
          {(c.kind === 'image' || c.kind === 'video') && (
            <>
              <div className="ar-row">
                <Select
                  label="Fit"
                  choices={['contain', 'cover']}
                  value={c.fit}
                  set={(fit) => update({ fit })}
                />
              </div>
              <div hidden={!show('adjust')}>
                <div className="ar-row">
                  <h3>
                    <Palette />
                    Adjust
                  </h3>
                  <span className="ar-push" />
                  <IconButton
                    label="Reset color"
                    click={() => update({ brightness: 1, contrast: 1, saturation: 1 })}
                  >
                    <RotateCcw />
                  </IconButton>
                </div>
                {slider('brightness', 'Brightness', 300)}
                {slider('contrast', 'Contrast', 300)}
                {slider('saturation', 'Saturation', 300)}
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
              </div>
            </>
          )}
        </section>
      )}
      {audio && show('audio') && (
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
      {tool === 'position' && (
        <section>
          <h3>Align to page</h3>
          <div className="ar-row">
            <button disabled={picked.some((clip) => clip.locked)} onClick={() => arrange('center-x')}>
              Center horizontally
            </button>
            <button disabled={picked.some((clip) => clip.locked)} onClick={() => arrange('center-y')}>
              Center vertically
            </button>
          </div>
          <h3>Layer order</h3>
          <div className="ar-row">
            {(
              [
                ['front', 'Bring to front'],
                ['forward', 'Bring forward'],
                ['backward', 'Send backward'],
                ['back', 'Send to back'],
              ] as const
            ).map(([action, label]) => (
              <button
                key={action}
                disabled={picked.some((clip) => clip.locked)}
                onClick={() => arrange(action)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      )}
      {show('timing') && (
        <section>
          <details className="timing" data-layer-tool="timing" open={tool !== 'all' || undefined}>
            <summary>
              Timing &amp; layer order
              <ChevronDown size={14} />
            </summary>
            <div className="ar-row">
              <small>{c.frames} frames</small>
              <span className="ar-push" />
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
          </details>
        </section>
      )}
      {show('keyframes') && (!p.motionGraphics || p.design) && keyframes}
    </>
  )
}
