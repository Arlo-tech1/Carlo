import { useEffect, useRef, useState } from 'react'
import { LayoutTemplate, Shapes, Type, Images, Music2, X, Search, Blend, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
export const addTools = ['Media', 'Text', 'Elements', 'Templates', 'Audio', 'Transitions'] as const
export type AddTool = (typeof addTools)[number]
const icons = [Images, Type, Shapes, LayoutTemplate, Music2, Blend]
export function WorkspaceRail({
  current,
  design,
  choose,
}: {
  design: boolean
  current?: AddTool
  choose: (tool: AddTool) => void
}) {
  return (
    <nav className="workspace-rail" aria-label="Add to project">
      {addTools.map((name, i) => {
        if (design && name === 'Transitions') return null
        const Icon = icons[i]
        return (
          <button key={name} data-tool={name} aria-pressed={current === name} onClick={() => choose(name)}>
            <Icon />
            <span>{name}</span>
          </button>
        )
      })}
    </nav>
  )
}
export const taskNames = {
  all: 'Layers',
  text: 'Text',
  shape: 'Shape',
  position: 'Position',
  crop: 'Crop source',
  adjust: 'Adjust',
  timing: 'Timing & layer order',
  audio: 'Source audio',
  keyframes: 'Keyframes',
  appearance: 'Mask & blend',
  style: 'Shape & effects',
  tracking: 'Object tracking',
  beats: 'Beat markers',
  brand: 'Brand kit',
} as const
export type EditTask = keyof typeof taskNames
export type Feature = { name: string; detail: string; run: () => void }
const synonyms: Record<string, string> = {
  'Media library': 'import upload image video picture photo file',
  'Text library': 'add heading title type',
  'Elements library': 'add shape rectangle circle line sticker',
  'Audio library': 'sound music import',
  'Export settings': 'download render output save png mp4',
  'Crop source': 'trim image resize',
  'Beat markers': 'music rhythm sync',
  Background: 'color colour canvas',
}
export function FeatureSearch({ features, close }: { features: Feature[]; close: () => void }) {
  const [query, search] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    field.current?.focus()
  }, [])
  const [index, highlight] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const term = query.toLowerCase().trim()
  const words = term.split(/\s+/)
  const quick = [
    'Media library',
    'Text library',
    'Elements library',
    'Fonts · browse and import fonts',
    'Layers',
    'Keyframes',
    'Export settings',
    'Keyboard shortcuts',
  ]
  const matches = term
    ? features
        .filter((item) =>
          words.every((word) =>
            [item.name, item.detail, synonyms[item.name] ?? ''].join(' ').toLowerCase().includes(word),
          ),
        )
        .sort(
          (a, b) =>
            Number(b.name.toLowerCase().startsWith(term)) - Number(a.name.toLowerCase().startsWith(term)),
        )
    : quick.flatMap((name) => features.filter((item) => item.name === name))
  const active = matches[index] ? index : 0
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, term])
  return (
    <section
      className="workspace-search"
      aria-label="Search features"
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') close()
      }}
    >
      <div className="task-heading">
        <h2>Search features</h2>
        <button aria-label="Close search" onClick={close}>
          <X />
        </button>
      </div>
      <label className="feature-input">
        <Search />
        <input
          ref={field}
          type="search"
          aria-label="Search features"
          placeholder="Find a tool or setting"
          value={query}
          role="combobox"
          aria-expanded={!!matches.length}
          aria-controls="feature-choices"
          aria-autocomplete="list"
          aria-activedescendant={matches.length ? 'feature-' + active : undefined}
          onChange={(event) => {
            search(event.target.value)
            highlight(0)
          }}
          onKeyDown={(event) => {
            if (!matches.length) return
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              matches[active].run()
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              highlight((active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
            }
          }}
        />
      </label>
      <p className="search-count" role="status">
        {!term
          ? 'Quick access'
          : matches.length
            ? matches.length + (matches.length === 1 ? ' result' : ' results')
            : 'No matching tools. Try “text”, “upload” or “export”.'}
      </p>
      <div
        className="feature-results"
        role="listbox"
        id="feature-choices"
        aria-label="Matching tools"
        ref={list}
      >
        {matches.map((item, i) => (
          <button
            tabIndex={-1}
            role="option"
            key={item.name + item.detail + i}
            id={'feature-' + i}
            aria-selected={i === active}
            onClick={item.run}
          >
            <strong>{item.name}</strong>
            <small>{item.detail}</small>
            <ArrowUpRight />
          </button>
        ))}
      </div>
    </section>
  )
}
export function TaskHeading({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children?: ReactNode
}) {
  return (
    <div className="task-heading">
      <h2>{title}</h2>
      {children}
      <button aria-label={'Close ' + title} onClick={close}>
        <X />
      </button>
    </div>
  )
}
