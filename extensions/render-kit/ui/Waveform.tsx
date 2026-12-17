import { memo, useEffect, useRef } from 'react'
export const Waveform = memo(function Waveform({
  peaks,
  begin = 0,
  end = 1,
}: {
  peaks: number[]
  begin?: number
  end?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    function paint() {
      const w = (canvas.width = Math.min(8192, Math.round(canvas.clientWidth * 2)))
      const h = (canvas.height = canvas.clientHeight * 2)
      const ctx = canvas.getContext('2d')!
      const start = begin * peaks.length,
        step = ((end - begin) * peaks.length) / Math.max(1, w)
      ctx.fillStyle = getComputedStyle(canvas).color
      for (let x = 0; x < w; x += 5) {
        const lo = Math.floor(start + x * step),
          hi = Math.min(peaks.length, Math.ceil(start + (x + 5) * step))
        let v = 0
        for (let i = lo; i < hi; i++) v = Math.max(v, peaks[i] || 0)
        const height = Math.max(2, h * v)
        ctx.fillRect(x, (h - height) / 2, 3, height)
      }
    }
    const observer = new ResizeObserver(paint)
    observer.observe(canvas)
    paint()
    return () => observer.disconnect()
  }, [peaks, begin, end])
  return <canvas ref={ref} className="wave" aria-label="Audio waveform" />
})
