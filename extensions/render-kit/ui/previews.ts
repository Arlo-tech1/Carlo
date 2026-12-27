import { useEffect, useLayoutEffect, useState } from 'react'
import { PreviewQueue } from './previewQueue.ts'
import { address, browserBuild } from './browserStorage.ts'
import type { Plan, Clip } from '../src/plan.ts'
import { seconds } from '../src/plan.ts'

export type Preview = {
  poster?: string
  strip?: string[]
  peaks?: number[]
  width?: number
  height?: number
  duration?: number
}
export type Previews = Map<string, Preview>

async function decode(
  src: string,
  c: Clip,
  signal: AbortSignal,
  queue: PreviewQueue,
  update: (v: Preview) => void,
) {
  const url = browserBuild ? await address(src) : './source/' + encodeURIComponent(src)
  if (signal.aborted) return
  if (c.kind === 'image') {
    const image = new Image()
    image.src = url
    await image.decode()
    update({ poster: url, width: image.naturalWidth, height: image.naturalHeight })
    return
  }
  if (c.kind === 'audio') {
    // Avoid materialising large soundtracks to draw a thumbnail.
    if (c.frames + c.head + c.tail > 18000) return
    const res = await fetch(url, { signal })
    if (!res.ok || Number(res.headers.get('content-length')) > 32000000) return
    const buffer = await res.arrayBuffer()
    if (buffer.byteLength > 32000000 || signal.aborted) return
    await queue.checkpoint(signal)
    const ctx = new OfflineAudioContext(1, 1, 16000)
    const audio = await ctx.decodeAudioData(buffer)
    await queue.checkpoint(signal)
    const samples = audio.getChannelData(0)
    const peaks = new Array<number>(Math.min(1800, samples.length)).fill(0)
    let max = 0
    for (let i = 0; i < samples.length; i++) {
      const idx = Math.floor((i * peaks.length) / samples.length)
      peaks[idx] = Math.max(peaks[idx], Math.abs(samples[i]))
      max = Math.max(max, peaks[idx])
    }
    update({ peaks: peaks.map((v) => Math.sqrt(v / (max || 1))), duration: audio.duration })
    return
  }
  const v = document.createElement('video')
  const canvas = document.createElement('canvas')
  canvas.width = 208
  canvas.height = 117
  const ctx = canvas.getContext('2d')!
  function wait(event: string) {
    return new Promise<void>((resolve, reject) => {
      function finish(e?: Event) {
        clearTimeout(timer)
        v.removeEventListener(event, finish)
        v.removeEventListener('error', finish)
        signal.removeEventListener('abort', finish)
        if (e?.type === event) resolve()
        else reject(Error('No thumbnail'))
      }
      const timer = setTimeout(finish, 8000)
      signal.addEventListener('abort', finish, { once: true })
      v.addEventListener(event, finish, { once: true })
      v.addEventListener('error', finish, { once: true })
    })
  }
  try {
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    const ready = wait('loadeddata')
    v.src = url
    await ready
    const factor = Math.max(canvas.width / v.videoWidth, canvas.height / v.videoHeight)
    const width = v.videoWidth * factor,
      height = v.videoHeight * factor
    const strip: string[] = []
    if (!Number.isFinite(v.duration) || v.duration <= 0) return
    const count = Math.min(12, Math.ceil(v.duration * 2))
    for (let i = 0; i < count; i++) {
      await queue.checkpoint(signal)
      const seek = wait('seeked')
      v.currentTime = ((i + 0.35) * v.duration) / count
      await seek
      await queue.checkpoint(signal)
      ctx.drawImage(v, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)
      strip.push(canvas.toDataURL('image/jpeg', 0.74))
      if (!i || i === count - 1)
        update({
          poster: strip[0],
          strip: [...strip],
          width: v.videoWidth,
          height: v.videoHeight,
          duration: v.duration,
        })
    }
  } finally {
    v.removeAttribute('src')
    v.load()
  }
}
export function usePreviews(p: Plan, busy: boolean) {
  const [queue] = useState(() => new PreviewQueue())
  useLayoutEffect(() => queue.pause(busy), [queue, busy])
  const [data, set] = useState<Previews>(() => new Map())
  const [tasks] = useState(() => new Map<string, AbortController>())
  useEffect(
    () => () => {
      tasks.forEach((t) => t.abort())
      tasks.clear()
    },
    [tasks],
  )
  useEffect(() => {
    const used = new Set(p.clips.map((c) => c.src))
    for (const [key, t] of tasks)
      if (!used.has(key)) {
        t.abort()
        tasks.delete(key)
        set((old) => {
          const m = new Map(old)
          m.delete(key)
          return m
        })
      }
    for (const c of p.clips) {
      const key = c.src
      if (!key || tasks.has(key)) continue
      const ctl = new AbortController()
      tasks.set(key, ctl)
      const run = () =>
        decode(key, c, ctl.signal, queue, (v) => {
          if (!ctl.signal.aborted) set((old) => new Map(old).set(key, v))
        })
      const job = c.kind === 'video' ? queue.enqueue(ctl.signal, run) : run()
      void job.catch(() => {
        /* A codec unsupported by the browser may still work in the local renderer. */
      })
    }
  }, [tasks, p.clips, queue])
  return data
}
export function time(n: number, p: Plan) {
  const t = seconds(n, p.rate)
  return (
    Math.floor(t / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    Math.floor(t % 60)
      .toString()
      .padStart(2, '0')
  )
}
