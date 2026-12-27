export const guideOptions = [
  'Center cross',
  'Rule of thirds',
  'Fine grid',
  'Action safe',
  'Title safe',
  'Vertical social',
  'Square crop',
  'Portrait 4:5',
  'Widescreen 16:9',
  'Diagonals',
]
export function margin(items: string[], name: string) {
  const percent = Number(items.find((v) => v.startsWith(name + '='))?.split('=')[1])
  return percent >= 1 && percent <= 40 ? percent : name === 'Action safe' ? 5 : 10
}
export function Guides({ items, width, height }: { items: string[]; width: number; height: number }) {
  if (!items.length || items.includes('Hide guides')) return null
  const active = (item: string) => items.includes(item)
  const inset = (name: string) => {
    const pct = margin(items, name)
    return (
      active(name) && (
        <rect x={pct + '%'} y={pct + '%'} width={100 - 2 * pct + '%'} height={100 - 2 * pct + '%'} />
      )
    )
  }
  const grid = (n: number) =>
    Array.from({ length: n - 1 }, (_, i) => {
      const pos = ((i + 1) * 100) / n + '%'
      return (
        <g key={i}>
          <line x1={pos} y1="0" x2={pos} y2="100%" />
          <line x1="0" y1={pos} x2="100%" y2={pos} />
        </g>
      )
    })
  const crop = (ratio: number) => {
    const w = 100 * Math.min(1, (ratio * height) / width),
      h = 100 * Math.min(1, width / (height * ratio))
    return <rect x={(100 - w) / 2 + '%'} y={(100 - h) / 2 + '%'} width={w + '%'} height={h + '%'} />
  }
  return (
    <svg
      className="preview-guides"
      aria-hidden="true"
      preserveAspectRatio="none"
      fill="none"
      stroke={active('Dark lines') ? '#202124' : '#fdfdff'}
      strokeWidth={1}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 2,
        opacity: 0.84,
        filter: 'drop-shadow(0 0 1px #1118)',
      }}
    >
      {active('Center cross') && grid(2)}
      {active('Rule of thirds') && grid(3)}
      {active('Fine grid') && <g opacity=".6">{grid(10)}</g>}
      {active('Diagonals') && (
        <>
          <line x1="0" y1="0" x2="100%" y2="100%" />
          <line x1="100%" y1="0" x2="0" y2="100%" />
        </>
      )}
      <g strokeDasharray="5 4">
        {inset('Action safe')}
        {inset('Title safe')}
        {active('Vertical social') && <rect x="6%" y="12%" width="78%" height="66%" stroke="#fbba44" />}
      </g>
      {active('Square crop') && crop(1)}
      {active('Portrait 4:5') && crop(4 / 5)}
      {active('Widescreen 16:9') && crop(16 / 9)}
    </svg>
  )
}
