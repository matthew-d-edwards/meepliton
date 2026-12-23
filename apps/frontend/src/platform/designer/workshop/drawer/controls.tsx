// The few control kinds the drawer is made of: a heading, a switch, a stepper, a segmented choice, a select, a tile. One or two words each.
import { ReactNode, useId } from 'react'
import { useHelp } from '../../helpText'
import { radioArrows, useRadioStops } from '../radioGroup'
import './drawer.css'

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="dz-dr-group" aria-labelledby={title ? id : undefined}>
      {title && <h4 className="dz-dr-head" id={id}>{title}</h4>}
      {children}
    </section>
  )
}

export function Switch({ label, on, onChange, disabled, title, why }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; title?: string; /** Why it is off, in a few words. */ why?: string }) {
  const help = useHelp(disabled && why ? why : title)
  return (
    <div className="dz-dr-row">
      <span className="dz-dr-label" aria-hidden="true">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={disabled && why ? `${label} (${why})` : label} className="dz-dr-switch" disabled={disabled} title={disabled && why ? why : title} aria-describedby={help.id} onClick={() => onChange(!on)}>
        <span className="dz-dr-knob" aria-hidden="true" />
        <span className="dz-dr-state" aria-hidden="true">{on ? 'On' : 'Off'}</span>
      </button>
      {help.node}
    </div>
  )
}

export function Stepper({ label, value, min = 0, max = 999, format, onChange, disabled }: { label: string; value: number | null; min?: number; max?: number; format?: (n: number) => string; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="dz-dr-row" role="group" aria-label={label}>
      <span className="dz-dr-label" aria-hidden="true">{label}</span>
      <span className="dz-dr-step">
        <button type="button" className="dz-quiet dz-dr-stepbtn" aria-label={`Less ${label.toLowerCase()}`} title={!disabled && value !== null && value <= min ? 'At the least' : undefined} disabled={disabled || value === null || value <= min} onClick={() => onChange((value ?? 0) - 1)}>{'\u2212'}</button>
        {format && value !== null
          ? <output className="dz-dr-stepval" aria-label={`${label}: ${format(value)}`}>{format(value)}</output>
          // A number can be typed: it is taken when the box is left or Enter is pressed.
          : <input type="number" className="dz-dr-stepval dz-dr-stepin" aria-label={label} key={value ?? 'none'} defaultValue={value ?? ''} min={min} max={max} disabled={disabled}
            onBlur={e => { const n = Math.round(Number(e.currentTarget.value)); if (Number.isFinite(n) && e.currentTarget.value !== '' && n !== value) onChange(Math.max(min, Math.min(max, n))) }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />}
        <button type="button" className="dz-quiet dz-dr-stepbtn" aria-label={`More ${label.toLowerCase()}`} title={!disabled && value !== null && value >= max ? 'At the most' : undefined} disabled={disabled || value === null || value >= max} onClick={() => onChange((value ?? 0) + 1)}>+</button>
      </span>
    </div>
  )
}

export interface Opt<T extends string> { value: T; label: string; disabled?: boolean; title?: string }

export function Seg<T extends string>({ label, name, value, options, onChange, disabled }: { label: string; /** What it is about, said to a screen reader after the label when the same label repeats. */ name?: string; value: T; options: Opt<T>[]; onChange: (v: T) => void; disabled?: boolean }) {
  const ref = useRadioStops<HTMLSpanElement>()
  return (
    <div className="dz-dr-row dz-dr-rowstack" role="radiogroup" aria-label={name ? `${label}, ${name}` : label}>
      <span className="dz-dr-label" aria-hidden="true">{label}</span>
      <span className="dz-dr-seg" ref={ref} onKeyDown={radioArrows}>
        {options.map(o => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="dz-dr-segbtn" disabled={disabled || o.disabled} title={o.title}
            onClick={() => { if (value !== o.value) onChange(o.value) }}>{o.label}</button>
        ))}
      </span>
    </div>
  )
}

export function Pick({ label, value, options, onChange, disabled, id, why }: { label: string; value: string; options: Opt<string>[]; onChange: (v: string) => void; disabled?: boolean; id?: string; /** Why it is off, in a few words. */ why?: string }) {
  const auto = useId()
  const sid = id ?? auto
  return (
    <div className="dz-dr-row">
      <label className="dz-dr-label" htmlFor={sid}>{label}</label>
      <select id={sid} className="dz-dr-select" value={value} disabled={disabled} title={disabled ? why : undefined} onChange={e => onChange(e.target.value)}>
        {options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </div>
  )
}

export function Text({ label, value, onChange, disabled, placeholder, id }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; id?: string }) {
  const auto = useId()
  const tid = id ?? auto
  return (
    <div className="dz-dr-row">
      <label className="dz-dr-label" htmlFor={tid}>{label}</label>
      <input id={tid} className="dz-dr-input" type="text" value={value} disabled={disabled} placeholder={placeholder} autoComplete="off" onChange={e => onChange(e.target.value)} />
    </div>
  )
}

export function Tiles({ label, children }: { label: string; children: ReactNode }) {
  return <div className="dz-dr-tiles" role="group" aria-label={label}>{children}</div>
}

export function Tile({ label, title, onClick, disabled, icon }: { label: string; title?: string; onClick: () => void; disabled?: boolean; icon?: string }) {
  const help = useHelp(title)
  return (
    <>
      <button type="button" className="dz-bk-tile dz-dr-tile" title={title} disabled={disabled} aria-describedby={help.id} onClick={onClick}>
        {icon && <span aria-hidden="true" className="dz-bk-icon">{icon}</span>}{label}
      </button>
      {help.node}
    </>
  )
}
