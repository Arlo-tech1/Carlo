import { useEffect, useRef, useState } from 'react'
import { LayoutTemplate, Shapes, Type, Images, Music2, X, Search } from 'lucide-react'
import type { ReactNode } from 'react'
export const addTools = ['Templates', 'Elements', 'Text', 'Media', 'Audio'] as const
export type AddTool = (typeof addTools)[number] | 'Transitions'
const icons = [LayoutTemplate, Shapes, Type, Images, Music2]
export function WorkspaceRail({
  current,
  choose,
}: {
  current?: AddTool
  choose: (tool: AddTool) => void
}) {
  return (
    <nav className="workspace-rail" aria-label="Add to project">
      {addTools.map((name, i) => {
        const Icon = icons[i]
        return (
          <button key={name} aria-pressed={current === name} onClick={() => choose(name)}>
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
export function FeatureSearch({ features, close }: { features: Feature[]; close: () => void }) {
  const [query, search] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    field.current?.focus()
  }, [])
  const words = query.toLowerCase().trim().split(/\s+/)
  const matches = features.filter((item) =>
    words.every((word) => (item.name + ' ' + item.detail).toLowerCase().includes(word)),
  )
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
          onChange={(event) => search(event.target.value)}
        />
      </label>
      <p className="search-count" role="status">
        {matches.length} tools and settings
      </p>
      <div className="feature-results">
        {matches.map((item) => (
          <button key={item.name} onClick={item.run}>
            <strong>{item.name}</strong>
            <small>{item.detail}</small>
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
