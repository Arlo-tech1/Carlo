export const shapes = [
  'rectangle',
  'triangle',
  'ellipse',
  'rounded',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'heart',
  'arrow',
  'chevron',
  'cross',
  'arch',
] as const
export type Shape = (typeof shapes)[number]
type Path = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'bezierCurveTo' | 'closePath' | 'ellipse' | 'roundRect' | 'rect'
>
export function shapePath(ctx: Path, shape: Shape, w: number, h: number, radius = 0.18) {
  ctx.beginPath()
  if (shape === 'ellipse') {
    ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
    return
  }
  if (shape === 'rectangle') {
    ctx.rect(-w / 2, -h / 2, w, h)
    return
  }
  if (shape === 'triangle') {
    ctx.moveTo(0, -h / 2)
    ctx.lineTo(w / 2, h / 2)
    ctx.lineTo(-w / 2, h / 2)
    ctx.closePath()
    return
  }
  if (shape === 'rounded') {
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * radius)
    return
  }
  if (shape === 'heart') {
    ctx.moveTo(0, h * 0.45)
    ctx.bezierCurveTo(-w * 0.85, -h * 0.05, -w * 0.35, -h * 0.8, 0, -h * 0.25)
    ctx.bezierCurveTo(w * 0.35, -h * 0.8, w * 0.85, -h * 0.05, 0, h * 0.45)
    ctx.closePath()
    return
  }
  if (shape === 'arch') {
    ctx.moveTo(-w / 2, h / 2)
    ctx.lineTo(-w / 2, 0)
    ctx.bezierCurveTo(-w / 2, -h * 0.67, w / 2, -h * 0.67, w / 2, 0)
    ctx.lineTo(w / 2, h / 2)
    ctx.closePath()
    return
  }
  let points: number[][]
  if (['diamond', 'pentagon', 'hexagon', 'star'].includes(shape)) {
    const count = shape === 'diamond' ? 4 : shape === 'pentagon' ? 5 : shape === 'hexagon' ? 6 : 10
    points = Array.from({ length: count }, (_, i) => {
      const angle = (i * Math.PI * 2) / count - Math.PI / 2
      const r = shape === 'star' && i % 2 ? 0.44 : 1
      return [Math.cos(angle) * r, Math.sin(angle) * r]
    })
  } else if (shape === 'arrow')
    points = [
      [-1, -0.4],
      [0.2, -0.4],
      [0.2, -1],
      [1, 0],
      [0.2, 1],
      [0.2, 0.4],
      [-1, 0.4],
    ]
  else if (shape === 'chevron')
    points = [
      [-1, -1],
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 1],
      [0, 0],
    ]
  else
    points = [
      [-0.3, -1],
      [0.3, -1],
      [0.3, -0.3],
      [1, -0.3],
      [1, 0.3],
      [0.3, 0.3],
      [0.3, 1],
      [-0.3, 1],
      [-0.3, 0.3],
      [-1, 0.3],
      [-1, -0.3],
      [-0.3, -0.3],
    ]
  points.forEach(([x, y], i) =>
    i ? ctx.lineTo((x * w) / 2, (y * h) / 2) : ctx.moveTo((x * w) / 2, (y * h) / 2),
  )
  ctx.closePath()
}
