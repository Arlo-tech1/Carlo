import { captionScale } from '../src/graphics.ts'
import { browserBuild } from './browserStorage.ts'
import { Transcribe } from './Transcribe.tsx'
import { splitCue, mergeCues } from './timeline.ts'
import { useRef, useEffect, useMemo, useState } from 'react'
import { Plus, Scissors, Trash2, Upload, Merge } from 'lucide-react'
import { Field, Select, Switch, IconButton, download } from './Controls.tsx'
import type { Plan, Cue } from '../src/plan.ts'
import { clock, parseCues, writeCues } from '../src/subtitles.ts'
import { duration, frames } from '../src/plan.ts'

export type Inspector = {
  plan: Plan
  edit: (changes: Partial<Plan>) => void
  frame: number
  seek: (n: number) => void
  error: (e: string) => void
}
export function Captions({
  selected,
  focusCue,
  plan: p,
  edit,
  frame,
  seek,
  error,
  from,
  to,
  name,
}: Inspector & {
  selected: string
  focusCue?: { index: number }
  from: number
  to: number
  name: string
}) {
  const cues = p.captions,
    length = duration(p)
  const smallCues = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')
    return new Set(
      ctx ? p.captions.flatMap((cue, i) => (captionScale(ctx, p, cue) < 0.75 ? [i] : [])) : [],
    )
  }, [p.captions, p.width, p.height, p.captionStyle, p.captionSize])
  const timingBeforeTyping = useRef<{ index: number; beats?: number[] } | undefined>(undefined)
  const file = useRef<HTMLInputElement>(null)
  const [search, filter] = useState('')
  const [appendImport, setAppendImport] = useState(false)
  const [shift, setShift] = useState(0)
  useEffect(() => {
    if (!focusCue) return
    filter('')
    const id = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Cue ' + (focusCue.index + 1) + '"]',
      )
      el?.scrollIntoView({ block: 'nearest' })
      el?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(id)
  }, [focusCue])
  function update(i: number, patch: Partial<Cue>) {
    edit({
      captions: cues.map((c, j) => {
        if (j !== i) return c
        const next = { ...c, ...patch }
        if (patch.text !== undefined) {
          const beats =
            timingBeforeTyping.current?.index === i ? timingBeforeTyping.current.beats : c.beats
          next.beats = beats?.length === next.text.trim().split(/\s+/).length ? beats : undefined
        }
        return next
      }),
    })
  }
  function append() {
    if (cues.some((c) => c.start <= frame && c.end > frame))
      return error('Move to an empty frame or split the current cue.')
    const end = Math.min(
      length,
      frame + frames(2, p.rate),
      cues.find((c) => c.start > frame)?.start ?? length,
    )
    edit({
      captions: [...cues, { start: frame, end, text: 'New caption' }].sort((a, b) => a.start - b.start),
    })
    filter('')
  }
  function split(i: number) {
    const pair = splitCue(cues[i], frame)
    if (pair) edit({ captions: cues.toSpliced(i, 1, ...pair) })
  }
  return (
    <>
      <section>
        {browserBuild && (
          <Transcribe selected={selected} plan={p} edit={edit} error={error} seek={seek} />
        )}
        <Switch label="Burn in captions" on={p.burn} set={(burn) => edit({ burn })} />
        <div className="ar-row">
          <Switch
            label="Highlight spoken words"
            on={!!p.highlight}
            set={(highlight) => edit({ highlight })}
          />
          {p.highlight && (
            <input
              type="color"
              aria-label="Word colour"
              value={p.accent ?? '#ffd95a'}
              onChange={(e) => edit({ accent: e.target.value })}
            />
          )}
        </div>
        {p.highlight && <small>Transcribed words use speech timing. Other lines use even spacing.</small>}
        <div className="ar-row">
          <Select
            label="Style"
            value={p.captionStyle}
            choices={['cinema', 'boxed', 'gold', 'bold']}
            set={(captionStyle) => edit({ captionStyle })}
          />
          <Field
            label="Size · px"
            value={p.captionSize ?? Math.max(4, Math.round(Math.min(p.height * 0.049, p.width * 0.055)))}
            min={4}
            max={600}
            set={(captionSize) => edit({ captionSize })}
          />
        </div>
        <div className="ar-row">
          <Field label="Offset · frames" value={shift} min={-length} max={length} set={setShift} />
          <button
            disabled={!shift || !cues.length}
            onClick={() => {
              if (cues[0].start + shift < 0 || cues[cues.length - 1].end + shift > length)
                return error('The offset would move a cue outside the timeline.')
              edit({ captions: cues.map((c) => ({ ...c, start: c.start + shift, end: c.end + shift })) })
              setShift(0)
            }}
          >
            Apply offset
          </button>
        </div>
      </section>
      <section>
        <div className="ar-row">
          <h3>{cues.length} cues</h3>
          <span className="ar-push" />
          <IconButton label="Import SRT or VTT" click={() => file.current?.click()}>
            <Upload />
          </IconButton>
          <IconButton label="Add caption at playhead" click={append}>
            <Plus />
          </IconButton>
          <input
            type="file"
            accept=".srt,.vtt"
            hidden
            ref={file}
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const captions = parseCues(await f.text(), p.rate)
                const offset = appendImport && cues.length ? cues[cues.length - 1].end : 0
                if (offset + captions.at(-1)!.end > length)
                  throw Error('Captions extend past the composition')
                edit({
                  captions: appendImport
                    ? [
                        ...cues,
                        ...captions.map((c) => ({ ...c, start: c.start + offset, end: c.end + offset })),
                      ]
                    : captions,
                })
                filter('')
              } catch (e) {
                error(String(e))
              }
            }}
          />
        </div>
        {!!cues.length && (
          <Switch label="Append imports after last caption" on={appendImport} set={setAppendImport} />
        )}
        <input
          type="search"
          aria-label="Find captions"
          placeholder="Find captions"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <div className="ar-row">
          {(['srt', 'vtt'] as const).map((fmt) => (
            <button
              key={fmt}
              disabled={!cues.some((c) => c.end > from && c.start < to)}
              onClick={() => download(writeCues(cues, p.rate, fmt, from, to), name + '.' + fmt)}
            >
              Save {fmt.toUpperCase()}
            </button>
          ))}
        </div>
        <small>
          Subtitle downloads use the export range.{' '}
          {appendImport ? 'Imported times start after the last cue.' : 'Import replaces existing cues.'}{' '}
          Undo restores the previous captions.
        </small>
        {cues.map((cue, i) =>
          !cue.text.toLowerCase().includes(search.toLowerCase()) ? null : (
            <div key={i} className={'ar-cue' + (cue.start <= frame && frame < cue.end ? ' current' : '')}>
              <div className="ar-row">
                <button className="ar-time" onClick={() => seek(cue.start)}>
                  {clock(cue.start, p.rate)}
                </button>
                <span className="ar-push" />
                <IconButton
                  label="Split at playhead"
                  disabled={frame <= cue.start || frame >= cue.end || !/\S\s+\S/.test(cue.text)}
                  click={() => split(i)}
                >
                  <Scissors />
                </IconButton>
                <IconButton
                  label="Merge with next"
                  disabled={!cues[i + 1]}
                  click={() =>
                    edit({
                      captions: cues.toSpliced(i, 2, mergeCues(cue, cues[i + 1])),
                    })
                  }
                >
                  <Merge />
                </IconButton>
                <IconButton label="Delete caption" click={() => edit({ captions: cues.toSpliced(i, 1) })}>
                  <Trash2 />
                </IconButton>
              </div>
              {smallCues.has(i) && (
                <small className="ar-warn">
                  This caption shrinks to fit. Split it for easier reading.
                </small>
              )}
              {p.highlight && (
                <small>
                  {cue.beats?.length === cue.text.trim().split(/\s+/).length
                    ? 'Speech timing'
                    : 'Even word spacing'}{' '}
                  {cue.beats && (
                    <button className="ar-link" onClick={() => update(i, { beats: undefined })}>
                      Use even spacing
                    </button>
                  )}
                </small>
              )}
              <textarea
                value={cue.text}
                onFocus={() => {
                  timingBeforeTyping.current = { index: i, beats: cue.beats }
                }}
                onBlur={() => {
                  timingBeforeTyping.current = undefined
                }}
                rows={2}
                aria-label={'Cue ' + (i + 1)}
                onChange={(e) => update(i, { text: e.target.value })}
              />
              <div className="ar-row">
                <Field
                  label="First frame"
                  value={cue.start}
                  min={cues[i - 1]?.end ?? 0}
                  max={cue.end - 1}
                  set={(start) => update(i, { start })}
                />
                <Field
                  label="End excl."
                  value={cue.end}
                  min={cue.start + 1}
                  max={cues[i + 1]?.start ?? length}
                  set={(end) => update(i, { end })}
                />
              </div>
            </div>
          ),
        )}
      </section>
    </>
  )
}
