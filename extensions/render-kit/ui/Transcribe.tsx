import { useState, useRef, useEffect } from 'react'
import { AudioLines } from 'lucide-react'
import { Select } from './Controls.tsx'
import { transcribe, spliceCues } from './speech.ts'
import type { Cue } from '../src/plan.ts'
import type { Inspector } from './Captions.tsx'
export function Transcribe({
  plan: p,
  edit,
  seek,
  error,
  selected,
}: Pick<Inspector, 'plan' | 'edit' | 'seek' | 'error'> & { selected: string }) {
  const clips = p.clips.filter((c) => c.kind === 'video' || c.kind === 'audio')
  const [choice, pick] = useState(
    clips.find((c) => c.id === selected)?.id ?? clips.find((c) => !c.mute)?.id,
  )
  const c = clips.find((v) => v.id === choice) ?? clips[0]
  const ctl = useRef<AbortController | undefined>(undefined)
  const [message, status] = useState(''),
    [draft, set] = useState<Cue[]>()
  useEffect(() => {
    set(undefined)
    status('')
    return () => ctl.current?.abort()
  }, [p, choice])
  async function listen() {
    const job = new AbortController()
    ctl.current = job
    try {
      const result = await transcribe(p, c, job.signal, status)
      if (!job.signal.aborted) set(result)
    } catch (e) {
      if (!job.signal.aborted) error((e as Error).message)
    } finally {
      if (ctl.current === job && !job.signal.aborted) status('')
    }
  }
  return (
    <details className="tool-options">
      <summary>
        <AudioLines />
        Auto captions
      </summary>
      {c ? (
        <>
          <Select label="Spoken audio" choices={clips.map((c) => c.id)} value={c.id} set={pick} />
          <small>
            English · Whisper runs on this device. First use downloads about 65 MB. Review the words
            before applying.
          </small>
          {message ? (
            <button
              onClick={() => {
                ctl.current?.abort()
                status('')
              }}
            >
              Cancel · {message}
            </button>
          ) : (
            <button onClick={listen}>Transcribe clip</button>
          )}
          {draft && (
            <>
              <small>
                {draft.length} cues ·{' '}
                {draft
                  .map((q) => q.text)
                  .join(' ')
                  .slice(0, 165)}
              </small>
              <button
                className="ar-primary"
                onClick={() => {
                  edit({ captions: spliceCues(p.captions, c, draft), burn: true, highlight: true })
                  seek(draft[0].start)
                }}
              >
                Replace captions in clip
              </button>
            </>
          )}
        </>
      ) : (
        <small>Import a video or audio track first.</small>
      )}
    </details>
  )
}
