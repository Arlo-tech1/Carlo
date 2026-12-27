import { applyGrade } from '../src/color.ts'
import { compositionClips, evaluator, seconds, clamp, range } from '../src/plan.ts'
import type { Plan, Layer, Settings } from '../src/plan.ts'
import { draw, drawCue } from '../src/graphics.ts'
import { address, loadFont, mediaFile } from './browserStorage.ts'

type Source = HTMLVideoElement | HTMLImageElement | HTMLAudioElement
type Entry = {
  src: string
  media: Source
  gain?: GainNode
  pan?: StereoPannerNode
  stream?: MediaElementAudioSourceNode
}
const pcmBudget = 64 * 1024 * 1024
const bufferBytes = (buffer: AudioBuffer) =>
  buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT

export class Director {
  before = false
  private graded = new WeakMap<
    Source,
    { canvas: HTMLCanvasElement; grade: Layer['clip']['grade']; time: number }
  >()
  private grade(src: HTMLVideoElement | HTMLImageElement, l: Layer, canvas: HTMLCanvasElement) {
    const g = l.clip.grade
    if (!g || g.intensity === 0) return src
    const video = src instanceof HTMLVideoElement
    const sw = video ? src.videoWidth : src.naturalWidth,
      sh = video ? src.videoHeight : src.naturalHeight
    if (!sw || !sh || (video && src.readyState < 2)) return src
    const factor = Math.min(1, Math.max(canvas.width / sw, canvas.height / sh) * Math.max(1, l.scale))
    const w = Math.max(1, Math.round(sw * factor)),
      h = Math.max(1, Math.round(sh * factor))
    const time = video ? src.currentTime : 0
    const prev = this.graded.get(src)
    if (
      prev &&
      prev.grade === g &&
      prev.time === time &&
      prev.canvas.width === w &&
      prev.canvas.height === h &&
      !video
    )
      return prev.canvas
    const dest = prev?.canvas ?? document.createElement('canvas')
    if (dest.width !== w || dest.height !== h) {
      dest.width = w
      dest.height = h
    }
    const ctx = dest.getContext('2d', { willReadFrequently: true })!
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(src, 0, 0, w, h)
    const image = ctx.getImageData(0, 0, w, h)
    applyGrade(image.data, g)
    ctx.putImageData(image, 0, 0)
    this.graded.set(src, { canvas: dest, grade: g, time })
    return dest
  }
  private ctx?: AudioContext
  private master?: GainNode
  private route?: MediaStreamAudioDestinationNode
  private probe?: HTMLCanvasElement
  private pool = new Map<string, Entry>()
  private live = new Set<HTMLMediaElement>()
  private buffers = new Map<string, AudioBuffer | null>()
  private voices = new Map<HTMLMediaElement, AudioBufferSourceNode>()
  private playback = 0
  private recordingError?: (error: Error) => void
  private starting = false
  private active = false
  private schedule = 0
  private revision = 0
  private obsolete = false
  private ready: Promise<void> = Promise.resolve()
  private failure = ''
  private evaluate?: ReturnType<typeof evaluator>
  private plan?: Plan
  private muted = false
  onFrame: (n: number) => void = () => {}
  onState: (v: boolean) => void = () => {}
  onError: (v: string) => void = () => {}
  onDraw: (n?: number) => void = (n = 0) => this.frame(n)
  canvas?: HTMLCanvasElement
  get playing() {
    return this.starting || this.active
  }
  aspect(id: string) {
    const m = this.pool.get(id)?.media
    if (m instanceof HTMLVideoElement) return m.videoWidth / m.videoHeight
    if (m instanceof HTMLImageElement) return m.naturalWidth / m.naturalHeight
    return undefined
  }
  hitTests(n: number, x: number, y: number) {
    if (!this.plan || !this.evaluate) return []
    const p = this.plan
    const sample = (this.probe ??= document.createElement('canvas'))
    const ratio = Math.min(1, 640 / Math.max(p.width, p.height))
    const width = Math.max(1, Math.round(p.width * ratio))
    const height = Math.max(1, Math.round(p.height * ratio))
    if (sample.width !== width) sample.width = width
    if (sample.height !== height) sample.height = height
    const ctx = sample.getContext('2d', { willReadFrequently: true })!
    const px = Math.floor(x * sample.width),
      py = Math.floor(y * sample.height)
    if (px < 0 || py < 0 || px >= sample.width || py >= sample.height) return []
    // Keep the full composition transform for masks, but only rasterize the
    // pixels which can contribute to this pointer's hit test.
    const sx = Math.max(0, px - 2),
      sy = Math.max(0, py - 2),
      sw = Math.min(5, width - sx),
      sh = Math.min(5, height - sy)
    const hits: string[] = []
    for (const l of this.evaluate(n).layers.toReversed()) {
      const c = l.clip
      if (c.hidden || c.kind === 'audio') continue
      const media = this.pool.get(c.id)?.media
      const source =
        media instanceof HTMLVideoElement || media instanceof HTMLImageElement ? media : undefined
      if (
        (c.kind === 'video' || c.kind === 'image') &&
        (!source || ('complete' in source ? !source.complete : source.readyState < 2))
      )
        continue
      ctx.clearRect(sx, sy, sw, sh)
      ctx.save()
      ctx.beginPath()
      ctx.rect(sx, sy, sw, sh)
      ctx.clip()
      ctx.beginPath()
      ctx.scale(sample.width / p.width, sample.height / p.height)
      draw(ctx, { ...l, clip: { ...c, blend: 'source-over' } }, p, source)
      ctx.restore()
      const pixels = ctx.getImageData(sx, sy, sw, sh).data
      for (let i = 3; i < pixels.length; i += 4)
        if (pixels[i] > 24) {
          hits.push(c.id)
          break
        }
    }
    return hits
  }
  hitTest(n: number, x: number, y: number) {
    return this.hitTests(n, x, y)[0]
  }
  mute(value: boolean) {
    this.muted = value
    if (this.master) this.master.gain.value = value ? 0 : 1
  }
  setPlan(p: Plan, n: number) {
    this.failure = ''
    return (this.ready = this.prepare(p, n))
  }
  private async prepare(p: Plan, n: number) {
    this.pause()
    const revision = ++this.revision
    const byId = new Map(p.clips.map((clip) => [clip.id, clip.src]))
    const sources = new Set(byId.values())
    for (const src of this.buffers.keys()) if (!sources.has(src)) this.buffers.delete(src)
    this.plan = p
    this.evaluate = evaluator(p)
    this.onError('')
    for (const [id, entry] of this.pool) {
      if (byId.get(id) !== entry.src) {
        this.release(entry)
        this.pool.delete(id)
      }
    }
    try {
      await Promise.all([
        ...p.clips.map(loadFont),
        document.fonts.load('900 50px Inter'),
        document.fonts.load('700 50px Inter'),
        ...p.clips.map(async (c) => {
          if (!c.src || this.pool.has(c.id)) return
          const url = await address(c.src)
          if (this.obsolete || revision !== this.revision) return
          const media =
            c.kind === 'image' ? new Image() : document.createElement(c.kind === 'video' ? 'video' : 'audio')
          if (media instanceof HTMLImageElement) {
            media.src = url
            await media.decode()
          } else {
            if (media instanceof HTMLVideoElement) media.playsInline = true
            media.preload = 'auto'
            await new Promise<void>((ok, fail) => {
              media.onloadeddata = () => ok()
              media.onerror = () =>
                fail(Error('Cannot play ' + c.id + ' in this browser. Try an H.264 video.'))
              media.src = url
            })
          }
          if (this.obsolete || revision !== this.revision) {
            this.release({ media, src: c.src })
            return
          }
          if (media instanceof HTMLMediaElement)
            media.onseeked = () => {
              if (!this.playing) this.onDraw()
            }
          this.pool.set(c.id, { src: c.src, media })
        }),
      ])
      if (!this.obsolete && revision === this.revision) {
        this.onDraw(n)
      }
    } catch (e) {
      if (revision === this.revision) {
        this.failure = String(e)
        this.onError(this.failure)
      }
    }
  }
  private release(e: Entry) {
    e.stream?.disconnect()
    e.gain?.disconnect()
    e.pan?.disconnect()
    if (e.media instanceof HTMLMediaElement) {
      this.stopMedia(e.media)
      e.media.onseeked = null
      e.media.removeAttribute('src')
      e.media.load()
    }
  }
  destroy() {
    this.obsolete = true
    this.pause()
    for (const v of this.pool.values()) this.release(v)
    this.pool.clear()
    this.probe = undefined
    this.buffers.clear()
    void this.ctx?.close()
  }
  // A phone can allow the Play tap but reject later unmuted media.play() calls.
  // Mix ordinary tracks in the user-started AudioContext, prioritizing separate soundtracks.
  // Keep large and speed-adjusted sources streaming to bound memory and preserve pitch.
  private async prepareBuffers(ctx: AudioContext, plan: Plan, playback: number) {
    let remaining = pcmBudget
    for (const buffer of this.buffers.values()) if (buffer) remaining -= bufferBytes(buffer)
    const clips = compositionClips(plan)
      .filter((c) => !c.mute && c.speed === 1 && (c.kind === 'audio' || c.kind === 'video'))
      .sort((a, b) => Number(a.kind === 'video') - Number(b.kind === 'video'))
    for (const clip of clips) {
      const media = this.pool.get(clip.id)?.media
      const src = clip.src
      if (!src || this.buffers.has(src) || !(media instanceof HTMLMediaElement)) continue
      const estimate = media.duration * ctx.sampleRate * 2 * Float32Array.BYTES_PER_ELEMENT
      if (!Number.isFinite(estimate) || estimate > remaining) continue
      let buffer: AudioBuffer | null = null
      try {
        const file = await mediaFile(src)
        if (playback !== this.playback) return
        if (file.size <= 32 * 1024 * 1024) {
          const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
          if (bufferBytes(decoded) <= remaining) {
            buffer = decoded
            remaining -= bufferBytes(buffer)
          }
        }
      } catch {
        // Some video containers play natively but cannot be decoded by Web Audio.
      }
      if (playback !== this.playback) return
      this.buffers.set(src, buffer)
    }
  }
  private stopMedia(media: HTMLMediaElement) {
    const voice = this.voices.get(media)
    if (voice) {
      voice.stop()
      voice.disconnect()
      this.voices.delete(media)
    }
    media.pause()
  }
  private async sound() {
    const playback = this.playback
    // Select media playback on iOS and resume inside the initiating gesture, before any I/O.
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      if (session && session.type !== 'playback') session.type = 'playback'
    } catch {
      // The Audio Session API is optional.
    }
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.master = this.ctx.createGain()
      this.master.connect(this.ctx.destination)
      this.mute(this.muted)
      this.route = this.ctx.createMediaStreamDestination()
    }
    const ctx = this.ctx
    let timeout: number | undefined
    try {
      await Promise.race([
        ctx.resume(),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(
            () => reject(Error('Audio is paused by your browser. Tap Play to retry.')),
            5000,
          )
        }),
      ])
    } finally {
      clearTimeout(timeout)
    }
    await this.ready
    if (this.failure) throw Error(this.failure)
    if (this.obsolete || !this.plan || playback !== this.playback) return
    await this.prepareBuffers(ctx, this.plan, playback)
    if (playback !== this.playback) return
    for (const c of compositionClips(this.plan)) {
      const e = this.pool.get(c.id)
      if (!e || !(e.media instanceof HTMLMediaElement) || c.mute) continue
      if (!e.gain) {
        e.gain = ctx.createGain()
        e.pan = ctx.createStereoPanner()
        e.gain.connect(e.pan)
        e.pan.connect(this.master!)
        e.pan.connect(this.route!)
      }
      if (!e.stream && (c.speed !== 1 || !this.buffers.get(e.src))) {
        e.stream = ctx.createMediaElementSource(e.media)
        e.stream.connect(e.gain)
      }
    }
  }
  private playbackFailed(error: Error) {
    this.pause()
    this.onError(error.message)
    this.recordingError?.(error)
  }
  private sync(l: Layer, p: Plan, seen: Set<HTMLMediaElement>) {
    const c = l.clip,
      entry = this.pool.get(c.id)
    if (!entry) return
    const m = entry.media
    if (m instanceof HTMLImageElement) return m
    const t = c.trim + seconds(l.at, p.rate) * c.speed
    if (entry.gain) {
      const left = c.fadeIn ? clamp(l.at / c.fadeIn) : 1
      const right = c.fadeOut ? clamp((c.frames + c.head + c.tail - l.at) / c.fadeOut) : 1
      entry.gain.gain.value = c.mute ? 0 : l.volume * p.master * left * right
      entry.pan!.pan.value = c.pan
    }
    seen.add(m)
    const buffer = c.speed === 1 ? this.buffers.get(entry.src) : null
    const starting = this.active && !this.live.has(m)
    if (starting && buffer && !c.mute && t < buffer.duration) {
      const voice = this.ctx!.createBufferSource()
      voice.buffer = buffer
      voice.connect(entry.gain!)
      voice.start(0, t, Math.min(buffer.duration - t, seconds(c.frames + c.head - l.at, p.rate)))
      this.voices.set(m, voice)
    }
    if (m instanceof HTMLAudioElement && (buffer || c.mute)) return
    // Let a decoder finish its in-flight correction. Restarting the seek on
    // every tick can leave a slow device permanently waiting for a frame.
    const running = this.active && this.live.has(m)
    if ((!running || !m.seeking) && Math.abs(m.currentTime - t) > (running ? 0.12 : 0.001)) m.currentTime = t
    if (starting) {
      const playback = this.playback
      m.muted = c.mute || !!buffer
      m.playbackRate = c.speed
      void m.play().catch((e) => {
        if (playback !== this.playback || !this.live.has(m)) return
        this.playbackFailed(
          e.name === 'NotAllowedError' ? Error('Playback blocked. Tap Play to try again.') : e,
        )
      })
    }
    return m instanceof HTMLVideoElement ? m : undefined
  }
  frame(
    n: number,
    canvas = this.canvas,
    position?:
      | {
          id: string
          x: number
          y: number
          scale: number
          rotation: number
          stretchX?: number
          stretchY?: number
        }
      | {
          id: string
          x: number
          y: number
          scale: number
          rotation: number
          stretchX?: number
          stretchY?: number
        }[],
  ) {
    if (!this.evaluate || !this.plan || !canvas) return
    const p = this.plan,
      ctx = canvas.getContext('2d')!,
      seen = new Set<HTMLMediaElement>()
    const { layers, cue } = this.evaluate(n)
    ctx.save()
    ctx.scale(canvas.width / p.width, canvas.height / p.height)
    ctx.fillStyle = p.background
    if (p.transparent) ctx.clearRect(0, 0, p.width, p.height)
    else ctx.fillRect(0, 0, p.width, p.height)
    for (const l of layers) {
      const pose = Array.isArray(position)
        ? position.find((v) => v.id === l.clip.id)
        : position?.id === l.clip.id
          ? position
          : undefined
      if (pose) {
        l.x = pose.x
        l.y = pose.y
        l.scale = pose.scale
        l.rotation = pose.rotation
        if (pose.stretchX !== undefined || pose.stretchY !== undefined)
          l.clip = {
            ...l.clip,
            stretchX: pose.stretchX ?? l.clip.stretchX,
            stretchY: pose.stretchY ?? l.clip.stretchY,
          }
      }
      const src = this.sync(l, p, seen)
      if (!l.clip.hidden && l.clip.kind !== 'audio') {
        if (this.before && canvas === this.canvas) {
          draw(ctx, { ...l, clip: { ...l.clip, brightness: 1, contrast: 1, saturation: 1 } }, p, src)
        } else draw(ctx, l, p, src ? this.grade(src, l, canvas) : undefined)
      }
    }
    drawCue(ctx, p, cue, n)
    ctx.restore()
    for (const m of this.live) if (!seen.has(m)) this.stopMedia(m)
    this.live = this.active ? seen : new Set()
  }
  pause() {
    this.playback++
    cancelAnimationFrame(this.schedule)
    for (const m of this.live) this.stopMedia(m)
    this.live.clear()
    this.starting = false
    this.active = false
    this.onState(false)
  }
  async play(
    from: number,
    to: number,
    canvas = this.canvas,
    done?: () => void,
    progress?: (n: number) => void,
  ) {
    this.pause()
    if (!this.plan) return
    const fps = this.plan.rate.num / this.plan.rate.den
    const playback = this.playback
    // Stop background previews and let the user cancel while audio is
    // preparing. Only start the playback clock once the mix is ready.
    this.starting = true
    this.onState(true)
    try {
      await this.sound()
    } catch (error) {
      if (playback !== this.playback || this.obsolete) return
      this.pause()
      throw error
    }
    if (playback !== this.playback || this.obsolete) return
    this.starting = false
    this.onError('')
    this.active = true
    const ctx = this.ctx!
    const started = ctx.currentTime
    let previous = -1
    const tick = () => {
      if (!this.active) return
      if (ctx.state !== 'running') {
        this.playbackFailed(Error('Audio interrupted. Tap Play to resume.'))
        return
      }
      const n = from + Math.floor((ctx.currentTime - started) * fps)
      if (n >= to) {
        this.pause()
        this.onFrame(to - 1)
        done?.()
        return
      }
      if (n !== previous) {
        this.frame(n, canvas)
        this.onFrame(n)
        progress?.(n)
        previous = n
      }
      this.schedule = requestAnimationFrame(tick)
    }
    tick()
  }
  async export(
    plan: Plan,
    settings: Settings,
    signal: AbortSignal,
    progress: (n: number) => void,
    exact = false,
  ) {
    const s = range(plan, settings)
    await this.ready
    if (this.failure) throw Error(this.failure)
    const canvas = document.createElement('canvas')
    canvas.width = s.width
    canvas.height = s.height
    this.pause()
    if (exact && s.format !== 'png') {
      const { encodeFrames } = await import('./encode.ts')
      const redraw = this.onDraw
      this.onDraw = () => {}
      try {
        return await encodeFrames(
          plan,
          s,
          canvas,
          async (n) => {
            this.frame(n, canvas)
            await Promise.all(
              [...this.pool.values()].map(({ media }) => {
                if (!(media instanceof HTMLVideoElement) || !media.seeking) return
                return new Promise<void>((resolve, reject) => {
                  const finish = () => {
                    cleanup()
                    resolve()
                  }
                  const abort = () => {
                    cleanup()
                    reject(signal.reason ?? Error('Cancelled'))
                  }
                  const timer = setTimeout(() => {
                    cleanup()
                    reject(Error('Video seek timed out'))
                  }, 10000)
                  function cleanup() {
                    clearTimeout(timer)
                    media.removeEventListener('seeked', finish)
                    signal.removeEventListener('abort', abort)
                  }
                  media.addEventListener('seeked', finish, { once: true })
                  signal.addEventListener('abort', abort, { once: true })
                  if (signal.aborted) abort()
                })
              }),
            )
            this.frame(n, canvas)
          },
          progress,
          signal,
        )
      } finally {
        this.onDraw = redraw
      }
    }
    if (s.format !== 'png') await this.sound()
    this.frame(s.from, canvas)
    const redraw = this.onDraw
    this.onDraw = () => {}
    try {
      await Promise.all(
        [...this.pool.values()].map(({ media: m }) => {
          if (m instanceof HTMLMediaElement && m.seeking)
            return new Promise<void>((ok, fail) => {
              const timer = setTimeout(() => fail(Error('Media seek timed out')), 10000)
              m.addEventListener(
                'seeked',
                () => {
                  clearTimeout(timer)
                  ok()
                },
                { once: true },
              )
            })
        }),
      )
    } finally {
      this.onDraw = redraw
    }
    signal.throwIfAborted()
    this.frame(s.from, canvas)
    if (s.format === 'png')
      return await new Promise<Blob>((ok, fail) =>
        canvas.toBlob((blob) => (blob ? ok(blob) : fail(Error('Frame capture failed')))),
      )
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream)
      throw Error('Use desktop Chrome or Edge for video export.')
    const fps = plan.rate.num / plan.rate.den
    const stream = canvas.captureStream(fps)
    if (s.audio) stream.addTrack(this.route!.stream.getAudioTracks()[0].clone())
    const parts: Blob[] = []
    const mime = s.format === 'mp4' ? 'video/mp4' : 'video/webm'
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: { proof: 2500000, balanced: 6000000, master: 12000000 }[s.quality],
      })
      return await new Promise<Blob>((ok, fail) => {
        const finish = () => {
          if (recorder.state !== 'inactive') recorder.stop()
        }
        const abort = () => {
          this.pause()
          finish()
          fail(signal.reason)
        }
        signal.addEventListener('abort', abort, { once: true })
        recorder.ondataavailable = (e) => {
          if (e.data.size) parts.push(e.data)
        }
        recorder.onerror = () => fail(Error('Cannot record this format in this browser.'))
        recorder.onstop = () => {
          signal.removeEventListener('abort', abort)
          if (parts.length) ok(new Blob(parts, { type: mime }))
          else fail(Error('No video frames recorded.'))
        }
        recorder.start(500)
        const failed = (error: Error) => {
          finish()
          fail(error)
        }
        this.recordingError = failed
        void this.play(s.from, s.to, canvas, finish, progress).catch(failed)
      })
    } finally {
      this.pause()
      this.recordingError = undefined
      for (const track of stream.getTracks()) track.stop()
    }
  }
}
