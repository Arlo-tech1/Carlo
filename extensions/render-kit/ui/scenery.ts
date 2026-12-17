// Generate this disposable example in memory. No asset fetch or local file access.
const palettes = [
  ['#220e42', '#a64560', '#ff9759', '#ffd697', '#ffeaae', '#552141', '#190f2b'],
  ['#110c38', '#452050', '#c24d5a', '#e89261', '#fa9c79', '#291e46', '#0e0d20'],
  ['#06102c', '#173362', '#295077', '#6bbfce', '#a7efff', '#0f223d', '#091024'],
]
const rand = (i: number) => Math.abs(Math.sin(i * 173.269) * 37123.137) % 1
function sound() {
  const rate = 24000,
    length = rate * 10.5
  const bytes = new ArrayBuffer(44 + length * 2),
    v = new DataView(bytes)
  function write(at: number, t: string) {
    for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i))
  }
  write(0, 'RIFF')
  v.setUint32(4, 36 + length * 2, true)
  write(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  write(36, 'data')
  v.setUint32(40, length * 2, true)
  const tones = [220, 329.63, 440, 493.88, 369.99, 329.63, 246.94, 220]
  for (let i = 0; i < length; i++) {
    const t = i / rate
    let y = 0
    for (let j = 0; j < tones.length; j++) {
      const a = t - j * 1.18
      if (a < 0) break
      const w = a * tones[j] * 2 * Math.PI
      y +=
        (Math.sin(w) + 0.22 * Math.sin(w * 2.002) + 0.38 * Math.sin(w / 2)) *
        Math.min(1, a * 18) *
        Math.exp(-1.35 * a)
    }
    v.setInt16(44 + i * 2, y * 5400 * Math.min(1, (10.5 - t) * 1.5), true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}
function picture(shot: number) {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = shot < 0 ? 480 : 1440),
    h = (canvas.height = shot < 0 ? 480 : 810)
  const ctx = canvas.getContext('2d')!
  if (shot < 0) {
    ctx.strokeStyle = '#fff4d6'
    ctx.lineWidth = 10
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.ellipse(240, 240, 222, 104, (Math.PI * i) / 3, 0, Math.PI * 2)
      ctx.stroke()
    }
  } else {
    const p = palettes[shot],
      horizon = 504,
      x = [989, 435, 939][shot],
      y = [320, 415, 200][shot],
      radius = [108, 134, 62][shot]
    const sky = ctx.createLinearGradient(0, 0, 0, horizon)
    for (let i = 0; i <= 3; i++) sky.addColorStop(i / 3, p[i])
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = shot === 2 ? '#def5ffaa' : '#fff0d968'
      ctx.fillRect(rand(i) * w, rand(i + 521) * 380, rand(i + 17) * 2 + 0.6, 1.6)
    }
    const glow = ctx.createRadialGradient(x, y, radius, x, y, 4 * radius)
    glow.addColorStop(0, p[4] + '88')
    glow.addColorStop(1, p[4] + '00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = p[4]
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
    const sea = ctx.createLinearGradient(0, horizon, 0, h)
    sea.addColorStop(0, p[2])
    sea.addColorStop(0.35, p[5])
    sea.addColorStop(1, p[6])
    ctx.fillStyle = sea
    ctx.fillRect(0, horizon, w, h - horizon)
    for (let i = 1; i < 6200; i++) {
      const d = rand(i + 72) ** 1.4,
        px = rand(i) * w
      ctx.fillStyle =
        Math.abs(px - x) < (50 + d * 170) * rand(i + 399)
          ? p[4] + 'ac'
          : i % 2
            ? '#2e104336'
            : '#f9d9c225'
      ctx.fillRect(px, horizon + d * (h - horizon), 2 + rand(i + 31) * 36, 1 + d * 3)
    }
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k === 3 ? p[6] : p[5] + ['55', '88', 'cc'][k]
      for (const edge of [-1, 1]) {
        ctx.save()
        if (edge > 0) {
          ctx.translate(w, 0)
          ctx.scale(-1, 1)
        }
        ctx.beginPath()
        ctx.moveTo(0, h)
        const reach = (edge < 0 ? 775 : 435) - 100 * k
        for (let i = 0; i <= reach; i += 10) {
          const elevation =
            (1 - i / reach) ** 1.3 * (260 - k * 38 + 35 * Math.sin(i * 0.034 + k) + rand(i + edge) * 23)
          ctx.lineTo(i, horizon + 10 * k - elevation)
        }
        ctx.lineTo(reach, horizon + 12 * k)
        ctx.lineTo(0, horizon + 18 * k)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    }
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Canvas unavailable')))),
  )
}
export async function fixture(name: string) {
  if (name === 'chimes.wav') return sound()
  return picture(['dusk.png', 'twilight.png', 'night.png'].indexOf(name))
}
