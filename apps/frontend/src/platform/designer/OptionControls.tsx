import { useId } from 'react'
import type { OptionDef, OptionValue } from '../../engine/types'
import { numberInRange } from './options'
import type { OptionValues } from './options'

interface Props {
  options: OptionDef[]
  values: OptionValues
  onChange: (id: string, v: OptionValue) => void
  disabled?: boolean
}

/** One labelled control for each declared option: on/off box, choice buttons or a number box. */
export function OptionControls({ options, values, onChange, disabled }: Props) {
  const base = useId()
  return (
    <div className="dz-option-controls">
      {options.filter(o => o.id).map(o => {
        const id = `${base}-${o.id}`
        const name = o.label || o.id
        const v = values[o.id] ?? o.default
        if (o.kind === 'toggle') {
          return (
            <div key={o.id} className="dz-field">
              <label className="dz-check">
                <input type="checkbox" checked={v === true} disabled={disabled} onChange={e => onChange(o.id, e.target.checked)} />
                <span>{name}</span>
              </label>
            </div>
          )
        }
        if (o.kind === 'choice') {
          const choices = o.choices ?? []
          return (
            <fieldset key={o.id} className="dz-field dz-fieldset">
              <legend className="dz-label">{name}</legend>
              <div className="dz-seg">
                {choices.map(c => (
                  <label key={c.value} className={`dz-seg-opt${v === c.value ? ' on' : ''}`}>
                    <input type="radio" name={id} value={c.value} checked={v === c.value} disabled={disabled} onChange={() => onChange(o.id, c.value)} />
                    {c.label || c.value}
                  </label>
                ))}
              </div>
            </fieldset>
          )
        }
        return (
          <div key={o.id} className="dz-field">
            <label className="dz-label" htmlFor={id}>{name}{o.min !== undefined || o.max !== undefined ? ` (${o.min ?? ''}\u2013${o.max ?? ''})` : ''}</label>
            <input id={id} type="number" inputMode="numeric" min={o.min} max={o.max} value={typeof v === 'number' ? v : Number(v) || 0} disabled={disabled}
              onChange={e => { const n = Math.trunc(Number(e.target.value)); if (Number.isFinite(n)) onChange(o.id, n) }}
              onBlur={e => { const n = Math.trunc(Number(e.target.value)); if (Number.isFinite(n)) onChange(o.id, numberInRange(o, n)) }} />
          </div>
        )
      })}
    </div>
  )
}
