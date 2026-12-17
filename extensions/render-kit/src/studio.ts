import { review } from './review.ts'
import { parsePlan } from './plan.ts'
import { readPlan, savePlan } from './media.ts'
import { mkdir, mkdtemp, readdir, stat } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { homedir } from 'node:os'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const home = join(homedir(), 'Arlo Studio')
await mkdir(home, { recursive: true })
const rl = createInterface({ input: process.stdin, output: process.stdout })
async function choose() {
  if (process.argv[2]) return resolve(process.argv[2])
  console.log('\n  ARLO STUDIO   /   Local projects\n')
  console.log('  N   New project from media\n  D   Open Afterglow demo\n  O   Open a .render.json file\n')
  const files: { file: string; time: number }[] = []
  for (const entry of await readdir(home, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const folder = join(home, entry.name)
    for (const name of await readdir(folder)) {
      if (!name.endsWith('.render.json')) continue
      const file = join(folder, name)
      files.push({ file, time: (await stat(file)).mtimeMs })
    }
  }
  const recent = files.sort((a, b) => b.time - a.time).slice(0, 10)
  for (const [i, item] of recent.entries()) {
    const p = await readPlan(item.file).catch(() => null)
    console.log(
      '  ' +
        (i + 1) +
        '   ' +
        (p?.name ?? 'Unreadable') +
        '  /  ' +
        (item.file.includes('Draft-') ? 'Autosave' : 'Project') +
        '  /  ' +
        new Date(item.time).toLocaleString(),
    )
  }
  const answer = (await rl.question('\n  Choose [N] > ')).trim().toLowerCase()
  if (answer === 'd') return fileURLToPath(new URL('../demo/Afterglow.render.json', import.meta.url))
  if (answer === 'o') return resolve((await rl.question('Project path > ')).trim().replace(/^"|"$/g, ''))
  if (recent[Number(answer) - 1]) return recent[Number(answer) - 1].file
  if (answer && answer !== 'n') throw Error('Unknown project choice')
  const name = (await rl.question('Project name > ')).trim() || 'Untitled'
  const format = await rl.question('1 Landscape   2 Portrait   3 Square [1] > ')
  const fps = Number((await rl.question('Frames per second [30] > ')) || 30)
  const p = parsePlan({
    schema: 'arlo.render/1',
    name,
    width: format === '2' || format === '3' ? 1080 : 1920,
    height: format === '2' ? 1920 : 1080,
    rate: { num: fps, den: 1 },
    clips: [
      {
        id: 'Starter title',
        kind: 'text',
        text: name,
        frames: 3 * fps,
        start: 0,
        animation: 'rise',
        intro: Math.round(fps / 2),
      },
    ],
  })
  const dest = join(await mkdtemp(join(home, 'Project-')), 'Start.render.json')
  await savePlan(dest, p)
  return dest
}
const file = await choose().finally(() => rl.close())
const session = await review(await readPlan(file), dirname(file))
console.log(
  'Project folder:',
  dirname(file),
  '\nOpen',
  session.url,
  '\nKeep this window open. Press Ctrl+C when finished.',
)
if (process.platform === 'win32')
  spawn('rundll32.exe', ['url.dll,FileProtocolHandler', session.url], { stdio: 'ignore' }).on(
    'error',
    () => console.log('Open the local link above.'),
  )
process.once('SIGINT', () => void session.close())
process.once('SIGTERM', () => void session.close())
