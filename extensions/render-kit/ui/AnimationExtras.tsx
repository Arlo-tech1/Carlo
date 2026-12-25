import { useState } from 'react'
import { clamp, keyEase } from '../src/plan.ts'
import type { Clip, Key } from '../src/plan.ts'
import { Field, Select } from './Controls.tsx'
import { keyframeProperties } from './timeline.ts'
import { keyframeLabels } from './TimelineKeyframes.tsx'

const bezier = { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }

export function EasingEditor({
  clip,
  keys,
  at,
  update,
}: {
  clip: Clip
  keys: Key[]
  at: number
  update: (patch: Partial<Clip>) => void
}) {
  const [selection, select] = useState<number>()
  const segments = keys.slice(0, -1)
  const key =
    segments.find((k) => k.at === selection) ?? segments.findLast((k) => k.at <= at) ?? segments[0]
  if (!key) return null
  const index = clip.keys.indexOf(key)
  const curve = key.curve ?? bezier
  const edit = (next: Key) => update({ keys: clip.keys.with(index, next) })
  const speed = Array.from({ length: 49 }, (_, i) => {
    const a = Math.max(0, (i - 1) / 48),
      b = Math.min(1, (i + 1) / 48)
    return (keyEase(b, key) - keyEase(a, key)) / (b - a)
  })
  const max = Math.max(1, ...speed)
  return (
    <details className="tool-options">
      <summary>Custom easing and speed graph</summary>
      <label className="ar-field">
        Segment starts at
        <select value={key.at} onChange={(e) => select(Number(e.target.value))}>
          {segments.map((k) => (
            <option key={k.at} value={k.at}>
              Frame {clip.start + k.at - clip.head}
            </option>
          ))}
        </select>
      </label>
      <svg className="key-chart" viewBox="0 0 240 62" role="img" aria-label="Speed over time">
        <path d="M4 57H236" fill="none" stroke="currentColor" opacity=".25" />
        <polyline
          fill="none"
          stroke="currentColor"
          points={speed.map((v, i) => 4 + (i * 232) / 48 + ',' + (57 - (52 * v) / max)).join(' ')}
        />
      </svg>
      <div className="ar-row">
        {(['x1', 'y1', 'x2', 'y2'] as const).map((field) => (
          <Field
            key={field}
            label={field.toUpperCase()}
            value={curve[field]}
            min={0}
            max={1}
            step={0.01}
            disabled={clip.locked}
            set={(v) => edit({ ...key, curve: { ...curve, [field]: v } })}
          />
        ))}
      </div>
      <div className="ar-row">
        <button disabled={clip.locked || !!key.curve} onClick={() => edit({ ...key, curve })}>
          Apply curve
        </button>
        <button disabled={clip.locked || !key.curve} onClick={() => edit({ ...key, curve: undefined })}>
          Reset curve
        </button>
      </div>
    </details>
  )
}

export function AnimationClipboard({
  clip,
  at,
  update,
  error,
}: {
  clip: Clip
  at: number
  update: (patch: Partial<Clip>) => void
  error: (s: string) => void
}) {
  const [clipboard, copy] = useState<Key[]>([])
  function paste() {
    const allowed = keyframeProperties(clip)
    const incoming = clipboard
      .filter((key) => allowed.includes(key.property))
      .map((key) => ({ ...key, at: key.at + at }))
    if (!incoming.length) return error('The destination layer has no compatible animation properties.')
    if (incoming.some((key) => key.at < clip.head || key.at >= clip.head + clip.frames))
      return error('Move the playhead or extend the layer so the pasted animation fits.')
    const replaced = new Set(incoming.map((key) => key.property + '/' + key.at))
    const keys = [...clip.keys.filter((key) => !replaced.has(key.property + '/' + key.at)), ...incoming]
    if (keys.length > 10000) return error('The destination layer cannot hold that many keyframes.')
    update({ keys })
  }
  function copyKeys() {
    const keys = clip.keys.filter((key) => key.at >= clip.head && key.at < clip.head + clip.frames)
    const first = Math.min(...keys.map((key) => key.at))
    copy(keys.map((key) => ({ ...key, at: key.at - first })))
  }
  return (
    <div className="ar-row">
      <button
        disabled={!clip.keys.some((key) => key.at >= clip.head && key.at < clip.head + clip.frames)}
        onClick={copyKeys}
      >
        Copy animation
      </button>
      <button
        disabled={!clipboard.length || clip.locked || at < clip.head || at >= clip.head + clip.frames}
        onClick={paste}
      >
        Paste at playhead
      </button>
    </div>
  )
}

export function StaggerControls({
  clip,
  update,
}: {
  clip: Clip
  update: (patch: Partial<Clip>) => void
}) {
  const stagger = clip.stagger ?? { unit: 'word' as const, delay: 3, duration: 8, distance: 0.5 }
  return (
    <details className="tool-options">
      <summary>Staggered text</summary>
      <Select
        label="Animate by"
        value={clip.stagger?.unit ?? 'off'}
        choices={['off', 'letter', 'word', 'line'] as const}
        set={(unit) => update({ stagger: unit === 'off' ? undefined : { ...stagger, unit } })}
      />
      {clip.stagger && (
        <div className="ar-row">
          <Field
            label="Delay · frames"
            min={1}
            max={120}
            value={stagger.delay}
            set={(delay) => update({ stagger: { ...stagger, delay } })}
          />
          <Field
            label="Duration · frames"
            min={1}
            max={240}
            value={stagger.duration}
            set={(duration) => update({ stagger: { ...stagger, duration } })}
          />
          <Field
            label="Rise · text heights"
            min={0}
            max={3}
            step={0.1}
            value={stagger.distance}
            set={(distance) => update({ stagger: { ...stagger, distance } })}
          />
        </div>
      )}
    </details>
  )
}

export const maskRanges = {
  maskX: [-2, 3],
  maskY: [-2, 3],
  maskWidth: [0.01, 3],
  maskHeight: [0.01, 3],
  maskFeather: [0, 0.5],
} as const

export function MaskControls({
  clip,
  values,
  update,
}: {
  clip: Clip
  values: ReturnType<typeof import('../src/plan.ts').layer>
  update: (patch: Partial<Clip>) => void
}) {
  return (
    <details className="tool-options">
      <summary>Animated mask</summary>
      <Select
        label="Mask shape"
        choices={['none', 'rectangle', 'ellipse'] as const}
        value={clip.motionMask ?? 'none'}
        set={(shape) => update({ motionMask: shape === 'none' ? undefined : shape })}
      />
      {clip.motionMask &&
        (Object.keys(maskRanges) as (keyof typeof maskRanges)[]).map((property) => {
          const [min, max] = maskRanges[property]
          const keyed = clip.keys.some((key) => key.property === property)
          return (
            <Field
              key={property}
              label={keyframeLabels[property] + ' %'}
              min={min * 100}
              max={max * 100}
              value={values[property] * 100}
              step={1}
              set={(percent) => {
                const value = clamp(percent / 100, min, max)
                if (!keyed) update({ [property]: value })
                else if (values.at >= clip.head && values.at < clip.head + clip.frames) {
                  const index = clip.keys.findIndex((k) => k.property === property && k.at === values.at)
                  const key = { property, at: values.at, value, ease: 'linear' as const }
                  if (index >= 0) update({ keys: clip.keys.with(index, { ...clip.keys[index], value }) })
                  else if (clip.keys.length < 10000) update({ keys: [...clip.keys, key] })
                }
              }}
            />
          )
        })}
    </details>
  )
}
