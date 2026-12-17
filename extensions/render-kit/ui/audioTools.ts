import { address, ingest } from './browserStorage.ts'
import { unique } from './cut.ts'
import { seconds } from '../src/plan.ts'
import type { Clip, Plan } from '../src/plan.ts'
export async function decodeSound(c: Clip, hz: number) {
  if (!c.src || !['video', 'audio'].includes(c.kind)) throw Error('Select a clip with sound.')
  const src = await address(c.src)
  const blob = await (await fetch(src)).blob()
  if (blob.size > 500 * 1024 * 1024)
    throw Error('Choose a source file under 500 MB for browser audio decoding.')
  try {
    return await new OfflineAudioContext(2, 1, hz).decodeAudioData(await blob.arrayBuffer())
  } catch {
    throw Error('No decodable audio track. Try MP4 with AAC or import a WAV file.')
  }
}
export function wav(buffer: AudioBuffer) {
  const channels = Math.min(2, buffer.numberOfChannels),
    length = buffer.length * channels * 2
  const bytes = new ArrayBuffer(44 + length),
    v = new DataView(bytes)
  const label = (at: number, s: string) =>
    Array.from(s).forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  label(0, 'RIFF')
  v.setUint32(4, 36 + length, true)
  label(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, buffer.sampleRate, true)
  v.setUint32(28, buffer.sampleRate * channels * 2, true)
  v.setUint16(32, channels * 2, true)
  v.setUint16(34, 16, true)
  label(36, 'data')
  v.setUint32(40, length, true)
  for (let ch = 0; ch < channels; ch++) {
    const samples = buffer.getChannelData(ch)
    for (let i = 0; i < samples.length; i++)
      v.setInt16(44 + 2 * (i * channels + ch), Math.max(-1, Math.min(1, samples[i])) * 32767, true)
  }
  return new File([bytes], 'Extracted.wav', { type: 'audio/wav' })
}
export async function extract(p: Plan, c: Clip) {
  if (seconds(c.frames, p.rate) > 900) throw Error('Use a shorter source for audio extraction.')
  const buffer = await decodeSound(c, 44100)
  const context = new OfflineAudioContext(
    Math.min(2, buffer.numberOfChannels),
    Math.max(1, Math.round(seconds(c.frames, p.rate) * 44100)),
    44100,
  )
  const source = context.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = c.speed
  source.connect(context.destination)
  const sourceStart = c.trim + seconds(c.head, p.rate) * c.speed
  if (sourceStart >= buffer.duration) throw Error('The selected clip starts beyond the sound track.')
  source.start(0, sourceStart)
  const file = wav(await context.startRendering())
  const asset = await ingest(file)
  const copy: Clip = {
    ...c,
    group: undefined,
    id: unique(p, c.id.slice(0, 145) + ' · Audio'),
    kind: 'audio',
    src: asset.src,
    trim: 0,
    speed: 1,
    head: 0,
    tail: 0,
    mute: false,
    hidden: false,
    keys: c.keys.filter((k) => k.property === 'volume'),
    transition: 'cut',
    overlap: 0,
  }
  return { copy, file }
}
