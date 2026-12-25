import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
export function Switch({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="ar-switch">
      {label}
      <button type="button" aria-label={label} role="switch" aria-checked={on} onClick={() => set(!on)}>
        <span />
      </button>
    </label>
  )
}
export function Field({
  label,
  value,
  set,
  min = 0,
  max = 1e9,
  step = 1,
  disabled,
}: {
  label: string
  value: number
  set: (n: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  const [draft, change] = useState(String(value))
  useEffect(() => change(String(+value.toFixed(5))), [value])
  function commit() {
    const n = Number(draft)
    if (
      draft !== '' &&
      Number.isFinite(n) &&
      n >= min &&
      n <= max &&
      (step !== 1 || Number.isInteger(n))
    ) {
      if (n !== value) set(n)
    } else change(String(value))
  }
  return (
    <label className="ar-field">
      {label}
      <input
        aria-label={label}
        type="number"
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(e) => change(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Select<T extends string>({
  label,
  value,
  choices,
  names,
  set,
}: {
  label: string
  value: T
  choices: readonly T[]
  names?: string[]
  set: (s: T) => void
}) {
  return (
    <label className="ar-field">
      {label}
      <span className="ar-select">
        <select aria-label={label} value={value} onChange={(e) => set(e.target.value as T)}>
          {choices.map((v, i) => (
            <option key={v} value={v}>
              {names?.[i] ?? v[0].toUpperCase() + v.slice(1)}
            </option>
          ))}
        </select>
        <ChevronDown size={14} />
      </span>
    </label>
  )
}
export function IconButton({
  label,
  click,
  children,
  disabled,
  active,
}: {
  label: string
  click: () => void
  children: ReactNode
  disabled?: boolean
  active?: boolean
}) {
  return (
    <button
      type="button"
      className={'ar-icon' + (active ? ' ar-active' : '')}
      disabled={disabled}
      aria-pressed={active}
      onClick={click}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  )
}
export function download(data: string, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: 'text/plain;charset=utf-8' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
