import { useLayoutEffect, useMemo } from 'react'

// Keep just the latest pointer preview for each refresh. Callers compute the
// committed value directly from pointerup, even if the last preview was skipped.
export function useFramePreview() {
  const preview = useMemo(() => {
    let id: number | undefined
    let next: (() => void) | undefined
    function cancel() {
      if (id !== undefined) cancelAnimationFrame(id)
      id = undefined
      next = undefined
    }
    function schedule(paint: () => void) {
      next = paint
      if (id !== undefined) return
      id = requestAnimationFrame(() => {
        id = undefined
        const draw = next
        next = undefined
        draw?.()
      })
    }
    return { schedule, cancel }
  }, [])
  useLayoutEffect(() => preview.cancel, [preview])
  return preview
}
