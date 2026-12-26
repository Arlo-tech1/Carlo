import { useEffect, useRef, useState } from 'react'
import { Sparkles, X, ArrowRight, Check, WandSparkles } from 'lucide-react'
import type { Plan, Clip, Cue } from '../src/plan.ts'
import { checkedEdit, phrases, propose, understand } from './assistantPlan.ts'
import type { Action } from './assistantPlan.ts'
import { transcribe } from './speech.ts'
import { infer } from './inference.ts'
import { IconButton } from './Controls.tsx'

const examples = [
  [
    'Spoken word',
    'Make it cinematic, add emotional transitions, sync subtitles with the speaker and highlight each word.',
  ],
  ['Travel film', 'Use warm sunset colours, slow push-ins, animated titles and audio fades.'],
  ['Film noir', 'Go black and white with soft dissolves and rising titles.'],
]
export function Assistant({
  p,
  picked,
  apply,
  close,
}: {
  p: Plan
  picked: Clip[]
  apply: (v: Plan) => void
  close: () => void
}) {
  const modal = useRef<HTMLElement>(null)
  const controller = useRef<AbortController | undefined>(undefined)
  const [source] = useState(p)
  const recordings = p.clips.filter((c) => c.kind === 'video' || c.kind === 'audio')
  const [choice, pick] = useState(
    (
      recordings.find((c) => picked.includes(c) && !c.mute) ??
      recordings.find((c) => !c.mute) ??
      recordings[0]
    )?.id,
  )
  const voice = recordings.find((c) => c.id === choice)
  const [selection, scope] = useState(false)
  const [prompt, write] = useState('')
  const [smart, setSmart] = useState(false)
  const [status, report] = useState('')
  const [issue, error] = useState('')
  const [note, tell] = useState('')
  const [requested, review] = useState<Action[]>([])
  const [checked, tick] = useState<Action[]>([])
  const [speech, setSpeech] = useState<Cue[]>()
  const ids = selection ? new Set(picked.map((c) => c.id)) : undefined
  const options = { p, ids, voice, speech }
  const { changes } = propose(options, requested)
  if (speech && !checked.includes('speech')) {
    const highlight = changes.find((c) => c.key === 'highlight')
    if (highlight) highlight.count = p.captions.length
  }
  const enabled = checked.filter((k) => changes.some((c) => c.key === k && c.count > 0))
  const busy = !!status
  const reviewing = !!requested.length
  useEffect(() => {
    const el = modal.current!
    el.querySelector<HTMLTextAreaElement>('textarea')?.focus()
    return () => {
      controller.current?.abort()
    }
  }, [])
  function stop() {
    controller.current?.abort()
    report('')
  }
  async function plan() {
    const job = new AbortController()
    controller.current = job
    const { signal } = job
    error('')
    tell('')
    setSpeech(undefined)
    try {
      let actions = understand(prompt)
      if (smart && !actions.length) {
        report('Opening the language model…')
        const scores = await infer<number[]>(
          { task: 'match', texts: [prompt, ...phrases] },
          signal,
          report,
        )
        actions = understand(prompt, scores)
        if (actions.length)
          tell('Closest match from the language model. Check this suggestion before applying.')
      }
      if (!actions.length)
        throw Error(
          'Try a specific look, transition, title animation, sound fade or caption request.' +
            (!smart ? ' Enable flexible phrasing for similar requests.' : ''),
        )
      let cues: Cue[] | undefined
      if (actions.includes('speech') && voice) {
        try {
          cues = await transcribe(p, voice, signal, report)
        } catch (e) {
          signal.throwIfAborted()
          tell('Could not generate captions. ' + (e as Error).message)
        }
      }
      signal.throwIfAborted()
      setSpeech(cues)
      review(actions)
      tick(
        propose({ ...options, speech: cues }, actions)
          .changes.filter((c) => c.count)
          .map((c) => c.key),
      )
    } catch (e) {
      if (!signal.aborted) error((e as Error).message)
    } finally {
      if (!signal.aborted) report('')
    }
  }
  function confirm() {
    try {
      if (p !== source) throw Error('The project changed. Reopen Carlo to plan an edit.')
      const result = checkedEdit(options, enabled)
      apply(result)
      close()
    } catch (e) {
      error((e as Error).message)
    }
  }
  return (
    <section
      ref={modal}
      className="carlo workspace-utility"
      aria-labelledby="carlo-title"
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') close()
      }}
    >
      <div className="ar-row carlo-head">
        <span>
          <Sparkles size={19} />
        </span>
        <div>
          <h2 id="carlo-title">Carlo</h2>
          <div>Editing assistant</div>
        </div>
        <span className="ar-push" />
        <IconButton label="Close Carlo" click={close}>
          <X />
        </IconButton>
      </div>
      {reviewing ? (
        <>
          <h2>Review your edit</h2>
          <p className="carlo-quote">{prompt}</p>
          <p>
            {selection ? 'Selected layers' : 'Whole project'} · Hidden and locked layers stay unchanged.{' '}
            {ids ? '' : 'Small overlays are excluded from shot effects.'}
          </p>
          <div className="carlo-list">
            {changes.map((c) => (
              <label key={c.key}>
                <input
                  type="checkbox"
                  checked={enabled.includes(c.key)}
                  disabled={!c.count}
                  onChange={(e) =>
                    tick(e.target.checked ? [...checked, c.key] : checked.filter((k) => k !== c.key))
                  }
                />
                <span>
                  <b>{c.name}</b>
                  <span>{c.detail}</span>
                </span>
                <strong>
                  {c.count
                    ? c.count +
                      (c.key === 'speech' || c.key === 'highlight'
                        ? c.count === 1
                          ? ' cue'
                          : ' cues'
                        : c.count === 1
                          ? ' layer'
                          : ' layers')
                    : 'No match'}
                </strong>
              </label>
            ))}
          </div>
          {speech && (
            <details className="carlo-transcript" open>
              <summary>Transcript preview</summary>
              <p>{speech.map((s) => s.text).join(' ')}</p>
            </details>
          )}
          {note && <p role="status">{note}</p>}
          {!enabled.length && <p>Select an available change or go back to revise your request.</p>}
          <p>You can undo the whole edit in one step.</p>
        </>
      ) : (
        <>
          <h2>What would you like to change?</h2>
          <textarea
            autoFocus
            rows={3}
            aria-label="Editing request"
            disabled={busy}
            placeholder="Give this film a cinematic look with gentle dissolves…"
            maxLength={500}
            value={prompt}
            onChange={(e) => {
              write(e.target.value)
              error('')
            }}
          />
          <div className="carlo-examples">
            {examples.map(([name, text]) => (
              <button
                key={name}
                disabled={busy}
                onClick={() => {
                  write(text)
                  error('')
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="carlo-fields">
            <label>
              Apply layer edits to
              <select
                disabled={busy}
                value={selection ? 'some' : 'all'}
                onChange={(e) => scope(e.target.value === 'some')}
              >
                <option value="all">Whole project</option>
                <option disabled={!picked.length} value="some">
                  Selection ({picked.length})
                </option>
              </select>
            </label>
            <label>
              Voice for auto captions
              <select
                disabled={busy || !voice}
                value={choice ?? ''}
                onChange={(e) => pick(e.target.value)}
              >
                {!voice && <option value="">Import a recording first</option>}
                {recordings.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="ar-row carlo-smart">
            <input
              type="checkbox"
              checked={smart}
              disabled={busy}
              onChange={(e) => setSmart(e.target.checked)}
            />
            Flexible phrasing · on-device AI
          </label>
          <p>
            Carlo understands grades, transitions, slow push-ins, titles, sound fades and captions.
            Flexible phrasing matches unfamiliar wording to one of these edits.
          </p>
          <p>
            First use downloads models for flexible phrasing or English transcription. Your prompt and
            media stay in this browser.
          </p>
        </>
      )}
      {issue && (
        <p className="carlo-error" role="alert">
          {issue}
        </p>
      )}
      <div className="ar-row carlo-actions">
        {busy ? (
          <>
            <span role="status">{status}</span>
            <span className="ar-push" />
            <button onClick={stop}>Cancel</button>
          </>
        ) : reviewing ? (
          <>
            <button
              onClick={() => {
                review([])
                error('')
              }}
            >
              Back
            </button>
            <span className="ar-push" />
            <button className="ar-primary" disabled={!enabled.length} onClick={confirm}>
              <Check /> Apply edits
            </button>
          </>
        ) : (
          <>
            <WandSparkles size={15} />
            Review before applying
            <span className="ar-push" />
            <button className="ar-primary" disabled={!prompt.trim()} onClick={plan}>
              Plan edit <ArrowRight />
            </button>
          </>
        )}
      </div>
    </section>
  )
}
