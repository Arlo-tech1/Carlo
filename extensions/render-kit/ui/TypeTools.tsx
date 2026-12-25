import { useState, useRef } from 'react'
import { download, Select } from './Controls.tsx'
import { browserBuild, storeFont } from './browserStorage.ts'
import type { Clip } from '../src/plan.ts'
import { z } from 'zod'
import { animations } from '../src/plan.ts'
const presetSchema = z.object({
  name: z.string().max(80).optional(),
  animation: z.enum(animations),
  tracking: z.number().min(-50).max(200),
  size: z.number().min(1).max(2000),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  intro: z.int().nonnegative(),
})
const librarySchema = z.array(presetSchema).max(12)
type Preset = z.infer<typeof presetSchema>
const key = 'arlo-motion-v1'
export const typefaces = ['Inter', 'serif', 'monospace', 'system-ui', 'Georgia', 'Arial']
function readPresets() {
  try {
    return librarySchema.parse(JSON.parse(localStorage.getItem(key) || '[]'))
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
  const [name, setName] = useState('')
  const presetFile = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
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
            choices={c.fontFile ? [...typefaces, c.font!] : typefaces}
            names={c.fontFile ? [...typefaces, c.fontLabel || 'Custom'] : typefaces}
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
        <input
          aria-label="Motion preset name"
          placeholder="Preset name"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="ar-row">
          <button
            disabled={!list.length}
            onClick={() => download(JSON.stringify(list), 'Carlo-motion-presets.json')}
          >
            Export presets
          </button>
          <button onClick={() => presetFile.current?.click()}>Import presets</button>
          <input
            hidden
            ref={presetFile}
            aria-label="Motion preset file"
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                if (file.size > 65536) throw Error()
                const imported = librarySchema.parse(JSON.parse(await file.text()))
                const merged = [
                  ...new Map([...list, ...imported].map((v) => [JSON.stringify(v), v])).values(),
                ]
                if (merged.length > 12)
                  return error('Keep up to 12 presets. Export or remove some before importing.')
                write(merged)
              } catch {
                error('Choose a valid Carlo motion preset library.')
              }
            }}
          />
        </div>
        <button
          onClick={() => {
            const { animation, tracking, size, color, intro } = c
            if (list.length >= 12) return error('Remove a preset to make room for another.')
            write([{ name: name.trim() || undefined, animation, tracking, size, color, intro }, ...list])
            setName('')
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
              {v.name || v.animation} · {v.size}px · {v.intro}f
            </button>
            <button onClick={() => write(list.toSpliced(i, 1))}>Remove</button>
          </div>
        ))}
      </details>
    </>
  )
}
