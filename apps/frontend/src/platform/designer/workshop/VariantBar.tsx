// "Look at the game as...": the option settings and add-ons the table is drawn with. It lives behind "Settings for this test" in Try it.
import { useId } from 'react'
import type { ExpansionInfo, OptionDef, OptionValue } from '../../../engine/types'
import { numberInRange } from '../options'
import type { OptionValues } from '../options'

interface Props {
  options: OptionDef[]
  values: OptionValues
  onChange: (id: string, v: OptionValue) => void
  /** Add-ons that can be switched on for a base game. Empty for an add-on being edited (it is always in). */
  expansions: ExpansionInfo[]
  ticked: string[]
  onToggleExpansion: (id: string) => void
  /** Shown when the game being edited is itself an add-on. */
  note?: string
}

/** True when there is something to show: an option, a usable add-on, or a note. */
export function hasVariants({ options, expansions, note }: Pick<Props, 'options' | 'expansions' | 'note'>): boolean {
  return options.some(o => o.id) || expansions.some(e => e.isValid) || !!note
}

export function VariantBar({ options, values, onChange, expansions, ticked, onToggleExpansion, note }: Props) {
  const base = useId()
  const opts = options.filter(o => o.id)
  const usable = expansions.filter(e => e.isValid)
  if (!hasVariants({ options, expansions, note })) return null
  return (
    <div className="dz-variantbar" role="group" aria-label="Settings for this test">
      <span className="dz-variantbar-title">Try with these settings</span>
      {opts.map(o => {
        const v = values[o.id] ?? o.default
        const name = o.label || o.id
        if (o.kind === 'toggle') {
          return (
            <button key={o.id} type="button" className={`dz-chip-toggle dz-tap${v === true ? ' dz-on' : ''}`} aria-pressed={v === true} onClick={() => onChange(o.id, v !== true)}>
              <span aria-hidden="true">{v === true ? '\u2713 ' : ''}</span>{name}: {v === true ? 'on' : 'off'}
            </button>
          )
        }
        if (o.kind === 'choice') {
          return (
            <label key={o.id} className="dz-variant-field">
              <span>{name}</span>
              <select value={String(v)} onChange={e => onChange(o.id, e.target.value)}>
                {(o.choices ?? []).map(c => <option key={c.value} value={c.value}>{c.label || c.value}</option>)}
              </select>
            </label>
          )
        }
        return (
          <label key={o.id} className="dz-variant-field">
            <span>{name}</span>
            <input id={`${base}-${o.id}`} type="number" inputMode="numeric" min={o.min} max={o.max} value={typeof v === 'number' ? v : Number(v) || 0}
              onChange={e => { const n = Math.trunc(Number(e.target.value)); if (Number.isFinite(n)) onChange(o.id, n) }}
              onBlur={e => { const n = Math.trunc(Number(e.target.value)); if (Number.isFinite(n)) onChange(o.id, numberInRange(o, n)) }} />
          </label>
        )
      })}
      {usable.map(e => {
        const on = ticked.includes(e.id)
        return (
          <button key={e.id} type="button" className={`dz-chip-toggle dz-tap${on ? ' dz-on' : ''}`} aria-pressed={on} onClick={() => onToggleExpansion(e.id)}>
            <span aria-hidden="true">{on ? '\u2713 ' : ''}</span>Add-on {e.name}: {on ? 'on' : 'off'}
          </button>
        )
      })}
      {note && <span className="dz-hint dz-variant-note">{note}</span>}
    </div>
  )
}
