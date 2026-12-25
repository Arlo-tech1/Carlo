import { clamp, parsePlan } from '../src/plan.ts'
import type { Plan } from '../src/plan.ts'

// Fit the original composition inside a centered rectangle in the new canvas.
// Keep the same spacing between layers, including animated positions.
export function resizedCopy(p: Plan, width: number, height: number) {
  const factor = Math.min(width / p.width, height / p.height)
  const horizontal = (p.width * factor) / width,
    vertical = (p.height * factor) / height
  const position = (value: number, ratio: number) => 0.5 + (value - 0.5) * ratio
  const clips = p.clips.map((c) => ({
    ...c,
    x: position(c.x, horizontal),
    y: position(c.y, vertical),
    maskX: position(c.maskX, horizontal),
    maskY: position(c.maskY, vertical),
    maskWidth: clamp(c.maskWidth * horizontal, 0.01, 3),
    maskHeight: clamp(c.maskHeight * vertical, 0.01, 3),
    keys: c.keys.map((k) => ({
      ...k,
      pathOut: k.pathOut && { x: k.pathOut.x * horizontal, y: k.pathOut.y * vertical },
      pathIn: k.pathIn && { x: k.pathIn.x * horizontal, y: k.pathIn.y * vertical },
      value:
        k.property === 'x'
          ? position(k.value, horizontal)
          : k.property === 'y'
            ? position(k.value, vertical)
            : k.property === 'maskX'
              ? position(k.value, horizontal)
              : k.property === 'maskY'
                ? position(k.value, vertical)
                : k.property === 'maskWidth'
                  ? clamp(k.value * horizontal, 0.01, 3)
                  : k.property === 'maskHeight'
                    ? clamp(k.value * vertical, 0.01, 3)
                    : k.value,
    })),
    ...(c.kind === 'shape'
      ? { w: Math.max(1, Math.round(c.w! * factor)), h: Math.max(1, Math.round(c.h! * factor)) }
      : {}),
    ...(c.kind === 'text' ? { size: Math.max(1, c.size * factor), tracking: c.tracking * factor } : {}),
  }))
  return parsePlan({
    ...p,
    name: p.name.slice(0, 165) + ' (' + width + ' × ' + height + ')',
    clips,
    width,
    height,
    captionSize: p.captionSize ? Math.max(4, Math.min(600, p.captionSize * factor)) : undefined,
  })
}
