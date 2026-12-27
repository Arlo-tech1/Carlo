import { useRef, type ReactNode } from 'react'
import {
  Settings2,
  Lock,
  Unlock,
  Copy,
  Trash2,
  WandSparkles,
  Clock3,
  Crop,
  Diamond,
  Ellipsis,
  Layers,
  Replace,
  SlidersHorizontal,
  Type,
} from 'lucide-react'
import type { Clip } from '../src/plan.ts'
import { Field } from './Controls.tsx'
import type { EditTask } from './Workspace.tsx'

export type LayerTool = EditTask

type Props = {
  view: () => void
  action: (op: 'lock' | 'unlock' | 'duplicate' | 'delete') => void
  selectionTools?: ReactNode
  handleBar: (element: HTMLDivElement | null) => void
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
  view,
  action,
  selectionTools,
  handleBar,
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
      <div className="selection-scroll">
        {selectionTools}
        {clip?.kind === 'shape' && (
          <>
            <button onClick={() => openTool('shape')}>Shape</button>
            <div className="canvas-number">
              <Field
                label="Canvas shape width"
                value={clip.w!}
                min={1}
                max={16384}
                disabled={locked}
                set={(w) => update({ w })}
              />
            </div>
            <div className="canvas-number">
              <Field
                label="Canvas shape height"
                value={clip.h!}
                min={1}
                max={16384}
                disabled={locked}
                set={(h) => update({ h })}
              />
            </div>
          </>
        )}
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
              <span className="selection-font">{clip.fontLabel ?? clip.font ?? 'Inter'}</span>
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
            <select
              aria-label="Canvas text alignment"
              value={clip.align ?? 'center'}
              disabled={locked}
              onChange={(event) => update({ align: event.target.value as Clip['align'] })}
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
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
        {clip?.kind === 'text' && <button onClick={() => openTool('text')}>Type settings</button>}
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
            <button type="button" onClick={() => openTool('adjust')}>
              <SlidersHorizontal /> Adjust
            </button>
          </>
        )}
        {(clip?.kind === 'image' || clip?.kind === 'shape') && (
          <button onClick={() => openTool('position')}>Opacity</button>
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
          <button
            type="button"
            aria-pressed={clip.mute}
            disabled={locked}
            onClick={() => update({ mute: !clip.mute })}
          >
            Mute
          </button>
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
        {(clip?.kind === 'video' || clip?.kind === 'audio') && (
          <button onClick={() => openTool('audio')}>Audio</button>
        )}
        {clip && (
          <div className="selection-quick">
            <button
              title={locked ? 'Unlock selection' : 'Lock selection'}
              aria-label={locked ? 'Unlock selection' : 'Lock selection'}
              onClick={() => action(locked ? 'unlock' : 'lock')}
            >
              {locked ? <Unlock /> : <Lock />}
            </button>
            <button
              title="Duplicate selection"
              aria-label="Duplicate selection"
              disabled={locked}
              onClick={() => action('duplicate')}
            >
              <Copy />
            </button>
            <button
              title="Delete selection"
              aria-label="Delete selection"
              disabled={locked}
              onClick={() => action('delete')}
            >
              <Trash2 />
            </button>
          </div>
        )}
        {clip && clip.kind !== 'audio' && (
          <button onClick={() => openTool('style')}>
            <WandSparkles /> Effects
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
        <div ref={handleBar} className="transform-handles" />
      </div>
      <button
        type="button"
        className="canvas-settings"
        onClick={view}
        aria-label="Canvas settings"
        title="Background, motion paths and preview"
      >
        <Settings2 />
      </button>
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
