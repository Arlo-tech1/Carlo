import { useRef } from 'react'
import type { PointerEvent } from 'react'
import { clamp, tween } from '../src/plan.ts'
import type { Clip, Key } from '../src/plan.ts'
export function KeyGraph({
  clip,
  keys,
  update,
  limits,
  seek,
}: {
  clip: Clip
  keys: Key[]
  update: (c: Partial<Clip>) => void
  limits: [number, number]
  seek: (frame: number) => void
}) {
  const active = useRef<Key | undefined>(undefined)
  if (!keys.length) return null
  const end = Math.max(1, clip.frames + clip.head + clip.tail - 1)
  const lo = Math.max(limits[0], Math.min(...keys.map((k) => k.value)) - 0.2)
  const hi = Math.min(limits[1], Math.max(...keys.map((k) => k.value)) + 0.2)
  const x = (n: number) => (n / end) * 258 + 6,
    y = (n: number) => 76 - ((n - lo) / (hi - lo)) * 68
  function commit(e: PointerEvent<SVGSVGElement>) {
    const key = active.current
    active.current = undefined
    if (!key) return
    const v = e.currentTarget.createSVGPoint()
    v.x = e.clientX
    v.y = e.clientY
    const point = v.matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    if (Math.hypot(point.x - x(key.at), point.y - y(key.value)) < 3) {
      seek(clip.start + clamp(key.at - clip.head, 0, clip.frames - 1))
      return
    }
    const at = clamp(Math.round(((point.x - 6) / 258) * end), 0, end)
    if (keys.some((k) => k !== key && k.at === at)) return
    const value = clamp(+(((76 - point.y) / 68) * (hi - lo) + lo).toFixed(4), ...limits)
    update({ keys: clip.keys.map((k) => (k === key ? { ...key, at, value } : k)) })
    seek(clip.start + clamp(at - clip.head, 0, clip.frames - 1))
  }
  return (
    <svg
      viewBox="0 0 270 84"
      className="key-chart"
      onPointerUp={commit}
      onPointerCancel={() => (active.current = undefined)}
    >
      <polyline
        stroke="currentColor"
        fill="none"
        strokeWidth="2"
        points={Array.from({ length: 121 }, (_, i) =>
          [x((end * i) / 120), y(tween(keys, (end * i) / 120, 0))].join(','),
        ).join(' ')}
      />
      {keys.map((k) => (
        <circle
          key={k.at}
          cx={x(k.at)}
          cy={y(k.value)}
          r="5"
          fill="white"
          onPointerDown={(e) => {
            active.current = k
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
        >
          <title>Drag to change frame and value</title>
        </circle>
      ))}
    </svg>
  )
}
