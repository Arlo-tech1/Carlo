import { beatFrames, matchPoint, patch, patchRadius } from './analysisMath.ts'
import { clamp, layer, seconds } from '../src/plan.ts'
import type { Clip, Key, Plan, Rate } from '../src/plan.ts'
import { decodeSound } from './audioTools.ts'
import { address } from './browserStorage.ts'

export async function detectBeats(clip: Clip, rate: Rate) {
  if (seconds(clip.frames, rate) > 900)
    throw Error('Choose an audio clip under 15 minutes for beat detection.')
  return beatFrames(await decodeSound(clip, 22050), clip, rate)
}

function waitForVideo(video: HTMLVideoElement, event: string, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(Error('The video frame did not load.')), 12000)
    function done(error?: Error) {
      clearTimeout(timer)
      video.removeEventListener(event, success)
      video.removeEventListener('error', fail)
      signal?.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    const success = () => done()
    const fail = () => done(Error('This video could not be decoded for tracking.'))
    const abort = () => done(new DOMException('Tracking cancelled', 'AbortError'))
    if (signal?.aborted) return abort()
    video.addEventListener(event, success, { once: true })
    video.addEventListener('error', fail, { once: true })
    signal?.addEventListener('abort', abort, { once: true })
  })
}

export async function openTrackingVideo(clip: Clip, signal?: AbortSignal) {
  if (!clip.src || clip.kind !== 'video') throw Error('Choose an imported video layer.')
  const video = document.createElement('video')
  try {
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true
    const source = await address(clip.src)
    const ready = waitForVideo(video, 'loadeddata', signal)
    video.src = source
    await ready
    return video
  } catch (error) {
    closeTrackingVideo(video)
    throw error
  }
}

export function closeTrackingVideo(video: HTMLVideoElement) {
  video.removeAttribute('src')
  video.load()
}

export async function readTrackingFrame(
  video: HTMLVideoElement,
  clip: Clip,
  frame: number,
  rate: Rate,
  signal?: AbortSignal,
) {
  const time = clamp(
    clip.trim + seconds(frame - clip.start + clip.head, rate) * clip.speed,
    0,
    Math.max(0, video.duration - 0.001),
  )
  if (Math.abs(time - video.currentTime) < 0.001 && video.readyState >= 2) return
  const ready = waitForVideo(video, 'seeked', signal)
  video.currentTime = time
  await ready
}

type Point = { x: number; y: number }
function luminance(data: Uint8ClampedArray) {
  const gray = new Float32Array(data.length / 4)
  for (let i = 0, n = 0; i < data.length; i += 4, n++)
    gray[n] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
  return gray
}

function screenAnchor(
  p: Plan,
  clip: Clip,
  at: number,
  point: Point,
  width: number,
  height: number,
): Point {
  const crop = clip.crop ?? { x: 0, y: 0, width: 1, height: 1 }
  const w = width * crop.width,
    h = height * crop.height
  const fit = (clip.fit === 'cover' ? Math.max : Math.min)(p.width / w, p.height / h)
  const pose = layer(clip, at)
  const dx = ((point.x - crop.x) * width - w / 2) * fit * pose.scale
  const dy = ((point.y - crop.y) * height - h / 2) * fit * pose.scale
  const angle = (pose.rotation * Math.PI) / 180
  return {
    x: pose.x + (dx * Math.cos(angle) - dy * Math.sin(angle)) / p.width,
    y: pose.y + (dx * Math.sin(angle) + dy * Math.cos(angle)) / p.height,
  }
}

export async function trackSubject(
  p: Plan,
  source: Clip,
  target: Clip,
  start: number,
  anchor: Point,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const end = Math.min(source.start + source.frames, target.start + target.frames)
  if (end - start < 2) throw Error('Leave at least two overlapping frames to track.')
  const video = await openTrackingVideo(source, signal)
  try {
    const canvas = document.createElement('canvas')
    const factor = 192 / Math.max(video.videoWidth, video.videoHeight)
    canvas.width = Math.max(24, Math.round(video.videoWidth * factor))
    canvas.height = Math.max(24, Math.round(video.videoHeight * factor))
    const { width, height } = canvas
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const stride = Math.max(1, Math.ceil((end - start) / 480))
    let point = {
      x: clamp(Math.round(anchor.x * width), patchRadius, width - patchRadius - 1),
      y: clamp(Math.round(anchor.y * height), patchRadius, height - patchRadius - 1),
    }
    let template: number[] = []
    const tracked: Key[] = []
    for (
      let frame = start;
      frame < end;
      frame = Math.min(end, frame + stride >= end && frame !== end - 1 ? end - 1 : frame + stride)
    ) {
      signal.throwIfAborted()
      await readTrackingFrame(video, source, frame, p.rate, signal)
      ctx.drawImage(video, 0, 0, width, height)
      const gray = luminance(ctx.getImageData(0, 0, width, height).data)
      if (!template.length) {
        template = patch(gray, width, point.x, point.y)
        if (Math.max(...template) - Math.min(...template) < 15)
          throw Error('Pick a clear, high-contrast point on the subject.')
      } else {
        const match = matchPoint(gray, width, height, point, template)
        if (!match || match.score > 36) break
        point = match
        const observed = patch(gray, width, point.x, point.y)
        template = template.map((value, i) => 0.92 * value + 0.08 * observed[i])
      }
      const { x, y } = screenAnchor(
        p,
        source,
        frame,
        { x: point.x / width, y: point.y / height },
        video.videoWidth,
        video.videoHeight,
      )
      const at = frame - target.start + target.head
      tracked.push(
        { at, property: 'x', value: clamp(x, -4, 5), ease: 'linear' },
        { at, property: 'y', value: clamp(y, -4, 5), ease: 'linear' },
      )
      progress((frame - start + 1) / (end - start))
    }
    if (tracked.length < 4)
      throw Error('Tracking lost the subject. Try a clearer point or a shorter range.')
    const last = tracked.at(-1)!.at
    const first = tracked[0].at
    const keys = target.keys.filter(
      (k) => (k.property !== 'x' && k.property !== 'y') || k.at < first || k.at > last,
    )
    if (keys.length + tracked.length > 10000)
      throw Error('This layer has too many keyframes for the tracking result.')
    return { keys: [...keys, ...tracked], through: last + target.start - target.head }
  } finally {
    closeTrackingVideo(video)
  }
}
