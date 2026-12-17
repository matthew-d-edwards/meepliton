import { useId, useState } from 'react'
import type { GameDefinition, OptionDef, OptionValue } from '../../engine/types'
import { OptionControls } from './OptionControls'
import { conditionalElements, countExcluded, valueLabel } from './options'
import type { OptionValues } from './options'

interface Props {
  def: GameDefinition
  options: OptionDef[]
  values: OptionValues
  onChange: (id: string, v: OptionValue) => void
  onReset: () => void
}

/** "Preview as…": pick option values and see which pieces, rules and so on are left out. */
export function PreviewBar({ def, options, values, onChange, onReset }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const declared = options.filter(o => o.id)
  if (declared.length === 0) return null
  const out = countExcluded(def, values)
  const total = conditionalElements(def).length
  const summary = declared.map(o => `${o.label || o.id}: ${valueLabel(o, values[o.id] ?? o.default)}`).join(', ')
  return (
    <section className="dz-preview-bar" aria-label="Preview as">
      <button type="button" className="btn btn-secondary dz-tap" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'} </span>Preview as{'\u2026'}
      </button>
      <p className="dz-preview-summary" role="status" aria-live="polite">
        Showing: {summary}. {total === 0 ? 'Nothing is conditional yet.' : `${out} of ${total} conditional ${total === 1 ? 'thing is' : 'things are'} left out.`}
      </p>
      {open && (
        <div id={id} className="dz-preview-panel-opts">
          <p className="dz-hint">Choose settings as a host would. Anything that your {'\u201C'}Only included when{'\u201D'} rules leave out is marked as left out. Nothing is saved.</p>
          <OptionControls options={declared} values={values} onChange={onChange} />
          <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={onReset}>Back to the defaults</button>
        </div>
      )}
    </section>
  )
}
