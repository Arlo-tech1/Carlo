import { dirname, relative, resolve, sep, extname } from 'node:path'
import { readFile } from 'node:fs/promises'
import { parsePlan, frames } from './plan.ts'
import { localFile, probe, savePlan } from './media.ts'
import { parseCues } from './subtitles.ts'

export async function assemble(
  output: string,
  inputs: string[],
  options: Record<string, string | undefined>,
) {
  if (!inputs.length) throw Error('Choose at least one local video')
  const root = dirname(resolve(output))
  const relativePath = (file: string) => relative(root, resolve(file)).split(sep).join('/')
  const [width, height] = (options.size ?? '1920x1080').split('x').map(Number)
  const [num, den = 1] = (options.rate ?? '30').split('/').map(Number)
  const rate = { num, den },
    overlap = Number(options.dissolve ?? 0)
  const clips: unknown[] = []
  let end = 0
  for (const [i, file] of inputs.entries()) {
    const src = relativePath(file)
    const a = await probe(await localFile(root, src))
    if (!a.v || !a.duration) throw Error(file + ' needs a readable video stream and duration')
    const count = Math.floor((a.duration * num) / den + 1e-5)
    const fade = i ? overlap : 0
    clips.push({
      id: 'Shot ' + (i + 1),
      kind: 'video',
      src,
      start: end - fade,
      frames: count,
      fit: options.fit ?? 'contain',
      mute: !!options.music,
      transition: fade ? 'dissolve' : 'cut',
      overlap: fade,
      fadeIn: fade,
      fadeOut: i === inputs.length - 1 ? 0 : overlap,
    })
    end += count - fade
  }
  if (options.music) {
    const src = relativePath(options.music),
      a = await probe(await localFile(root, src))
    if (!a.a) throw Error('The music file contains no audio')
    const n = Math.min(end, frames(a.duration, rate))
    clips.push({
      id: 'Music',
      kind: 'audio',
      src,
      frames: n,
      start: 0,
      fadeOut: Math.min(n, frames(0.6, rate)),
    })
  }
  if (options.overlay) {
    const src = relativePath(options.overlay)
    await localFile(root, src)
    clips.push({
      id: 'Overlay',
      kind: 'image',
      src,
      frames: end,
      start: 0,
      x: 0.88,
      y: 0.15,
      scale: 0.15,
    })
  }
  if (options.title) {
    const length = Math.min(end, frames(3, rate))
    clips.push({
      id: 'Title',
      kind: 'text',
      text: options.title,
      frames: length,
      start: 0,
      size: height * 0.12,
      animation: 'rise',
      intro: Math.min(length, frames(0.6, rate)),
    })
  }
  const captions = options.captions ? parseCues(await readFile(options.captions, 'utf8'), rate) : []
  const plan = parsePlan({
    schema: 'arlo.render/1',
    name:
      options.name ??
      output
        .split(/[\\/]/)
        .pop()
        ?.replace(/\.render\.json$/i, '') ??
      'Untitled',
    width,
    height,
    rate,
    clips,
    captions,
  })
  if (extname(output) !== '.json')
    throw Error('Choose a new .render.json filename in the media directory')
  await savePlan(output, plan)
  return plan
}
