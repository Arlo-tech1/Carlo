import type { Plan, Range } from '../src/plan.ts'
import { hasAsset, loadFont } from './browserStorage.ts'

export async function preflight(plan: Plan, settings: Range) {
  const errors: string[] = [],
    warnings: string[] = []
  const clips = plan.clips.filter((c) => c.start < settings.to && c.start + c.frames > settings.from)
  const sources = new Map<string, string[]>()
  for (const c of clips)
    for (const src of [c.src, c.fontFile]) {
      if (src) sources.set(src, [...(sources.get(src) ?? []), c.id])
    }
  for (const [src, names] of sources) {
    if (!(await hasAsset(src)))
      errors.push(
        'Missing asset for ' +
          [...new Set(names)].join(', ') +
          '. Restore a full project backup or reimport the file.',
      )
  }
  const fonts = new Map(
    clips.filter((c) => c.kind === 'text' && !c.hidden).map((c) => [c.font ?? 'Inter', c]),
  )
  await document.fonts.ready
  for (const [font, c] of fonts) {
    try {
      await loadFont(c)
      await document.fonts.load('900 32px "' + font + '"')
      if (!c.fontFile && !['Inter', 'serif', 'sans-serif', 'monospace', 'system-ui'].includes(font)) {
        const ctx = document.createElement('canvas').getContext('2d')!
        const sample = 'Carlo MWijl 0123456789'
        const widths = ['monospace', 'serif'].map((fallback) => {
          ctx.font = '900 32px ' + fallback
          const base = ctx.measureText(sample).width
          ctx.font = '900 32px "' + font + '", ' + fallback
          return ctx.measureText(sample).width === base
        })
        if (widths.every(Boolean))
          warnings.push(
            'Font "' +
              (c.fontLabel || font) +
              '" appears unavailable. Import the font or choose another typeface to avoid substitution.',
          )
      }
    } catch {
      errors.push(
        'Cannot load font "' +
          (c.fontLabel || font) +
          '" for ' +
          c.id +
          '. Reimport the font before export.',
      )
    }
  }
  if (!clips.some((c) => c.kind !== 'audio' && !c.hidden))
    warnings.push('This range contains no visible layers.')
  return { errors, warnings }
}
