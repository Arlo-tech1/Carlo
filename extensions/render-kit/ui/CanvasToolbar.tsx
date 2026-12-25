import { useRef } from 'react'
import { Clock3, Crop, Diamond, Ellipsis, Layers, Replace, SlidersHorizontal, Type } from 'lucide-react'
import type { Clip } from '../src/plan.ts'
import { Field } from './Controls.tsx'

export type LayerTool = 'position' | 'crop' | 'timing' | 'keyframes'

type Props = {
  clip?: Clip
  motionGraphics?: boolean
  openFonts: () => void
  locked: boolean
  overlaps: number
  overlapId: string
  overlapOpen: boolean
  overlapButton: React.RefObject<HTMLButtonElement | null>
  moreButton: React.RefObject<HTMLButtonElement | null>
  menuOpen: boolean
  showOverlap: () => void
  showMore: () => void
  editText: () => void
  update: (patch: Partial<Clip>) => void
  openTool: (tool: LayerTool) => void
  replace: (file: File) => void
  replacing: boolean
}

export function CanvasToolbar({
  clip,
  motionGraphics,
  openFonts,
  locked,
  overlaps,
  overlapId,
  overlapOpen,
  overlapButton,
  moreButton,
  menuOpen,
  showOverlap,
  showMore,
  editText,
  update,
  openTool,
  replace,
  replacing,
}: Props) {
  const filePicker = useRef<HTMLInputElement>(null)
  const media = clip?.kind === 'image' || clip?.kind === 'video'
  return (
    <div className="canvas-selection-bar" role="group" aria-label="Selected layer actions">
      {clip?.kind === 'text' && (
        <>
          <button
            type="button"
            title="Edit selected text"
            aria-label="Edit selected text"
            disabled={locked}
            onClick={editText}
          >
            <Type /> Edit
          </button>
          <button
            type="button"
            aria-label="Browse and import fonts"
            title={clip.fontLabel ?? clip.font ?? 'Inter'}
            disabled={locked}
            onClick={openFonts}
          >
            Fonts
          </button>
          <div className="canvas-number">
            <Field
              key={clip.id}
              label="Canvas text size"
              min={1}
              max={2000}
              value={clip.size}
              set={(size) => update({ size })}
              disabled={locked}
            />
          </div>
        </>
      )}
      {(clip?.kind === 'text' || clip?.kind === 'shape') && (
        <input
          className="canvas-fill"
          aria-label="Canvas fill color"
          title="Fill color"
          type="color"
          disabled={locked}
          value={clip.color}
          onChange={(event) => update({ color: event.target.value })}
        />
      )}
      {media && (
        <>
          <input
            ref={filePicker}
            hidden
            type="file"
            aria-label="Choose replacement media"
            accept={clip.kind === 'image' ? 'image/*' : 'video/*'}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) replace(file)
            }}
          />
          <button
            type="button"
            title="Replace media"
            aria-label="Replace media"
            disabled={locked || replacing}
            onClick={() => filePicker.current?.click()}
          >
            <Replace /> <span>{replacing ? 'Replacing…' : 'Replace'}</span>
          </button>
          <button
            type="button"
            title="Crop source"
            aria-label="Crop source"
            onClick={() => openTool('crop')}
          >
            <Crop /> <span>Crop</span>
          </button>
        </>
      )}
      {clip?.kind === 'audio' && (
        <div className="canvas-number">
          <Field
            key={clip.id}
            label="Canvas volume percentage"
            min={0}
            max={400}
            value={Math.round(clip.volume * 100)}
            set={(volume) => update({ volume: volume / 100 })}
            disabled={locked}
          />
        </div>
      )}
      {(clip?.kind === 'video' || clip?.kind === 'audio') && (
        <button type="button" title="Timing" aria-label="Timing" onClick={() => openTool('timing')}>
          <Clock3 /> <span>Timing</span>
        </button>
      )}
      {clip && clip.kind !== 'audio' && (
        <button
          type="button"
          title="Edit layer controls"
          aria-label="Position"
          onClick={() => openTool('position')}
        >
          <SlidersHorizontal /> <span>Position</span>
        </button>
      )}
      {motionGraphics && clip && (
        <button
          type="button"
          title="Open keyframes"
          aria-label="Animate layer"
          onClick={() => openTool('keyframes')}
        >
          <Diamond /> <span>Animate</span>
        </button>
      )}
      {overlaps > 1 && (
        <button
          ref={overlapButton}
          type="button"
          className="overlap-trigger"
          aria-label="Pick overlapping layer"
          aria-expanded={overlapOpen}
          aria-controls={overlapId}
          title="Pick overlapping layer"
          onClick={showOverlap}
        >
          <Layers aria-hidden="true" /> <span>Overlap</span> ({overlaps})
        </button>
      )}
      <button
        ref={moreButton}
        type="button"
        aria-label="More layer actions"
        aria-expanded={menuOpen}
        title="More layer actions"
        onClick={showMore}
      >
        <Ellipsis /> <span>More</span>
      </button>
    </div>
  )
}
