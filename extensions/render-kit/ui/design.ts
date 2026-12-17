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
    frames: 120,
    start: 0,
  })
  const scale = Math.min(width, height)
  const clips = [
    shape('Sun', 'ellipse', 0.5, 0.29, scale * 0.36, scale * 0.36, accent),
    shape(
      'Horizon',
      'rectangle',
      0.5,
      0.355,
      scale * 0.49,
      scale * 0.024,
      ink,
      t.id === 'square' ? 0 : -15,
    ),
    shape('Accent', 'ellipse', 0.692, 0.191, 55, 55, ink),
    type('Headline', name.trim() || t.title, 0.6, t.id === 'cover' ? 128 : 105),
    type('Eyebrow', t.tag, 0.09, 29, 5),
    shape('Rule', 'rectangle', 0.5, 0.805, width * 0.81, 4, ink),
    type('Credit', 'YOUR NAME', 0.875, 31, 6),
  ]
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
