import { spliceCues as replaceSpeech } from './splice.ts'
import { frames, parsePlan } from '../src/plan.ts'
import type { Plan, Clip, Cue } from '../src/plan.ts'
import { looks } from '../src/color.ts'

// Only these operations can be proposed. Neither prompts nor model output become code.
const descriptions = {
  amber: 'Warm golden sunlight and rich sunset colours',
  blue: 'Cold moody night with deep blue tones',
  mono: 'Black and white monochrome photography',
  matte: 'Faded retro vintage film with soft contrast',
  cinema: 'Cinematic movie colour grading for my footage',
  zoom: 'Fast punchy zoom transitions between shots',
  wipe: 'Swipe across the screen to reveal the next scene',
  dissolve: 'Gentle emotional transitions that fade smoothly between scenes',
  push: 'Bring the camera slowly closer, add depth and movement to still photographs',
  rise: 'Animate the titles and let text rise up into view',
  sound: 'Soften the sound with audio fades at both ends',
  highlight: 'Highlight the current word with karaoke captions',
  speech: 'Create automatic subtitles timed to the speaker’s voice',
}
export type Action = keyof typeof descriptions
const actions = Object.keys(descriptions) as Action[]
export const phrases = Object.values(descriptions)
const color = ['amber', 'blue', 'mono', 'matte', 'cinema'] as const
const effects = ['zoom', 'wipe', 'dissolve'] as const
const grade = { amber: 'Amber', blue: 'Blue hour', mono: 'Mono', matte: 'Matte', cinema: 'Cinema' }
const rules: Record<Action, RegExp> = {
  amber: /\b(warm(er|th)?|amber|golden|sunset)\b/,
  blue: /\b(cool(er)?|cold|blue|moonlit)\b/,
  mono: /\b(mono(chrome)?|gr[ae]yscale|black (and|&) white|b&w)\b/,
  matte: /\b(matte|vintage|retro|faded)\b/,
  cinema: /\b(cinema(tic)?|film(ic)? look|movie look|colou?r[ -]?grad(e|ing))\b/,
  zoom: /\b(zoom|punchy|dynamic) transitions?\b/,
  wipe: /\b(wipes?|swipes?)\b/,
  dissolve: /\b(dissolves?|cross[ -]?fades?|transitions?|fade between)\b/,
  push: /\b(push[ -]?ins?|ken burns|slow(ly)? zoom|zoom in|camera movement)\b/,
  rise: /\b(animat\w*|mov\w*|rise|rising|float\w*)\b.{0,25}\b(titles?|text|headlines?)\b|\b(titles?|text|headlines?)\b.{0,22}\b(animat\w*|rise|float)\b/,
  sound: /\b(audio|music|sound|score)\b.{0,20}\bfades?\b|\bfade\b.{0,20}\b(audio|music|sound|score)\b/,
  highlight: /\b(karaoke|highlights?|highlighting|word[ -]by[ -]word)\b/,
  speech:
    /\b(transcrib\w*|transcript(ion)?|auto[ -]?caption\w*)\b|\b(sync\w*|time|timed|generate|create|add|auto\w*)\b(?:\s+(?:the|my|english|new|some|automatic|timed|auto|these|video|spoken|word|by|your)){0,4}\s+(subtitles?|captions?)\b|\b(subtitles?|captions?)\b.{0,30}\b(speech|speaker|voice|sync\w*)\b/,
}
export function understand(prompt: string, scores: number[] = []): Action[] {
  const clauses = prompt
    .toLowerCase()
    .replaceAll('’', "'")
    .split(/[,.;!\n]|\bbut\b/)
  const negative = /\b(no|not|don't|never|skip|avoid|without|except|remove|leave|keep .*unchanged)\b/
  const omit = clauses.filter((v) => negative.test(v))
  const intent = clauses.filter((v) => !negative.test(v))
  const found = actions.filter(
    (k) => intent.some((v) => rules[k].test(v)) && !omit.some((v) => rules[k].test(v)),
  )
  // Never infer consent to replace subtitles, or guess at negative instructions.
  if (!found.length && !omit.length) {
    const best = scores.indexOf(Math.max(...scores))
    if (scores[best] >= 0.38 && actions[best] && actions[best] !== 'speech') found.push(actions[best])
  }
  return found.filter((k) =>
    [color, effects].every((group) => {
      const first = group.find((id) => found.includes(id))
      return !group.some((id) => k === id) || k === first
    }),
  )
}
export type Change = { key: Action; name: string; detail: string; count: number }
type Scope = { p: Plan; ids?: Set<string>; speech?: Cue[]; voice?: Clip }
export function propose({ p, ids, voice, speech }: Scope, requested: Action[]) {
  const changes: Change[] = []
  let clips = p.clips
  let captions = p.captions
  let burn = p.burn,
    highlight = p.highlight
  const allowed = (c: Clip) => !c.locked && !c.hidden && (!ids || ids.has(c.id))
  const shot = (c: Clip) =>
    allowed(c) && (c.kind === 'image' || c.kind === 'video') && (!!ids || c.scale >= 0.5)
  const apply = (key: Action, name: string, detail: string, edit: (c: Clip) => Clip) => {
    let count = 0
    clips = clips.map((c) => {
      const after = edit(c)
      if (after !== c) count++
      return after
    })
    changes.push({ key, name, detail, count })
  }
  const look = color.find((k) => requested.includes(k))
  if (look)
    apply(look, grade[look] + ' colour grade', 'Replace grades and LUTs on matching shots.', (c) =>
      shot(c) ? { ...c, grade: looks[grade[look]] } : c,
    )
  const transition = effects.find((k) => requested.includes(k))
  if (transition)
    apply(
      transition,
      { zoom: 'Zoom', wipe: 'Wipe', dissolve: 'Dissolve' }[transition] + ' entrances',
      'Fade or reveal each shot over the layer beneath it. Timing stays fixed.',
      (c) => {
        if (!shot(c) || c.head || c.frames < 3) return c
        const overlap = Math.max(
          2,
          Math.min(frames(transition === 'dissolve' ? 0.65 : 0.35, p.rate), Math.floor(c.frames / 2)),
        )
        return { ...c, transition, overlap }
      },
    )
  if (requested.includes('push'))
    apply('push', 'Slow push-in', 'Add two scale keyframes where there are none.', (c) => {
      if (
        !shot(c) ||
        c.scale >= 20 ||
        c.frames < 2 ||
        c.keys.length > 9998 ||
        c.keys.some((k) => k.property === 'scale')
      )
        return c
      return {
        ...c,
        keys: [
          ...c.keys,
          { property: 'scale', at: c.head, value: c.scale, ease: 'smooth' },
          {
            property: 'scale',
            at: c.head + c.frames - 1,
            value: Math.min(20, c.scale * 1.08),
            ease: 'linear',
          },
        ],
      }
    })
  if (requested.includes('rise'))
    apply('rise', 'Rising titles', 'Replace title entrances with a short upward drift.', (c) =>
      allowed(c) && c.kind === 'text' && !c.head && c.frames >= 2
        ? { ...c, animation: 'rise', intro: Math.min(c.frames, Math.max(2, frames(0.6, p.rate))) }
        : c,
    )
  if (requested.includes('sound'))
    apply('sound', 'Audio fades', 'Soften both ends of each unmuted, untrimmed recording.', (c) => {
      if (
        !allowed(c) ||
        c.mute ||
        c.head ||
        c.tail ||
        !['audio', 'video'].includes(c.kind) ||
        c.frames < 2
      )
        return c
      const n = Math.min(Math.floor(c.frames / 2), Math.max(1, frames(0.45, p.rate)))
      return { ...c, fadeIn: n, fadeOut: n }
    })
  if (requested.includes('speech')) {
    if (voice && speech?.length) {
      captions = replaceSpeech(p.captions, voice, speech)
      burn = true
    }
    changes.push({
      key: 'speech',
      name: 'Timed English captions',
      detail: voice
        ? 'Replace captions within “' + voice.id + '” with the transcript.'
        : 'Choose a clip with dialogue.',
      count: voice ? (speech?.length ?? 0) : 0,
    })
  }
  if (requested.includes('highlight')) {
    if (captions.length) {
      highlight = true
      burn = true
    }
    changes.push({
      key: 'highlight',
      name: 'Word highlights',
      detail: 'Show active words across all captions. Untimed words get equal time.',
      count: captions.length,
    })
  }
  return { changes, next: { ...p, clips, captions, burn, highlight } }
}
export function checkedEdit(scope: Scope, requested: Action[]) {
  const { next, changes } = propose(scope, requested)
  if (!changes.some((c) => c.count)) throw Error('No matching layers. Try a different scope or request.')
  parsePlan(next)
  return next
}
