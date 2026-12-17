import { useState, useRef } from 'react'
import { Select } from './Controls.tsx'
import { browserBuild, storeFont } from './browserStorage.ts'
import type { Clip } from '../src/plan.ts'
import { animations } from '../src/plan.ts'
type Preset = Pick<Clip, 'animation' | 'tracking' | 'size' | 'color' | 'intro'>
const key = 'arlo-motion-v1'
function readPresets() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(stored))
      return stored
        .filter(
          (v) =>
            v &&
            animations.includes(v.animation) &&
            /^#[0-9a-f]{6}$/i.test(v.color) &&
            v.size >= 1 &&
            v.size <= 2000 &&
            v.tracking >= -50 &&
            v.tracking <= 200 &&
            Number.isInteger(v.intro) &&
            v.intro >= 0,
        )
        .slice(0, 12) as Preset[]
  } catch {
    /* New profile or unavailable storage. */
  }
  return []
}
export function TypeTools({
  c,
  update,
  error,
}: {
  c: Clip
  update: (patch: Partial<Clip>) => void
  error: (msg: string) => void
}) {
  const [list, save] = useState(readPresets)
  const picker = useRef<HTMLInputElement>(null)
  const fonts = ['Inter', 'serif', 'monospace', 'system-ui', 'Georgia', 'Arial']
  function write(next: Preset[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      save(next)
    } catch {
      error('Cannot save a preset in this browser.')
    }
  }
  return (
    <>
      {browserBuild && (
        <div className="ar-row">
          <Select
            label="Typeface"
            value={c.font ?? 'Inter'}
            choices={c.fontFile ? [...fonts, c.font!] : fonts}
            names={c.fontFile ? [...fonts, c.fontLabel || 'Custom'] : fonts}
            set={(font) => {
              if (font !== c.font) update({ font, fontFile: undefined, fontLabel: undefined })
            }}
          />
          <button onClick={() => picker.current?.click()}>Import font</button>
          <input
            hidden
            aria-label="Font file"
            type="file"
            ref={picker}
            accept=".woff,.woff2,.otf,.ttf"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const patch = await storeFont(file)
                if (picker.current) update(patch)
              } catch {
                error('Use a valid TTF, OTF, WOFF or WOFF2 file under 8 MB.')
              }
            }}
          />
        </div>
      )}
      <details className="tool-options">
        <summary>Motion presets</summary>
        <small>Save the entrance, duration, spacing, size and colour on this device.</small>
        <button
          onClick={() => {
            const { animation, tracking, size, color, intro } = c
            write([{ animation, tracking, size, color, intro }, ...list].slice(0, 12))
          }}
        >
          Save motion preset
        </button>
        {list.map((v, i) => (
          <div className="ar-row" key={i}>
            <button
              style={{ color: v.color }}
              onClick={() =>
                update({
                  animation: v.animation,
                  size: v.size,
                  color: v.color,
                  tracking: v.tracking,
                  intro: Math.min(v.intro, c.frames),
                })
              }
            >
              {v.animation} · {v.size}px · {v.intro}f
            </button>
            <button onClick={() => write(list.toSpliced(i, 1))}>Remove</button>
          </div>
        ))}
      </details>
    </>
  )
}
