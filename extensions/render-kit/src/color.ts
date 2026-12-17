import { z } from 'zod'
const adjustment = z.number().min(-100).max(100)
const curve = z.array(z.number().min(0).max(255)).length(5)
export const cube = z
  .strictObject({
    name: z.string().max(180),
    size: z.int().min(2).max(65),
    data: z.array(z.number().min(-32).max(32)).max(65 ** 3 * 3),
  })
  .refine((v) => v.data.length === 3 * v.size ** 3, 'LUT size mismatch')
export const gradeSchema = z.strictObject({
  exposure: z.number().min(-3).max(3).optional(),
  temperature: adjustment.optional(),
  tint: adjustment.optional(),
  shadows: adjustment.optional(),
  highlights: adjustment.optional(),
  hue: z.number().min(-180).max(180).optional(),
  saturation: adjustment.optional(),
  lightness: adjustment.optional(),
  master: curve.optional(),
  red: curve.optional(),
  green: curve.optional(),
  blue: curve.optional(),
  lut: cube.optional(),
  intensity: z.number().min(0).max(100).optional(),
})
export type Grade = z.infer<typeof gradeSchema>
export const looks: Record<string, Grade> = {
  Cinema: {
    temperature: 10,
    shadows: -15,
    highlights: -20,
    saturation: -12,
    blue: [9, 75, 130, 180, 234],
    red: [0, 54, 130, 202, 255],
  },
  Amber: { temperature: 40, tint: 7, shadows: 19, highlights: -12, saturation: 9 },
  'Blue hour': { temperature: -37, tint: 4, shadows: -20, highlights: 4, saturation: -19 },
  Mono: { saturation: -100, master: [6, 43, 124, 205, 249] },
  Matte: { master: [26, 75, 134, 190, 240], saturation: -20, temperature: 10 },
}
export function readCube(text: string, name: string) {
  let size = 0
  const data: number[] = []
  for (const raw of text.split(/\r?\n/)) {
    const s = raw.split('#')[0].trim()
    if (!s || s.startsWith('TITLE ')) continue
    const fields = s.split(/\s+/)
    if (fields[0] === 'LUT_3D_SIZE') {
      size = Number(fields[1])
      continue
    }
    if (fields[0] === 'DOMAIN_MIN' || fields[0] === 'DOMAIN_MAX') {
      if (fields.length !== 4 || fields.slice(1).some((v) => +v !== (fields[0] === 'DOMAIN_MIN' ? 0 : 1)))
        throw Error('Use a .cube file with a 0–1 input range.')
      continue
    }
    if (
      fields.length !== 3 ||
      data.length >= 65 ** 3 * 3 ||
      !fields.every((v) => Number.isFinite(Number(v)))
    )
      throw Error('Choose a 3D .cube LUT, up to 65 points per axis.')
    data.push(...fields.map(Number))
  }
  const parsed = cube.safeParse({ name: name.slice(0, 180), size, data })
  if (!parsed.success) throw Error('Check LUT_3D_SIZE and the number of RGB rows.')
  return parsed.data
}
const clamp = (v: number) => Math.max(0, Math.min(1, v))
function map(v: number, curve?: number[]) {
  v = clamp(v)
  if (!curve) return v
  const i = Math.min(3, Math.floor(v * 4))
  return (curve[i] + (v * 4 - i) * (curve[i + 1] - curve[i])) / 255
}
function roll(h: number, s: number, l: number, n: number) {
  const k = (n + h * 12) % 12
  return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(1, k - 3, 9 - k))
}
function lookup(d: number[], i: number, n: number, x: number, y: number, z: number) {
  const row = n * 3,
    plane = n * row
  const a = (1 - x) * d[i] + x * d[i + 3],
    b = (1 - x) * d[i + row] + x * d[i + row + 3]
  const c = (1 - x) * d[i + plane] + x * d[i + plane + 3],
    e = (1 - x) * d[i + plane + row] + x * d[i + plane + row + 3]
  return (1 - z) * (a + (b - a) * y) + z * (c + (e - c) * y)
}
function compile(g: Grade) {
  const gain = 2 ** (g.exposure ?? 0),
    warm = (g.temperature ?? 0) / 520,
    tint = (g.tint ?? 0) / 650
  const shadows = (g.shadows ?? 0) / 260,
    high = (g.highlights ?? 0) / 260
  const sat = 1 + (g.saturation ?? 0) / 100,
    hue = (g.hue ?? 0) / 360,
    light = (g.lightness ?? 0) / 200
  const n = 33,
    d: number[] = []
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let r = (i / 32) * gain,
          b = (k / 32) * gain,
          v = (j / 32) * gain
        const lum = clamp(r * 0.2126 + v * 0.7152 + b * 0.0722),
          shift = shadows * (1 - lum) ** 2 + high * lum ** 2
        r = clamp(r + shift + warm + tint)
        v = clamp(v + shift - tint)
        b = clamp(b + shift - warm + tint)
        const max = Math.max(r, b, v),
          min = Math.min(r, b, v),
          delta = max - min,
          l = (max + min) / 2
        const s = delta === 0 ? 0 : clamp((sat * delta) / (1 - Math.abs(2 * l - 1)))
        const h =
          (hue +
            2 +
            (delta === 0
              ? 0
              : max === r
                ? (v - b) / delta
                : max === v
                  ? 2 + (b - r) / delta
                  : 4 + (r - v) / delta) /
              6) %
          1
        r = map(map(roll(h, s, clamp(l + light), 0), g.master), g.red)
        v = map(map(roll(h, s, clamp(l + light), 8), g.master), g.green)
        b = map(map(roll(h, s, clamp(l + light), 4), g.master), g.blue)
        if (g.lut) {
          const m = g.lut.size,
            a = r * (m - 1),
            f = v * (m - 1),
            c = b * (m - 1)
          const u = Math.min(m - 2, Math.floor(a)),
            w = Math.min(m - 2, Math.floor(f)),
            t = Math.min(m - 2, Math.floor(c))
          for (let channel = 0; channel < 3; channel++)
            d.push(
              255 *
                clamp(lookup(g.lut.data, 3 * (u + m * w + m * m * t) + channel, m, a - u, f - w, c - t)),
            )
        } else d.push(255 * r, 255 * v, 255 * b)
      }
  return d
}
const tables = new WeakMap<Grade, number[]>()
export function applyGrade(data: Uint8ClampedArray, g: Grade) {
  let d = tables.get(g)
  if (!d) {
    d = compile(g)
    tables.set(g, d)
  }
  const amount = (g.intensity ?? 100) / 100
  for (let j = 0; j < data.length; j += 4) {
    const a = (data[j] * 32) / 255,
      b = (data[j + 1] * 32) / 255,
      c = (data[j + 2] * 32) / 255
    const x = Math.min(a | 0, 31),
      y = Math.min(b | 0, 31),
      z = Math.min(c | 0, 31),
      i = (x + 33 * y + 1089 * z) * 3
    for (let ch = 0; ch < 3; ch++)
      data[j + ch] += (lookup(d, i + ch, 33, a - x, b - y, c - z) - data[j + ch]) * amount
  }
}
