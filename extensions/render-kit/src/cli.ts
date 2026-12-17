import { parseArgs } from 'node:util'
import { dirname, extname, resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { assemble } from './assemble.ts'
import { readPlan, render, writeCues, range, inspect, duration } from './index.ts'
import { review } from './review.ts'

async function main() {
  const options = Object.fromEntries(
    [
      'name',
      'size',
      'rate',
      'dissolve',
      'fit',
      'music',
      'overlay',
      'captions',
      'title',
      'from',
      'to',
      'scale',
      'quality',
      'port',
    ].map((k) => [k, { type: 'string' as const }]),
  )
  const {
    values,
    positionals: [action, file, ...rest],
  } = parseArgs({
    allowPositionals: true,
    options: { ...options, silent: { type: 'boolean' }, clean: { type: 'boolean' } },
  })
  if (!action || !file)
    throw Error(
      'Use npm run arlo -- assemble <new.render.json> <clips...> | inspect <plan> | review <plan> | export <plan> <new.mp4|webm|mov|png|srt|vtt>',
    )
  const { silent, clean, ...args } = values as Record<string, string | undefined> & {
    silent?: boolean
    clean?: boolean
  }
  if (action === 'assemble') {
    const p = await assemble(file, rest, args)
    console.log('Saved', file, duration(p), 'frames')
    return
  }
  const p = await readPlan(file),
    root = dirname(resolve(file))
  if (clean) p.burn = false
  if (action === 'review') {
    const app = await review(p, root, Number(args.port ?? 0))
    console.log(
      'Open this private local link in your browser\n' +
        app.url +
        '\nPress Ctrl+C to stop and remove temporary renders.',
    )
    const stop = () => void app.close().catch(console.error)
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    return
  }
  if (action === 'inspect') {
    const assets = await inspect(p, root, range(p, {}))
    console.table(
      [...assets.entries()].map(([src, a]) => ({
        src,
        width: a.width,
        height: a.height,
        duration: a.duration,
        video: a.v?.codec_name,
        audio: a.a?.codec_name,
      })),
    )
    return
  }
  if (action !== 'export' || !rest[0]) throw Error('Expected export <plan> <new output file>')
  const output = rest[0],
    format = extname(output).toLowerCase().slice(1)
  const settings = {
    from: Number(args.from ?? 0),
    to: args.to === undefined ? undefined : Number(args.to),
    scale: Number(args.scale ?? 1),
    quality: args.quality,
    audio: !silent,
  }
  if (format === 'srt' || format === 'vtt') {
    const o = range(p, settings)
    await writeFile(output, writeCues(p.captions, p.rate, format, o.from, o.to), { flag: 'wx' })
    return
  }
  const controller = new AbortController()
  process.once('SIGINT', () => controller.abort())
  let previous = 0
  const result = await render(p, {
    root,
    output,
    settings: { ...settings, format },
    signal: controller.signal,
    progress: (v) => {
      if (Date.now() - previous > 500 || v.phase === 'complete') {
        process.stderr.write(
          '\r' +
            v.phase +
            ' · ' +
            v.frames +
            '/' +
            v.total +
            ' painted · ' +
            v.encoded +
            ' encoded       ',
        )
        previous = Date.now()
      }
    },
  })
  const report = { ...result, peaks: undefined }
  console.log('\n', report)
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
