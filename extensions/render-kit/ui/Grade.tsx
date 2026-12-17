import { useRef, useState } from 'react'
import { SlidersHorizontal, Upload, RotateCcw } from 'lucide-react'
import { looks, readCube } from '../src/color.ts'
import type { Grade } from '../src/color.ts'
import type { Clip } from '../src/plan.ts'
const controls = [
  'exposure',
  'temperature',
  'tint',
  'shadows',
  'highlights',
  'hue',
  'saturation',
  'lightness',
  'intensity',
] as const
const colors = ['master', 'red', 'green', 'blue'] as const
export function GradePanel({
  clip,
  update,
  error,
}: {
  clip: Clip
  update: (v: Partial<Clip>) => void
  error: (m: string) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [channel, change] = useState<(typeof colors)[number]>('master')
  const grade = clip.grade ?? {}
  const curve = grade[channel] ?? [0, 64, 128, 191, 255]
  const set = (patch: Grade) => update({ grade: { ...grade, ...patch } })
  return (
    <details className="tool-options grade">
      <summary>
        <SlidersHorizontal />
        Colour grade
      </summary>
      <div className="chip-set">
        {Object.entries(looks).map(([name, grade]) => (
          <button key={name} onClick={() => update({ grade })} className="look">
            <b />
            {name}
          </button>
        ))}
        <button title="Reset grade" aria-label="Reset grade" onClick={() => update({ grade: undefined })}>
          <RotateCcw />
        </button>
      </div>
      <div className="ar-row">
        <button onClick={() => ref.current?.click()}>
          <Upload />
          Import LUT
        </button>
        <input
          hidden
          type="file"
          accept=".cube"
          aria-label="Import 3D LUT"
          ref={ref}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              if (file.size > 12 * 1024 * 1024) throw Error('Choose a LUT under 12 MB.')
              const lut = readCube(await file.text(), file.name)
              if (ref.current) set({ lut })
            } catch (e) {
              error((e as Error).message)
            }
          }}
        />
        {grade.lut ? (
          <button className="lut-name" onClick={() => set({ lut: undefined })}>
            × {grade.lut.name}
          </button>
        ) : (
          <small>3D .cube · 2–65</small>
        )}
      </div>
      {controls.map((key) => {
        const max = key === 'exposure' ? 3 : key === 'hue' ? 180 : 100
        const value = grade[key] ?? (key === 'intensity' ? 100 : 0)
        return (
          <label key={key} className="tone">
            <span>{key}</span>
            <input
              aria-label={'Grade ' + key}
              type="range"
              min={key === 'intensity' ? 0 : -max}
              max={max}
              step={key === 'exposure' ? 0.1 : 1}
              value={value}
              onDoubleClick={() => set({ [key]: undefined })}
              onChange={(e) => set({ [key]: +e.target.value })}
            />
            <output>{value}</output>
          </label>
        )
      })}
      <h3>Curves</h3>
      <div className="chip-set">
        {colors.map((k) => (
          <button key={k} aria-pressed={channel === k} onClick={() => change(k)}>
            {k}
          </button>
        ))}
      </div>
      <svg viewBox="0 0 252 100" className="key-chart">
        <path stroke="#3f4352" d="M6 94L246 6 M66 0V100 M126 0V100 M186 0V100" />
        <polyline
          points={curve.map((n, i) => [6 + 60 * i, 94 - (n * 88) / 255].join(',')).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        />
        {curve.map((n, i) => (
          <circle key={i} cx={6 + i * 60} cy={94 - (n * 88) / 255} fill="white" r="4" />
        ))}
      </svg>
      <div className="speed-points">
        {curve.map((v, i) => (
          <label key={i}>
            {v}
            <input
              aria-label={channel + ' curve ' + i}
              type="range"
              min={0}
              max={255}
              value={v}
              onChange={(e) => set({ [channel]: curve.with(i, +e.target.value) })}
            />
          </label>
        ))}
      </div>
    </details>
  )
}
