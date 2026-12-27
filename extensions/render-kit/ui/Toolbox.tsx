import { positionClip } from './timeline.ts'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, ChevronRight, Undo2, ArrowUpRight } from 'lucide-react'
import { parsePlan, seconds, duration, layer, dimensions, clamp } from '../src/plan.ts'
import type { Plan, Clip, Settings } from '../src/plan.ts'
import { clock } from '../src/subtitles.ts'
import { download } from './Controls.tsx'
import { checkLocks } from './cut.ts'
import { matchesWords } from './preferences.ts'
import { guideOptions, margin } from './Guides.tsx'
import {
  asLines,
  blendHex,
  contrast,
  cueIssues,
  cueText,
  distinct,
  jumpTo,
  layout,
  replaceLiteral,
  retime,
  reverseKeys,
  review,
  tapGrid,
  textActions,
} from './editTools.ts'
import './toolbox.css'

export const toolSections = [
  ['Layer navigator', 'Filter by content, visibility, locks or animation'],
  ['Canvas guides', 'Grid, margins, safe zones and crop previews'],
  ['Arrange selection', 'Align centers and distribute layers'],
  ['Type cleanup', 'Change case, spacing and replace text'],
  ['Color palette', 'Swatches, contrast and color replacement'],
  ['Motion tools', 'Reverse, shift and retime keyframes'],
  ['Audio mixer', 'Volume, pan, solo and fades'],
  ['Time & markers', 'Timecode, markers and tempo grid'],
  ['Caption cleanup', 'Find, replace, rebalance and download text'],
  ['Caption review', 'Check reading speed, gaps and line lengths'],
  ['Export range', 'Select and preview a section of the timeline'],
  ['Project check', 'Review layers, audio and export risks'],
  ['Editor preferences', 'Accessibility, playback and display'],
]
export function sectionsFor(plan: Plan) {
  return plan.design
    ? toolSections.filter(
        ([name]) =>
          ![
            'Motion tools',
            'Time & markers',
            'Audio mixer',
            'Export range',
            'Caption cleanup',
            'Caption review',
          ].includes(name),
      )
    : toolSections
}
type Props = {
  initial: string
  close: () => void
  plan: Plan
  picked: Clip[]
  frame: number
  go: (n: number) => void
  pick: (id: string) => void
  edit: (patch: Partial<Plan>) => boolean
  settings: Settings
  setting: (patch: Partial<Settings>) => void
  guides: string[]
  setGuides: (items: string[]) => void
  preferences: string[]
  setPreferences: (items: string[]) => void
  preview?: (start: number, end: number) => void
  openOutput: () => void
  undo: () => void
  canUndo: boolean
}
const preferencesList = [
  'Larger controls',
  'High contrast',
  'Reduced motion',
  'Dark stage',
  'Frame numbers',
  'Hide hints',
  'Lightweight preview',
  'Start at zero',
]
const sound = (c: Clip) => c.kind === 'audio' || c.kind === 'video'
const readable = (c: Clip) => c.kind === 'text' || c.kind === 'shape'
const toggle = (values: string[], v: string) =>
  values.includes(v) ? values.filter((s) => s !== v) : [...values, v]
export function Toolbox({
  initial,
  close,
  plan: p,
  picked,
  frame,
  go,
  pick,
  edit,
  settings,
  setting,
  guides,
  setGuides,
  preferences,
  setPreferences,
  preview,
  openOutput,
  undo,
  canUndo,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [tab, choose] = useState(initial)
  const [status, notify] = useState('')
  const [error, fail] = useState('')
  const [query, search] = useState('')
  const [filter, select] = useState('All layers')
  const [jump, time] = useState('')
  const [tempo, setTempo] = useState('120')
  const [find, look] = useState('')
  const [target, replace] = useState('')
  const [sensitive, match] = useState(false)
  const [all, setAll] = useState(false)
  const [scope, within] = useState(false)
  const [source, sourceColor] = useState(p.background)
  const [color, swatch] = useState('#3654ef')
  const [unit, shift] = useState(1)
  const [lim, limit] = useState(50)
  const body = useRef<HTMLDivElement>(null)
  const count = duration(p),
    from = settings.from,
    to = settings.to ?? count
  const stamp = (n: number) => clock(n, p.rate)
  const markers = distinct((p.beatMarkers ?? []).filter((v) => v < count))
  const name = p.name.replace(/[\\/:*?"<>|]/g, '-')
  const selected = picked.filter((c) => c.id !== 'Blank canvas' && !c.scene)
  const visual = selected.filter(
    (c) => c.kind !== 'audio' && !c.hidden && c.start <= frame && c.start + c.frames > frame,
  )
  const audio = p.clips.filter(sound)
  const tracks = selected.filter(sound)
  const colors = [
    ...new Set([
      p.background,
      ...(p.brand?.colors ?? []),
      ...p.clips
        .filter(readable)
        .flatMap((c) => [c.color, c.gradientColor, c.strokeColor, c.effectColor])
        .filter((v): v is string => !!v),
    ]),
  ]
  const inRange = (c: Plan['captions'][number]) => !scope || (c.start < to && c.end > from)
  const cues = p.captions.filter(inRange)
  const show = (value: string) => {
    if (value !== tab) {
      look('')
      replace('')
      match(false)
      setAll(false)
    }
    choose(value)
    notify('')
    fail('')
    limit(50)
    body.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  function attempt(fn: () => void) {
    fail('')
    notify('')
    try {
      fn()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Check your selection and try again.')
    }
  }
  function apply(change: Partial<Plan>) {
    if (change.clips) checkLocks(p, change.clips)
    if (
      JSON.stringify(change) ===
      JSON.stringify(Object.fromEntries(Object.keys(change).map((k) => [k, p[k as keyof Plan]])))
    ) {
      notify('Already set.')
      return
    }
    try {
      parsePlan({ ...p, ...change })
    } catch {
      throw Error('This would exceed a project limit. Adjust the values or shorten the selection.')
    }
    if (!edit(change)) throw Error('This change conflicts with a locked or grouped layer.')
    notify('Applied · Undo is available.')
  }
  function changeClips(group: Clip[], fn: (c: Clip) => Clip) {
    if (!group.length) throw Error('Select a matching layer first.')
    if (group.some((c) => c.locked)) throw Error('Unlock the affected layers first.')
    const set = new Set(group)
    apply({ clips: p.clips.map((c) => (set.has(c) ? fn(c) : c)) })
  }
  const button = (label: string, fn: () => void, disabled = false) => (
    <button type="button" key={label} disabled={disabled} onClick={() => attempt(fn)}>
      {label}
    </button>
  )
  const check = (label: string, checked: boolean, fn: () => void) => (
    <label className="tool-check" key={label}>
      <input type="checkbox" checked={checked} onChange={fn} />
      {label}
    </label>
  )
  const options = (ids: string[], items: string[], set: (v: string[]) => void) => (
    <div className="tool-grid">
      {ids.map((value) => check(value, items.includes(value), () => set(toggle(items, value))))}
    </div>
  )
  const more = (count: number) => (lim < count ? button('Show more', () => limit(lim + 50)) : null)
  const visit = (n: number, id?: string) => {
    if (id) pick(id)
    go(n)
    close()
  }
  const row = (text: string, sub: string, fn: () => void, key: string | number) => (
    <button key={key} className="tool-row" onClick={() => attempt(fn)}>
      <span>
        <strong>{text}</strong>
        <small>{sub}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  )
  const range = (start: number, end: number) => {
    const a = clamp(start, 0, count - 1),
      b = clamp(end, 1, count)
    if (b <= a) throw Error('Choose a range with at least one frame.')
    setting({ from: a, to: b })
    notify('Range set · ' + stamp(a) + ' – ' + stamp(b - 1))
  }
  const setMarks = (v: number[]) => {
    const next = distinct([...(p.beatMarkers ?? []).filter((n) => n >= count), ...v])
    if (next.length > 10000 || v.some((n) => n < 0 || n >= count))
      throw Error('Use up to 10,000 markers inside the timeline.')
    apply({ beatMarkers: next })
  }
  function navigation() {
    const choices = [
      'All layers',
      'Visible now',
      'Hidden',
      'Locked',
      'Animated',
      'Grouped',
      'Text',
      'Audio',
      'Video',
      'Shape',
      'Image',
    ]
    const list = p.clips.filter((c) => {
      if (
        c.id === 'Blank canvas' ||
        !matchesWords(c.id + ' ' + (c.text ?? '') + ' ' + (c.fontLabel ?? c.font ?? ''), query)
      )
        return false
      switch (filter) {
        case 'All layers':
          return true
        case 'Visible now':
          return c.kind !== 'audio' && !c.hidden && c.start <= frame && c.start + c.frames > frame
        case 'Animated':
          return c.keys.length || c.animation !== 'none'
        case 'Locked':
          return c.locked
        case 'Hidden':
          return c.hidden
        case 'Grouped':
          return c.group || c.scene || c.sceneParent
        default:
          return c.kind === filter.toLowerCase()
      }
    })
    return (
      <>
        <div className="tool-pair">
          <input
            type="search"
            aria-label="Search project layers"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Layer, text or font"
          />
          <select aria-label="Filter layers" value={filter} onChange={(e) => select(e.target.value)}>
            {choices.map((choice) => (
              <option key={choice}>{choice}</option>
            ))}
          </select>
        </div>
        <p role="status">{list.length} matching layers · Select one to jump to its start.</p>
        {list
          .slice(0, lim)
          .map((c) =>
            row(
              c.id,
              c.kind +
                ' · ' +
                stamp(c.start) +
                ' · ' +
                c.frames +
                ' frames' +
                (c.locked ? ' · locked' : '') +
                (c.hidden ? ' · hidden' : ''),
              () => visit(c.start, c.id),
              c.id,
            ),
          )}
        {more(list.length)}
      </>
    )
  }
  function timing() {
    const at = markers.includes(frame)
    return (
      <>
        <p>
          Frame {frame} · {stamp(frame)} · {markers.length} markers
        </p>
        <form
          className="tool-pair"
          onSubmit={(e) => {
            e.preventDefault()
            attempt(() => visit(jumpTo(jump, p.rate, frame, count)))
          }}
        >
          <input
            placeholder="30, 01:10.5 or +2s"
            value={jump}
            aria-label="Frame or time"
            onChange={(e) => time(e.target.value)}
          />
          <button>Go to time</button>
        </form>
        <div className="tool-grid">
          {button(at ? 'Remove marker here' : 'Mark playhead', () =>
            setMarks(at ? markers.filter((n) => n !== frame) : [...markers, frame]),
          )}
          {button('Mark layer starts', () =>
            setMarks([
              ...markers,
              ...p.clips.filter((c) => !c.sceneParent && c.id !== 'Blank canvas').map((c) => c.start),
            ]),
          )}
          {button(
            'Mark caption starts',
            () => setMarks([...markers, ...p.captions.map((c) => c.start)]),
            !p.captions.length,
          )}
          {button(
            'Mark selected keys',
            () =>
              setMarks([
                ...markers,
                ...selected.flatMap((c) =>
                  c.keys
                    .filter((k) => k.at >= c.head && k.at < c.head + c.frames)
                    .map((k) => c.start + k.at - c.head),
                ),
              ]),
            !selected.some((c) => c.keys.length),
          )}
          {button(
            'Clear range markers',
            () => setMarks(markers.filter((n) => n < from || n >= to)),
            !markers.length,
          )}
          {button(
            'Save marker list',
            () =>
              download(
                ['Frame,Time', ...markers.map((n) => n + ',' + stamp(n))].join('\n'),
                name + '-markers.csv',
              ),
            !markers.length,
          )}
        </div>
        <h3>Tempo grid</h3>
        <p>Merge beats into the current export range, starting at its first frame.</p>
        <div className="tool-pair">
          <label>
            BPM{' '}
            <input
              type="number"
              min="20"
              max="400"
              value={tempo}
              onChange={(e) => setTempo(e.target.value)}
            />
          </label>
          {button('Add beats', () => setMarks([...markers, ...tapGrid(p.rate, from, to, Number(tempo))]))}
        </div>
        {markers.slice(0, lim).map((n) => (
          <div className="tool-pair" key={n}>
            {button(stamp(n), () => visit(n))}
            {button('Remove', () => setMarks(markers.filter((x) => x !== n)))}
          </div>
        ))}
        {more(markers.length)}
      </>
    )
  }
  function exportRange() {
    const length = Math.round(p.rate.num / p.rate.den)
    const before = markers.findLast((n) => n <= frame),
      after = markers.find((n) => n > frame)
    const size = dimensions(p, settings.scale)
    return (
      <>
        <p>
          {stamp(from)} – {stamp(to - 1)} · {to - from} frames · {seconds(to - from, p.rate).toFixed(2)}{' '}
          seconds
        </p>
        <p>
          {size.width} × {size.height} · {settings.format.toUpperCase()}{' '}
          {settings.format === 'png' ? 'uses the current frame. Change format for video.' : settings.quality}
        </p>
        <div className="tool-grid">
          {button(
            'Span selection',
            () =>
              range(
                Math.min(...picked.map((c) => c.start)),
                Math.max(...picked.map((c) => c.start + c.frames)),
              ),
            !picked.length,
          )}
          {button('Between markers', () => range(before ?? 0, after ?? count), !markers.length)}
          {button(
            'Caption span',
            () => range(p.captions[0].start, p.captions.at(-1)!.end),
            !p.captions.length,
          )}
          {button('Around playhead ±1s', () => range(frame - length, frame + length))}
          {button('First 5 seconds', () => range(0, length * 5))}
          {button('Last 5 seconds', () => range(count - length * 5, count))}
          {button('Previous segment', () => range(Math.max(0, from - (to - from)), from), from === 0)}
          {button('Next segment', () => range(to, to + to - from), to === count)}
          {button('Full duration', () => range(0, count))}
          {button('Preview range', () => preview?.(from, to), !preview)}
          {button('Jump to in point', () => visit(from))}
          {button('Jump to out point', () => visit(to - 1))}
        </div>
        <h3>Delivery</h3>
        <div className="tool-grid">
          {button('Small proof', () => setting({ scale: 0.5, quality: 'proof' }))}
          {button('Full size master', () => setting({ scale: 1, quality: 'master' }))}
          {button('Export settings', openOutput)}
        </div>
      </>
    )
  }

  function typeTools(captions = false) {
    const texts = (all ? p.clips : selected).filter((c) => c.kind === 'text')
    const matches = (s: string) =>
      !find || (sensitive ? s.includes(find) : s.toLowerCase().includes(find.toLowerCase()))
    const sample = captions ? cues.map((c) => c.text) : texts.map((c) => c.text ?? '')
    const hits = sample.filter(matches)
    const convert = (fn: (v: string) => string, one = false) => {
      let changed = false
      const transform = (s: string) => {
        if (!matches(s) || (one && changed)) return s
        changed = true
        const next = fn(s)
        if (!next.trim()) throw Error('The edit would leave empty text.')
        return next
      }
      if (captions)
        apply({ captions: p.captions.map((c) => (inRange(c) ? cueText(c, transform(c.text)) : c)) })
      else
        changeClips(
          texts.filter((c) => matches(c.text!)),
          (c) => ({ ...c, text: transform(c.text!) }),
        )
    }
    const replaceText = (value: string) => replaceLiteral(value, find, target, sensitive)
    return (
      <>
        {captions
          ? check('Limit to captions intersecting the export range', scope, () => within(!scope))
          : check('All text layers on this canvas', all, () => setAll(!all))}
        <div className="tool-pair">
          <input
            type="search"
            placeholder="Find text"
            aria-label="Find text"
            value={find}
            maxLength={500}
            onChange={(e) => look(e.target.value)}
          />
          <input
            placeholder="Replace with"
            aria-label="Replace with"
            value={target}
            maxLength={500}
            onChange={(e) => replace(e.target.value)}
          />
        </div>
        {check('Match case', sensitive, () => match(!sensitive))}
        <p>
          {hits.length} of {sample.length} {captions ? 'captions' : 'text layers'} · Actions apply to matches.
        </p>
        {find && hits.length > 0 && (
          <div className="tool-example">
            {hits[0].slice(0, 220)} → {replaceText(hits[0]).slice(0, 220)}
          </div>
        )}
        <div className="tool-grid">
          {button('Replace in first match', () => convert(replaceText, true), !find || !hits.length)}
          {button('Replace all', () => convert(replaceText), !find || !hits.length)}
          {Object.entries(textActions)
            .filter(([k]) => !captions || k !== 'One word per line')
            .map(([name, fn]) => button(name, () => convert(fn), !hits.length))}
          {button('Balance two lines', () => convert(asLines), !hits.length)}
        </div>
        {captions && (
          <>
            <h3>Transcript</h3>
            <p>Timing stays with each cue. Changing the word count clears word highlights for that cue.</p>
            <div className="tool-grid">
              {button(
                'Plain text',
                () => download(cues.map((c) => c.text).join('\n'), name + '-transcript.txt'),
                !cues.length,
              )}
              {button(
                'With timestamps',
                () =>
                  download(cues.map((c) => stamp(c.start) + '  ' + c.text).join('\n'), name + '-timed.txt'),
                !cues.length,
              )}
              {button(
                'Close short gaps',
                () =>
                  apply({
                    captions: p.captions.map((c, i) => {
                      const next = p.captions[i + 1]
                      return next &&
                        inRange(c) &&
                        inRange(next) &&
                        seconds(next.start - c.end, p.rate) <= 0.15
                        ? { ...c, end: next.start }
                        : c
                    }),
                  }),
                !cues.length,
              )}
              {button(
                'Merge repeated cues',
                () => {
                  const merged: Plan['captions'] = []
                  for (const c of p.captions) {
                    const prev = merged.at(-1)
                    if (
                      prev &&
                      inRange(c) &&
                      inRange(prev) &&
                      prev.text === c.text &&
                      seconds(c.start - prev.end, p.rate) <= 0.25
                    )
                      merged[merged.length - 1] = { ...prev, end: c.end, beats: undefined }
                    else merged.push(c)
                  }
                  apply({ captions: merged })
                },
                !cues.length,
              )}
            </div>
          </>
        )}
      </>
    )
  }
  function captionReview() {
    const issues = p.captions
      .map((c, i) => ({ c, i, notes: cueIssues(c, i, p.captions, p.rate) }))
      .filter((r) => r.notes.length)
    return (
      <>
        <p>
          Editorial suggestions for {p.captions.length} captions · {issues.length} to review. Select a cue to
          jump there.
        </p>
        <p>
          Checks use 0.8–7 seconds, 20 non-space characters per second, 42 characters per line and two lines
          per caption. Adjust for your audience.
        </p>
        {button(
          'Download review',
          () =>
            download(
              issues
                .map(({ c, i, notes }) => [i + 1, stamp(c.start), notes.join(', '), c.text].join(' · '))
                .join('\n'),
              name + '-caption-review.txt',
            ),
          !issues.length,
        )}
        {issues
          .slice(0, lim)
          .map(({ c, i, notes }) =>
            row(stamp(c.start) + ' · ' + notes.join(', '), c.text, () => visit(c.start), i),
          )}
        {more(issues.length)}
      </>
    )
  }
  function arrange() {
    const actions = [
      ['Leftmost center', 'MinX'],
      ['Center column', 'CenterX'],
      ['Rightmost center', 'MaxX'],
      ['Topmost center', 'MinY'],
      ['Center row', 'CenterY'],
      ['Bottommost center', 'MaxY'],
      ['Space horizontally', 'SpaceX'],
      ['Space vertically', 'SpaceY'],
    ]
    return (
      <>
        <p>
          {visual.length} selected visual layers at this frame. Align their centers or distribute between
          their outermost centers. Animated positions receive a key at this frame.
        </p>
        <div className="tool-grid">
          {actions.map(([label, mode]) =>
            button(
              label,
              () => {
                const adjusted = new Map(layout(visual, frame, mode).map((c) => [c.id, c]))
                changeClips(visual, (c) => adjusted.get(c.id)!)
              },
              visual.length < (mode.startsWith('Space') ? 3 : 2),
            ),
          )}
          {['x', 'y'].map((axis) =>
            button(
              axis === 'x' ? 'Mirror across canvas X' : 'Mirror across canvas Y',
              () =>
                changeClips(visual, (c) => {
                  const pose = layer(c, frame)
                  return positionClip(
                    c,
                    frame,
                    axis === 'x' ? 1 - pose.x : pose.x,
                    axis === 'y' ? 1 - pose.y : pose.y,
                  )
                }),
              !visual.length,
            ),
          )}
        </div>
        <h3>Match first layer</h3>
        <p>Reference · {visual[0]?.id ?? 'Select visible layers'}</p>
        <div className="tool-grid">
          {(['opacity', 'scale', 'rotation'] as const).map((key) =>
            button(
              'Match ' + key,
              () =>
                changeClips(visual.slice(1), (c) => {
                  if (c.keys.some((k) => k.property === key))
                    throw Error('This property is animated. Select a static target.')
                  return { ...c, [key]: layer(visual[0], frame)[key] }
                }),
              visual.length < 2,
            ),
          )}
        </div>
      </>
    )
  }
  function motion() {
    const group = selected.filter((c) => c.keys.length)
    const map = (fn: (c: Clip) => Clip['keys']) => changeClips(group, (c) => ({ ...c, keys: fn(c) }))
    const keys = distinct(
      group.flatMap((c) =>
        c.keys.filter((k) => k.at >= c.head && k.at < c.head + c.frames).map((k) => c.start + k.at - c.head),
      ),
    )
    const delta = () => {
      if (!Number.isInteger(unit) || unit < 1) throw Error('Enter a whole number of frames.')
      return unit
    }
    return (
      <>
        <p>
          {group.length} animated layers in selection · {keys.length} visible key positions. Retiming affects
          all source keys, including trimmed handles.
        </p>
        <label>
          Step in frames
          <input type="number" min={1} value={unit || ''} onChange={(e) => shift(Number(e.target.value))} />
        </label>
        <div className="tool-grid">
          {button('Shift earlier', () => map((c) => retime(c, 1, -delta())), !group.length)}
          {button('Shift later', () => map((c) => retime(c, 1, delta())), !group.length)}
          {button(
            'Start keys here',
            () => map((c) => retime(c, 1, frame - c.start + c.head - Math.min(...c.keys.map((k) => k.at)))),
            !group.length,
          )}
          {button('Double speed', () => map((c) => retime(c, 0.5)), !group.length)}
          {button('Half speed', () => map((c) => retime(c, 2)), !group.length)}
          {button(
            'Fit keys to clip',
            () =>
              map((c) => {
                const at = c.keys.map((k) => k.at),
                  min = Math.min(...at),
                  span = Math.max(...at) - min
                return retime(c, span ? (c.frames - 1) / span : 1, c.head - min)
              }),
            !group.length,
          )}
          {button('Reverse each property', () => map(reverseKeys), !group.length)}
          {button(
            'Straighten paths',
            () => map((c) => c.keys.map((k) => ({ ...k, pathIn: undefined, pathOut: undefined }))),
            !group.length,
          )}
          {button(
            'Linear timing',
            () => map((c) => c.keys.map((k) => ({ ...k, ease: 'linear', curve: undefined }))),
            !group.length,
          )}
          {button(
            'Smooth timing',
            () => map((c) => c.keys.map((k) => ({ ...k, ease: 'smooth', curve: undefined }))),
            !group.length,
          )}
          {button(
            'Save key times',
            () => download(keys.map((n) => n + ' · ' + stamp(n)).join('\n'), name + '-keys.txt'),
            !keys.length,
          )}
        </div>
        {keys.slice(0, lim).map((n) => row(stamp(n), 'Frame ' + n, () => visit(n), n))}
        {more(keys.length)}
      </>
    )
  }
  function palette() {
    const hex = color.toUpperCase()
    const match = (c: Clip) =>
      readable(c) && [c.color, c.gradientColor, c.strokeColor, c.effectColor].includes(source)
    const uses = p.clips.filter(match)
    const contrastInk = (against: string) =>
      contrast(against, '#ffffff') > contrast(against, '#000000') ? '#ffffff' : '#000000'
    const text = selected.filter((c) => c.kind === 'text')
    const fill = selected.filter(readable)
    const replace = () => {
      const clips = p.clips.map((c) =>
        !match(c)
          ? c
          : {
              ...c,
              color: c.color === source ? color : c.color,
              gradientColor: c.gradientColor === source ? color : c.gradientColor,
              strokeColor: c.strokeColor === source ? color : c.strokeColor,
              effectColor: c.effectColor === source ? color : c.effectColor,
            },
      )
      apply({ background: p.background === source ? color : p.background, clips })
      sourceColor(color)
    }
    return (
      <>
        <p>Current canvas and brand colors · Pick a source swatch, then choose its replacement.</p>
        <div className="tool-swatches">
          {colors.slice(0, lim).map((v) => (
            <button
              key={v}
              aria-label={'Choose ' + v}
              aria-pressed={source === v}
              title={v}
              style={{ backgroundColor: v }}
              onClick={() => {
                sourceColor(v)
                swatch(v)
              }}
            />
          ))}
        </div>
        {more(colors.length)}
        <div className="tool-pair">
          <label>
            Source {source}
            <input type="color" value={source} onChange={(e) => sourceColor(e.target.value)} />
          </label>
          <label>
            New {hex}
            <input type="color" value={color} onChange={(e) => swatch(e.target.value)} />
          </label>
        </div>
        <div className="tool-example" style={{ backgroundColor: p.background, color }}>
          Aa · {contrast(color, p.background).toFixed(2)}∶1 on base color
        </div>
        <div className="tool-grid">
          {button('Lighten 15%', () => swatch(blendHex(color, '#ffffff', 0.15)))}
          {button('Darken 15%', () => swatch(blendHex(color, '#000000', 0.15)))}
          {button('Set background', () => apply({ background: color, transparent: false }))}
          {button('Fill selection', () => changeClips(fill, (c) => ({ ...c, color })), !fill.length)}
          {button(
            'Contrast text',
            () => changeClips(text, (c) => ({ ...c, color: contrastInk(p.background) })),
            !text.length,
          )}
          {button(
            'Replace on canvas (' + (uses.length + Number(p.background === source)) + ')',
            replace,
            !uses.length && p.background !== source,
          )}
          {button(
            'Save to brand',
            () =>
              apply({
                brand: {
                  logos: [],
                  fonts: [],
                  ...p.brand,
                  colors: [...new Set([...(p.brand?.colors ?? []), color])],
                },
              }),
            p.brand?.colors.includes(color) || p.brand?.colors.length === 32,
          )}
          {button('Save palette', () => download(colors.join('\n'), name + '-colors.txt'))}
        </div>
        <p>
          Replacement covers text and shape fills, strokes, effects, gradients and the background. Other pages
          and saved brand colors are preserved.
        </p>
      </>
    )
  }

  function mixer() {
    const audioOnly = audio.filter((c) => c.kind === 'audio')
    const video = audio.filter((c) => c.kind === 'video')
    const gain = (db: number) =>
      changeClips(tracks, (c) => {
        const adjust = (v: number) => clamp(v * 10 ** (db / 20), 0, 4)
        return {
          ...c,
          volume: adjust(c.volume),
          keys: c.keys.map((k) => (k.property === 'volume' ? { ...k, value: adjust(k.value) } : k)),
        }
      })
    const fade = (c: Clip) => Math.min(Math.floor(c.frames / 2), Math.round((0.25 * p.rate.num) / p.rate.den))
    return (
      <>
        <p>
          {tracks.length} selected · {audio.filter((c) => !c.mute).length} of {audio.length} sources enabled ·
          Master {Math.round(p.master * 100)}%
        </p>
        <p>
          These changes affect the saved mix and export. Use the speaker in the player for preview-only mute.
        </p>
        <div className="tool-grid">
          {button('Reset master', () => apply({ master: 1 }))}
          {button('Mute video sound', () => changeClips(video, (c) => ({ ...c, mute: true })), !video.length)}
          {button(
            'Enable audio tracks',
            () => changeClips(audioOnly, (c) => ({ ...c, mute: false })),
            !audioOnly.length,
          )}
          {button(
            'Keep selected sound only',
            () => changeClips(audio, (c) => ({ ...c, mute: !tracks.includes(c) })),
            !tracks.length,
          )}
        </div>
        <h3>Selected sources</h3>
        <div className="tool-grid">
          {button('Gain −3 dB', () => gain(-3), !tracks.length)}
          {button('Gain +3 dB', () => gain(3), !tracks.length)}
          {button('Center pan', () => changeClips(tracks, (c) => ({ ...c, pan: 0 })), !tracks.length)}
          {button('Mirror pan', () => changeClips(tracks, (c) => ({ ...c, pan: -c.pan })), !tracks.length)}
          {button(
            'Fade edges · 250 ms',
            () => changeClips(tracks, (c) => ({ ...c, fadeIn: c.head + fade(c), fadeOut: c.tail + fade(c) })),
            !tracks.length,
          )}
          {button(
            'Clear fades',
            () => changeClips(tracks, (c) => ({ ...c, fadeIn: 0, fadeOut: 0 })),
            !tracks.length,
          )}
        </div>
        <h3>Sources</h3>
        {!audio.length && <p>Import audio or a video to see it here.</p>}
        {audio.slice(0, lim).map((c) => (
          <div key={c.id} className="tool-track">
            {row(
              c.id,
              c.kind +
                ' · ' +
                stamp(c.start) +
                ' · ' +
                Math.round(c.volume * 100) +
                '%' +
                (c.keys.some((k) => k.property === 'volume') ? ' · animated' : ''),
              () => visit(c.start, c.id),
              c.id,
            )}
            {button(
              c.locked ? 'Locked' : c.mute ? 'Enable' : 'Mute',
              () => changeClips([c], (v) => ({ ...v, mute: !v.mute })),
              !!c.locked,
            )}
          </div>
        ))}
        {more(audio.length)}
      </>
    )
  }
  function projectCheck() {
    const list = review(p)
    return (
      <>
        <p>
          {p.clips.length} layers · {audio.length} media sources · {p.captions.length} captions
        </p>
        <p>
          {list.length
            ? list.length + ' items to review. Some may be intentional.'
            : 'No issues found in these settings.'}{' '}
          This checks the plan. Export settings also checks files and fonts.
        </p>
        <div className="tool-grid">
          {button('Save report', () =>
            download(
              [p.name, ...list.map((v) => [stamp(v.n), v.label, v.id ?? 'Project'].join(' · '))].join('\n'),
              name + '-review.txt',
            ),
          )}
          {button('Export settings', openOutput)}
        </div>
        {list
          .slice(0, lim)
          .map(({ n, label, id }, i) =>
            row(label, (id ?? 'Project') + ' · ' + stamp(n), () => visit(n, id), i),
          )}
        {more(list.length)}
      </>
    )
  }
  function content() {
    switch (tab) {
      case 'Layer navigator':
        return navigation()
      case 'Canvas guides':
        return (
          <>
            <p>Preview only. The vertical social guide is approximate. Guides stay out of exports.</p>
            {options([...guideOptions, 'Dark lines', 'Hide guides'], guides, setGuides)}
            {['Action safe', 'Title safe']
              .filter((key) => guides.includes(key))
              .map((key) => (
                <label key={key}>
                  {key} margin · {margin(guides, key)}%
                  <input
                    aria-label={key + ' margin'}
                    type="range"
                    min="1"
                    max="40"
                    value={margin(guides, key)}
                    onChange={(e) =>
                      setGuides([
                        ...guides.filter((v) => !v.startsWith(key + '=')),
                        key + '=' + e.target.value,
                      ])
                    }
                  />
                </label>
              ))}
            {button('Clear guides', () => setGuides([]))}
          </>
        )
      case 'Arrange selection':
        return arrange()
      case 'Type cleanup':
        return typeTools()
      case 'Motion tools':
        return motion()
      case 'Audio mixer':
        return mixer()
      case 'Color palette':
        return palette()
      case 'Time & markers':
        return timing()
      case 'Caption cleanup':
        return typeTools(true)
      case 'Caption review':
        return captionReview()
      case 'Export range':
        return exportRange()
      case 'Project check':
        return projectCheck()
      case 'Editor preferences':
        return (
          <>
            <p>On this browser. Starting position and preview quality apply when you next open a project.</p>
            {options(preferencesList, preferences, setPreferences)}
            {button('Restore editor defaults', () => {
              setPreferences([])
              setGuides([])
            })}
          </>
        )
      default:
        return (
          <div className="tool-index">
            {sectionsFor(p).map(([title, sub]) => row(title, sub, () => show(title), title))}
          </div>
        )
    }
  }
  return createPortal(
    <dialog
      aria-labelledby="toolbox-title"
      ref={ref}
      className={'carlo-tools' + (preferences.includes('High contrast') ? ' contrast-tools' : '')}
      onCancel={close}
    >
      <header>
        <div>
          <small>{p.name}</small>
          <h2 id="toolbox-title">Editing tools</h2>
        </div>
        <button aria-label="Close editing tools" onClick={close}>
          <X size={19} />
        </button>
      </header>
      <div className="tool-bar">
        <select value={tab} aria-label="Tool section" onChange={(e) => show(e.target.value)}>
          <option>Overview</option>
          {sectionsFor(p).map(([label]) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        <button
          disabled={!canUndo}
          onClick={() => {
            undo()
            notify('Last project change undone.')
            fail('')
          }}
        >
          <Undo2 size={15} /> Undo
        </button>
      </div>
      <div className="tool-body" ref={body} key={tab}>
        {content()}
      </div>
      <footer>
        <span role="status" className={error ? 'tool-error' : ''}>
          {error || status || selected.length + ' selected · ' + stamp(frame)}
        </span>
        <button onClick={close}>
          Done <ArrowUpRight size={14} />
        </button>
      </footer>
    </dialog>,
    document.body,
  )
}
