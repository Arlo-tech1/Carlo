import { useState, useEffect } from 'react'
export function useOnline() {
  const [online, set] = useState(navigator.onLine)
  useEffect(() => {
    const change = () => set(navigator.onLine)
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    return () => {
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])
  return online
}
export function usePreference<T>(key: string, initial: T) {
  const name = 'carlo-ui/' + key
  const [value, set] = useState<T>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(name) ?? 'null')
      if (Array.isArray(initial) && (!Array.isArray(data) || !data.every((v) => typeof v === 'string')))
        return initial
      if (data !== null && typeof data === typeof initial && Array.isArray(data) === Array.isArray(initial))
        return data
    } catch {
      /* Preferences are optional. */
    }
    return initial
  })
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(value))
    } catch {
      /* Session only. */
    }
  }, [name, value])
  return [value, set] as const
}
export const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
export const matchesWords = (text: string, query: string) => {
  const haystack = normalize(text)
  return normalize(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}
export const formatBytes = (n: number) =>
  n >= 1024 ** 3
    ? (n / 1024 ** 3).toFixed(1) + ' GB'
    : n >= 1024 ** 2
      ? (n / 1024 ** 2).toFixed(1) + ' MB'
      : Math.ceil(n / 1024) + ' KB'
