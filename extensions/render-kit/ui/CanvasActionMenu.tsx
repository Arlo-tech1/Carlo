import { useEffect, useRef, useState } from 'react'
import {
  AlignCenter,
  AlignCenterVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Type,
  Diamond,
  AudioLines,
  Clock,
  Blend,
  Scan,
  Shapes,
  SlidersHorizontal,
  Crop,
  Palette,
  Move,
  Files,
  Layers,
  Lock,
  LockOpen,
  Trash2,
  X,
} from 'lucide-react'
import './canvas-actions.css'
import type { LayerTool } from './CanvasToolbar.tsx'

export type CanvasAction =
  | 'copy'
  | 'paste'
  | 'duplicate'
  | 'delete'
  | 'lock'
  | 'unlock'
  | 'forward'
  | 'backward'
  | 'front'
  | 'back'
  | 'center-x'
  | 'center-y'

type Props = {
  anchor: { x?: number; y?: number }
  selection?: { name: string; locked: boolean; kind?: string }
  openTool?: (tool: LayerTool) => void
  canPaste: boolean
  action: (command: CanvasAction) => void
  overlap?: () => void
  close: (restoreFocus?: boolean) => void
}

const editIcons = {
  all: SlidersHorizontal,
  text: Type,
  shape: Shapes,
  audio: AudioLines,
  timing: Clock,
  appearance: Blend,
  tracking: Scan,
  keyframes: Diamond,
  crop: Crop,
  adjust: Palette,
  position: Move,
}
const ordering = [
  { id: 'forward', label: 'Bring forward', icon: ArrowUp },
  { id: 'front', label: 'Bring to front', icon: ArrowUpToLine },
  { id: 'backward', label: 'Send backward', icon: ArrowDown },
  { id: 'back', label: 'Send to back', icon: ArrowDownToLine },
] as const
const alignment = [
  { id: 'center-x', label: 'Center horizontally', icon: AlignCenter },
  { id: 'center-y', label: 'Center vertically', icon: AlignCenterVertical },
] as const

export function CanvasActionMenu({ anchor, selection, canPaste, action, overlap, close, openTool }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const [section, expand] = useState<'order' | 'align'>()

  useEffect(() => {
    const menu = panel.current
    const first = menu?.querySelector<HTMLButtonElement>('button:not([disabled], .canvas-menu-close)')
    ;(first ?? menu?.querySelector<HTMLButtonElement>('.canvas-menu-close'))?.focus({ preventScroll: true })
  }, [])

  function run(command: CanvasAction) {
    action(command)
    close()
  }

  return (
    <div
      ref={panel}
      role="group"
      aria-label="Layer actions"
      className="canvas-menu"
      style={{
        left: anchor.x === undefined ? 'auto' : 'clamp(12px,' + anchor.x + 'px,100vw - 270px)',
        top:
          anchor.y === undefined
            ? '112px'
            : 'clamp(68px,' + anchor.y + 'px,100dvh - min(490px,100dvh - 68px))',
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          close(true)
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          const buttons = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
          ]
          const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
          buttons[next]?.focus()
          event.preventDefault()
          event.stopPropagation()
        }
      }}
    >
      <div className="canvas-menu-heading">
        <strong title={selection?.name}>{selection?.name ?? 'Canvas'}</strong>
        <button
          type="button"
          className="canvas-menu-close"
          aria-label="Close layer actions"
          onClick={() => close(true)}
        >
          <X />
        </button>
      </div>
      {overlap && (
        <button
          type="button"
          onClick={() => {
            close()
            overlap()
          }}
        >
          <Layers /> Pick overlapping layer
        </button>
      )}
      {selection && (
        <button type="button" onClick={() => run('copy')}>
          <Copy /> Copy
        </button>
      )}
      <button type="button" disabled={!canPaste} onClick={() => run('paste')}>
        <ClipboardPaste /> Paste
      </button>
      {selection && (
        <>
          <button type="button" disabled={selection.locked} onClick={() => run('duplicate')}>
            <Files /> Duplicate
          </button>
          <button type="button" disabled={selection.locked} onClick={() => run('delete')}>
            <Trash2 /> Delete
          </button>
          <button type="button" onClick={() => run(selection.locked ? 'unlock' : 'lock')}>
            {selection.locked ? <LockOpen /> : <Lock />} {selection.locked ? 'Unlock' : 'Lock'}
          </button>
          {openTool && (
            <div className="canvas-edit-tools">
              {(
                [
                  ['all', 'Edit'],
                  ...(selection.kind === 'text' ? [['text', 'Text']] : []),
                  ...(selection.kind === 'shape' ? [['shape', 'Shape']] : []),
                  ...(['image', 'video'].includes(selection.kind ?? '')
                    ? [
                        ['crop', 'Crop'],
                        ['adjust', 'Adjust'],
                      ]
                    : []),
                  ...(selection.kind !== 'audio' ? [['position', 'Position']] : []),
                  ...(['audio', 'video'].includes(selection.kind ?? '')
                    ? [
                        ['audio', 'Source audio'],
                        ['timing', 'Speed & curves'],
                      ]
                    : []),
                  ...(selection.kind !== 'audio'
                    ? [
                        ['appearance', 'Mask & blend'],
                        ['tracking', 'Object tracking'],
                      ]
                    : []),
                  ['keyframes', 'Keyframes'],
                ] as [keyof typeof editIcons, string][]
              ).map(([tool, label]) => {
                const Icon = editIcons[tool]
                return (
                  <button
                    type="button"
                    key={tool}
                    onClick={() => {
                      close()
                      openTool(tool)
                    }}
                  >
                    <Icon /> {label}
                  </button>
                )
              })}
            </div>
          )}
          <div className="canvas-menu-section">
            <button
              type="button"
              disabled={selection.locked}
              aria-expanded={section === 'order'}
              onClick={() => expand(section === 'order' ? undefined : 'order')}
            >
              <Layers /> Layer order <ChevronDown className="canvas-menu-chevron" />
            </button>
            {section === 'order' &&
              ordering.map(({ id, label, icon: Icon }) => (
                <button type="button" className="canvas-menu-nested" key={id} onClick={() => run(id)}>
                  <Icon /> {label}
                </button>
              ))}
            <button
              type="button"
              disabled={selection.locked}
              aria-expanded={section === 'align'}
              onClick={() => expand(section === 'align' ? undefined : 'align')}
            >
              <AlignCenter /> Align to page <ChevronDown className="canvas-menu-chevron" />
            </button>
            {section === 'align' &&
              alignment.map(({ id, label, icon: Icon }) => (
                <button type="button" className="canvas-menu-nested" key={id} onClick={() => run(id)}>
                  <Icon /> {label}
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  )
}
