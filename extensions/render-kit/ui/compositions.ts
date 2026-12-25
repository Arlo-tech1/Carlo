import { parsePlan } from '../src/plan.ts'
import type { Clip, Plan } from '../src/plan.ts'
import { uniqueLayerName } from './cut.ts'

export function makeComposition(p: Plan, selected: Clip[]) {
  if (
    selected.length < 2 ||
    selected.some((c) => c.scene || c.sceneParent || c.locked || c.id === 'Blank canvas')
  )
    throw Error('Select at least two unlocked layers from the main timeline.')
  const scene = crypto.randomUUID()
  const id = uniqueLayerName(new Set(p.clips.map((clip) => clip.id)), 'Composition')
  const start = Math.min(...selected.map((c) => c.start))
  const end = Math.max(...selected.map((c) => c.start + c.frames))
  const slot = Math.max(...selected.map((c) => p.clips.indexOf(c)))
  const clips: unknown[] = p.clips.map((c) =>
    selected.includes(c) ? { ...c, sceneParent: scene, group: undefined } : c,
  )
  clips.splice(slot + 1, 0, {
    id,
    scene,
    kind: 'shape',
    shape: 'rectangle',
    w: p.width,
    h: p.height,
    start,
    frames: end - start,
  })
  return { id, clips: parsePlan({ ...p, clips }).clips }
}

export function copyComposition(p: Plan, parent: Clip) {
  const names = new Set(p.clips.map((clip) => clip.id))
  const id = uniqueLayerName(names, parent.id.slice(0, 155) + ' copy')
  names.add(id)
  const scene = crypto.randomUUID()
  const offset = parent.frames
  const copies = p.clips
    .filter((c) => c.sceneParent === parent.scene)
    .map((c) => {
      const id = uniqueLayerName(names, c.id)
      names.add(id)
      return { ...c, id, sceneParent: scene, start: c.start + offset, group: undefined }
    })
  const clips = [...p.clips, ...copies, { ...parent, id, scene, start: parent.start + offset }]
  return { id, clips: parsePlan({ ...p, clips }).clips }
}

// A composition's left trim changes its visible window. Moving it shifts its members.
export function updateCompositions(p: Plan, clips: Clip[], editing?: string) {
  const old = new Map(p.clips.flatMap((c) => (c.scene ? [[c.scene, c] as const] : [])))
  const scenes = new Map(clips.flatMap((c) => (c.scene ? [[c.scene, c] as const] : [])))
  if (!old.size && !scenes.size) return clips
  const existing = new Set(p.clips.map((c) => c.id))
  return clips.flatMap((clip) => {
    if (!clip.sceneParent) {
      if (editing && scenes.has(editing) && !clip.scene && !existing.has(clip.id) && !clip.locked)
        return [{ ...clip, sceneParent: editing }]
      return [clip]
    }
    const before = old.get(clip.sceneParent)
    const after = scenes.get(clip.sceneParent)
    if (before && !after) return []
    if (!before || !after) return [clip]
    const offset = after.start - after.head - before.start + before.head
    const start = clip.start + offset
    if (start < 0)
      throw Error('Trim the earlier layers inside this composition before moving it past frame zero.')
    return offset ? [{ ...clip, start }] : [clip]
  })
}

export function compositionEditorPlan(plan: Plan, id: string): Plan {
  const clips = plan.clips.flatMap((clip) => {
    if (clip.scene === id)
      return [
        {
          ...clip,
          x: 0.5,
          y: 0.5,
          opacity: 1,
          scale: 1,
          rotation: 0,
          hidden: false,
          mute: false,
          keys: [],
        },
      ]
    return clip.sceneParent === id ? [clip] : []
  })
  return clips.length ? { ...plan, clips, captions: [] } : plan
}
