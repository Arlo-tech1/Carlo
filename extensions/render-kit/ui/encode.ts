import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny'
import { channels, clamp, seconds, compositionClips } from '../src/plan.ts'
import type { Plan, Range } from '../src/plan.ts'
import { address } from './browserStorage.ts'

async function mix(plan: Plan, settings: Range, signal: AbortSignal) {
  const clips = compositionClips(plan).filter(
    (c) =>
      !c.mute &&
      c.src &&
      ['audio', 'video'].includes(c.kind) &&
      c.start < settings.to &&
      c.start + c.frames > settings.from,
  )
  if (!settings.audio || !clips.length) return
  const duration = seconds(settings.to - settings.from, plan.rate)
  if (duration > 900)
    throw Error(
      'For audio longer than 15 minutes, turn off Encode every frame or use the local renderer.',
    )
  const hz = 48000
  const context = new OfflineAudioContext(2, Math.max(1, Math.round(duration * hz)), hz)
  const cache = new Map<string, AudioBuffer | null>()
  let hasAudio = false
  for (const clip of clips) {
    signal.throwIfAborted()
    const src = clip.src!
    if (!cache.has(src)) {
      const file = await (await fetch(await address(src), { signal })).blob()
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
      try {
        if (clip.kind === 'video' && !(await input.getPrimaryAudioTrack())) cache.set(src, null)
        else {
          if (file.size > 500 * 1024 * 1024)
            throw Error('For sources over 500 MB, use real-time export or the local renderer.')
          cache.set(src, await context.decodeAudioData(await file.arrayBuffer()))
        }
      } finally {
        input.dispose()
      }
    }
    const buffer = cache.get(src)
    if (!buffer) continue
    if (clip.speed !== 1)
      throw Error(
        'Use real-time export to preserve pitch on speed-adjusted audio, or mute the retimed clip.',
      )
    hasAudio = true
    const source = context.createBufferSource()
    source.buffer = buffer
    const gain = context.createGain()
    const pan = context.createStereoPanner()
    pan.pan.value = clip.pan
    source.connect(gain).connect(pan).connect(context.destination)
    const start = Math.max(clip.start, settings.from),
      end = Math.min(clip.start + clip.frames, settings.to)
    const level = channels(clip)
    for (let frame = start; frame < end; frame++) {
      const at = clip.head + frame - clip.start
      const fadeIn = clip.fadeIn ? clamp(at / clip.fadeIn) : 1
      const fadeOut = clip.fadeOut ? clamp((clip.head + clip.frames + clip.tail - at) / clip.fadeOut) : 1
      gain.gain.setValueAtTime(
        level('volume', at) * plan.master * fadeIn * fadeOut,
        seconds(frame - settings.from, plan.rate),
      )
    }
    source.start(
      seconds(start - settings.from, plan.rate),
      clip.trim + seconds(clip.head + start - clip.start, plan.rate),
    )
    source.stop(seconds(end - settings.from, plan.rate))
  }
  if (hasAudio) return await context.startRendering()
}

export async function encodeFrames(
  plan: Plan,
  settings: Range,
  canvas: HTMLCanvasElement,
  paint: (frame: number) => Promise<void>,
  progress: (frame: number) => void,
  signal: AbortSignal,
) {
  const mp4 = settings.format === 'mp4'
  const frameRate = plan.rate.num / plan.rate.den
  const bitrate = { proof: 2500000, balanced: 6000000, master: 12000000 }[settings.quality]
  const codec = mp4 ? 'avc' : 'vp9'
  if (!(await canEncodeVideo(codec, { width: canvas.width, height: canvas.height, frameRate, bitrate })))
    throw Error(
      'This device cannot encode every frame in this format. Try WebM, a smaller resolution, or real-time export.',
    )
  const audio = await mix(plan, settings, signal)
  const audioCodec = mp4 ? 'aac' : 'opus'
  if (audio && !(await canEncodeAudio(audioCodec, { sampleRate: audio.sampleRate, numberOfChannels: 2 })))
    throw Error('This device cannot encode audio in this format. Try WebM or real-time export.')
  signal.throwIfAborted()
  const target = new BufferTarget()
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target })
  const video = new CanvasSource(canvas, { codec, bitrate })
  output.addVideoTrack(video, { frameRate })
  const sound = audio && new AudioBufferSource({ codec: audioCodec, bitrate: 128000 })
  if (sound) output.addAudioTrack(sound)
  try {
    await output.start()
    if (sound && audio) {
      await sound.add(audio)
      sound.close()
    }
    for (let n = settings.from; n < settings.to; n++) {
      signal.throwIfAborted()
      await paint(n)
      await video.add((n - settings.from) / frameRate, 1 / frameRate)
      progress(n)
      if ((n - settings.from) % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    signal.throwIfAborted()
    video.close()
    await output.finalize()
    return new Blob([target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' })
  } finally {
    if (output.state !== 'finalized') await output.cancel()
  }
}

export async function inspectVideo(blob: Blob, plan: Plan, settings: Range, exact: boolean) {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) })
  try {
    const video = await input.getPrimaryVideoTrack()
    if (!video) throw Error('The exported file contains no video.')
    const [width, height, duration, stats, audio] = await Promise.all([
      video.getDisplayWidth(),
      video.getDisplayHeight(),
      video.computeDuration(),
      video.computePacketStats(),
      input.getPrimaryAudioTrack(),
    ])
    if (width !== settings.width || height !== settings.height || !stats.packetCount || !(duration > 0))
      throw Error('The video dimensions or duration could not be verified.')
    const count = settings.to - settings.from
    if (exact && (count !== stats.packetCount || Math.abs(duration - seconds(count, plan.rate)) > 0.01))
      throw Error('The encoded video does not match the selected frame range.')
    return (
      stats.packetCount +
      ' frames · ' +
      duration.toFixed(2) +
      ' s · ' +
      (audio ? 'Audio track' : 'No audio track') +
      (!exact && stats.packetCount < count
        ? ' · ' + (count - stats.packetCount) + ' fewer frames than requested'
        : '')
    )
  } finally {
    input.dispose()
  }
}
