import './csp.ts'
import { createRoot } from 'react-dom/client'
import { Panel } from './Panel.tsx'
import { parsePlan } from '../src/plan.ts'
import './panel.css'
import './studio.css'
const root = createRoot(document.getElementById('root')!)
if (import.meta.env.MODE === 'web') {
  import('./StudioWeb.tsx').then(({ StudioWeb }) => root.render(<StudioWeb />))
} else {
  void import('./local-fonts.css')
  fetch('./plan')
    .then((r) => r.json())
    .then((p) => root.render(<Panel initial={parsePlan(p)} />))
    .catch((e) => root.render(<p role="alert">Failed to load render plan. {String(e)}</p>))
}
