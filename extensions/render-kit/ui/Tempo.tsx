import { useState, useRef } from 'react'
import { AudioLines, Gauge } from 'lucide-react'
import { retime } from './cut.ts'
import { browserBuild } from './browserStorage.ts'
import { extract } from './audioTools.ts'
import type { Inspector } from './Captions.tsx'
import type { Clip } from '../src/plan.ts'
const curves = [
  ['Rush', [0.5, 1, 2, 3, 2, 1, 0.5]],
  ['Slow focus', [2, 1, 0.5, 0.25, 0.5, 1, 2]],
  ['Ramp up', [0.5, 0.75, 1, 1.5, 2, 2.5, 3]],
] as const
export function Tempo({
  plan: p,
  edit,
  error,
  clip: c,
  select,
}: Omit<Inspector, 'seek' | 'frame'> & { clip: Clip; select: (id: string) => void }) {
  const [busy, set] = useState(false),
    [speed, change] = useState(c.speed)
  const [points, curve] = useState<number[]>([1, 1, 1, 1, 1, 1, 1])
  const ref = useRef<HTMLDetailsElement>(null),
    latest = useRef(p)
  latest.current = p
  async function detach() {
    set(true)
    try {
      const { copy } = await extract(p, c)
      if (!ref.current || p !== latest.current)
        throw Error('The project changed. Select the video and retry.')
      edit({ clips: [...p.clips.map((v) => (v === c ? { ...c, mute: true } : v)), copy] })
      select(copy.id)
    } catch (e) {
      error((e as Error).message)
    } finally {
      set(false)
    }
  }
  function apply(rates: number[]) {
    try {
      edit({ clips: retime(p, c, rates) })
    } catch (e) {
      error((e as Error).message)
    }
  }
  return (
    <>
      <div className="ar-row">
        {browserBuild && c.kind === 'video' && (
          <button disabled={busy || c.locked} onClick={detach}>
            <AudioLines />
            {busy ? 'Extracting…' : 'Extract audio'}
          </button>
        )}
        <small>
          {c.speed}× · {c.frames} frames
        </small>
      </div>
      <details className="tool-options" ref={ref}>
        <summary>
          <Gauge />
          Speed &amp; curves
        </summary>
        <div className="ar-row">
          <input
            type="range"
            min=".25"
            max="4"
            step=".05"
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => change(+e.target.value)}
          />
          <button onClick={() => apply([speed])}>Apply {speed}×</button>
        </div>
        <svg className="speed-chart" viewBox="0 0 240 72">
          <path d="M0,52 H240" stroke="#68627a" strokeDasharray="3 4" />
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            points={points.map((v, i) => [i * 39 + 3, 68 - v * 16].join(',')).join(' ')}
          />
          {points.map((v, i) => (
            <circle key={i} cx={i * 39 + 3} cy={68 - v * 16} r="3" fill="currentColor" />
          ))}
        </svg>
        <div className="speed-points">
          {points.map((v, i) => (
            <label key={i}>
              {v}×
              <input
                type="range"
                min=".25"
                max="4"
                step=".25"
                aria-label={'Speed point ' + (i + 1)}
                value={v}
                onChange={(e) => curve(points.with(i, +e.target.value))}
              />
            </label>
          ))}
        </div>
        <div className="chip-set">
          {curves.map(([s, v]) => (
            <button key={s} onClick={() => curve([...v])}>
              {s}
            </button>
          ))}
        </div>
        <small>Creates seven grouped cuts. Other clips keep their positions.</small>
        <button onClick={() => apply(points)}>Apply speed curve</button>
      </details>
    </>
  )
}
