import type { Clip } from '../src/plan.ts'
import { shapes } from '../src/shapes.ts'
import { Field, Select, Switch } from './Controls.tsx'
export function ElementStyle({
  clip: c,
  update,
}: {
  clip: Clip
  update: (patch: Partial<Clip>) => void
}) {
  return (
    <section aria-label="Element style">
      <h3>Shape & effects</h3>
      <fieldset disabled={c.locked} style={{ border: 0, padding: 0, minWidth: 0 }}>
        <div className="ar-row">
          <Field
            label="Stretch width %"
            value={(c.stretchX ?? 1) * 100}
            min={10}
            max={400}
            set={(v) => update({ stretchX: v / 100 })}
          />
          <Field
            label="Stretch height %"
            value={(c.stretchY ?? 1) * 100}
            min={10}
            max={400}
            set={(v) => update({ stretchY: v / 100 })}
          />
        </div>
        <div className="ar-row">
          <Switch label="Flip horizontally" on={!!c.flipX} set={(flipX) => update({ flipX })} />
          <Switch label="Flip vertically" on={!!c.flipY} set={(flipY) => update({ flipY })} />
        </div>
        {c.kind === 'shape' && (
          <>
            <Select label="Shape" choices={shapes} value={c.shape!} set={(shape) => update({ shape })} />
            <Switch
              label="Frame only"
              on={!!c.outlineOnly}
              set={(outlineOnly) =>
                update({
                  outlineOnly,
                  strokeWidth: c.strokeWidth || 8,
                  strokeColor: c.strokeColor ?? c.color,
                })
              }
            />
          </>
        )}
        {['image', 'video'].includes(c.kind) && (
          <Select
            label="Photo frame"
            choices={['none', ...shapes]}
            value={c.frameShape ?? 'none'}
            set={(value) =>
              update({ frameShape: value === 'none' ? undefined : (value as Clip['frameShape']) })
            }
          />
        )}
        <Select
          label="Visual effect"
          choices={['none', 'shadow', 'glow', 'blur', 'grayscale', 'sepia']}
          value={c.visualEffect ?? 'none'}
          set={(visualEffect) => update({ visualEffect })}
        />
        {['shadow', 'glow', 'blur'].includes(c.visualEffect ?? '') && (
          <Field
            label="Effect strength"
            value={c.effectAmount ?? 12}
            min={0}
            max={80}
            set={(effectAmount) => update({ effectAmount })}
          />
        )}
        {['shadow', 'glow'].includes(c.visualEffect ?? '') && (
          <label className="ar-field">
            Effect color
            <input
              aria-label="Effect color"
              type="color"
              value={c.effectColor ?? (c.visualEffect === 'shadow' ? '#000000' : '#8b5cf6')}
              onChange={(e) => update({ effectColor: e.target.value })}
            />
          </label>
        )}
        {c.kind === 'shape' && (
          <>
            <Select
              label="Fill style"
              choices={['solid', 'gradient']}
              value={c.gradientColor ? 'gradient' : 'solid'}
              set={(v) => update({ gradientColor: v === 'gradient' ? '#fb7185' : undefined })}
            />
            {c.gradientColor && (
              <label className="ar-field">
                Second color
                <input
                  aria-label="Second color"
                  type="color"
                  value={c.gradientColor}
                  onChange={(e) => update({ gradientColor: e.target.value })}
                />
              </label>
            )}
          </>
        )}
        {(c.shape === 'rounded' || c.frameShape === 'rounded') && (
          <Field
            label="Corner rounding %"
            value={(c.cornerRadius ?? 0.18) * 100}
            min={0}
            max={50}
            set={(v) => update({ cornerRadius: v / 100 })}
          />
        )}
        {c.kind !== 'text' && (
          <>
            <Field
              label="Border width"
              value={c.strokeWidth ?? 0}
              min={0}
              max={100}
              set={(strokeWidth) => update({ strokeWidth })}
            />
            <label className="ar-field">
              Border color
              <input
                aria-label="Border color"
                type="color"
                value={c.strokeColor ?? '#8b5cf6'}
                onChange={(e) => update({ strokeColor: e.target.value })}
              />
            </label>
          </>
        )}
        <button
          onClick={() =>
            update({
              stretchX: undefined,
              stretchY: undefined,
              flipX: undefined,
              flipY: undefined,
              visualEffect: undefined,
              effectAmount: undefined,
              effectColor: undefined,
            })
          }
        >
          Reset effects and stretch
        </button>
      </fieldset>
    </section>
  )
}
