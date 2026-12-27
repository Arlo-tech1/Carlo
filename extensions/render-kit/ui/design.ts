import { parsePlan } from '../src/plan.ts'
import type { Plan, Clip } from '../src/plan.ts'
export const templates = [
  {
    id: 'post',
    name: 'Editorial post',
    width: 1080,
    height: 1350,
    background: '#eeebdf',
    ink: '#1d2529',
    accent: '#ed5a35',
    title: 'NEW\nPERSPECTIVES',
    tag: 'DESIGN JOURNAL     /     01',
  },
  {
    id: 'story',
    name: 'Story poster',
    width: 1080,
    height: 1920,
    background: '#201d3b',
    ink: '#fffaf0',
    accent: '#a3df75',
    title: 'LATE\nNIGHTS',
    tag: 'LIVE SESSION    •    FRIDAY',
  },
  {
    id: 'cover',
    name: 'Video cover',
    width: 1920,
    height: 1080,
    background: '#111718',
    ink: '#faf5e3',
    accent: '#ffb943',
    title: 'BEHIND THE SCENES',
    tag: 'STUDIO DIARIES     /     VOL. 1',
  },
  {
    id: 'square',
    name: 'Quote card',
    width: 1080,
    height: 1080,
    background: '#f6d9d4',
    ink: '#2c2442',
    accent: '#9b75da',
    title: 'Make space\nfor good ideas.',
    tag: 'NOTES TO SELF',
  },
]
export function designPlan(id: string, name: string) {
  const t = templates.find((t) => t.id === id)
  if (!t) throw Error('Unknown template.')
  const { width, height, background, ink, accent } = t
  const shape = (
    id: string,
    shape: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    rotation = 0,
  ) => ({
    id,
    kind: 'shape',
    shape,
    x,
    y,
    w: Math.round(w),
    h: Math.round(h),
    color,
    rotation,
    frames: 120,
    start: 0,
  })
  const type = (id: string, text: string, y: number, size: number, tracking = 0) => ({
    id,
    kind: 'text',
    text,
    y,
    size,
    tracking,
    color: ink,
    visualEffect: 'none',
    frames: 120,
    start: 0,
  })
  const headline = name.trim() || t.title
  // Each format is a layered, editable composition.
  const layouts = {
    post: () => [
      shape('Sun', 'ellipse', 0.5, 0.3, 488, 488, accent),
      shape('Horizon', 'rectangle', 0.5, 0.36, 762, 26, ink, -16),
      shape('Moon', 'ellipse', 0.76, 0.16, 68, 68, ink),
      type('Headline', headline, 0.656, 119, -6),
      type('Journal', t.tag, 0.064, 27, 5),
      shape('Rule', 'rectangle', 0.5, 0.837, 912, 4, ink),
      type('Credit', 'YOUR NAME', 0.908, 30, 6),
    ],
    story: () => [
      shape('Spotlight', 'ellipse', 0.5, 0.29, 838, 838, accent),
      shape('Moon', 'ellipse', 0.385, 0.26, 697, 697, background),
      shape('Flare', 'star', 0.454, 0.264, 470, 470, ink, 14),
      shape('Spark', 'star', 0.82, 0.089, 130, 130, accent, -16),
      { ...type('Headline', headline, 0.664, 228, -10), lineHeight: 0.94 },
      type('Session', t.tag, 0.892, 36, 5),
      shape('Underline', 'rectangle', 0.5, 0.94, 898, 12, accent),
    ],
    cover: () => [
      shape('Stripe', 'rectangle', 0.5, 0.29, 2360, 135, accent, -14),
      shape('Stripe two', 'rectangle', 0.5, 0.1, 2280, 44, accent, -14),
      shape('Stripe three', 'rectangle', 0.5, 0.86, 2300, 65, accent, -14),
      shape('Title band', 'rectangle', 0.5, 0.51, 2080, 275, background),
      type('Headline', headline, 0.51, 153, -6),
      type('Series', t.tag, 0.699, 38, 5),
      shape('Light', 'ellipse', 0.864, 0.84, 92, 92, ink),
    ],
    square: () => [
      shape('Card', 'rectangle', 0.5, 0.5, 892, 900, '#fff5e7', -5),
      shape('Tape', 'rectangle', 0.45, 0.09, 292, 81, accent, -11),
      type('Opening quotes', '“', 0.34, 228, -4),
      { ...type('Headline', headline, 0.527, 103, -6), lineHeight: 1.02 },
      shape('Rule', 'rectangle', 0.5, 0.697, 400, 14, accent, -3),
      type('Series', t.tag, 0.792, 27, 5),
      shape('Sticker', 'star', 0.892, 0.856, 168, 168, accent, 15),
    ],
  }
  const clips = layouts[t.id as keyof typeof layouts]()
  return parsePlan({
    schema: 'arlo.render/1',
    name: name.trim() || t.name,
    width,
    height,
    background,
    rate: { num: 30, den: 1 },
    design: true,
    clips,
  })
}
export function shapeClip(p: Plan, id: string, shape: Clip['shape'], frame: number, frames: number) {
  const size = Math.max(10, Math.round(Math.min(p.width, p.height) * 0.3))
  return parsePlan({
    ...p,
    clips: [
      ...p.clips.filter((c) => c.id !== 'Blank canvas'),
      { kind: 'shape', shape, id, frames, start: frame, w: size, h: size, color: '#b4a1ff' },
    ],
  }).clips
}
