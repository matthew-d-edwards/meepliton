// A preset's own few fields ("[1] to [10] · [2] of each"): shown in the Presets box with a button that says what it makes, and in the new deck's prompt.
import { useState } from 'react'
import { buildPreset, listValues } from './presets'
import type { PresetInput, SheetPreset } from './presets'

const NOUNS: Record<string, [string, string]> = { dice: ['die', 'dice'], tokens: ['token', 'tokens'] }
const whole = (v: string, min: number, max: number): number => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : min }

/** How many, a from-to range or a typed list, and how many of each. */
export function PresetFields({ takes, value, onChange }: { takes: SheetPreset['takes']; value: PresetInput; onChange: (v: PresetInput) => void }) {
  const num = (label: string, k: 'n' | 'from' | 'to' | 'each', unsaid: number, min: number, max: number) => (
    <input type="number" value={value[k] ?? unsaid} min={min} max={max} aria-label={label} onChange={e => onChange({ ...value, [k]: whole(e.target.value, min, max) })} />
  )
  return (
    <>
      {takes === 'count' && <label className="dz-ps-many">{num('How many', 'n', 10, 1, 50)}</label>}
      {takes === 'range' && <div className="dz-ps-many">{num('From', 'from', 1, -999, 999)}to{num('To', 'to', 10, -999, 999)}</div>}
      {takes === 'list' && <label className="dz-ps-many"><input type="text" className="dz-ps-list" value={value.list ?? ''} placeholder="a, b, c" aria-label="The list" onChange={e => onChange({ ...value, list: e.target.value })} /></label>}
      {takes !== 'count' && <label className="dz-ps-many">{num('How many of each', 'each', 1, 1, 500)}of each</label>}
    </>
  )
}

export function PresetForm({ preset, onAdd }: { preset: SheetPreset; onAdd: (input: PresetInput) => void }) {
  const [input, setInput] = useState<PresetInput>({})
  const ok = preset.takes !== 'list' || listValues(input.list ?? '').length > 0
  const made = ok ? buildPreset(preset.id, input).model : null
  const total = made ? made.rows.length * made.count : 0
  const [one, many] = NOUNS[preset.id] ?? ['card', 'cards']
  return (
    <form className="dz-ps-ask" aria-label={preset.label} onSubmit={e => { e.preventDefault(); if (ok) onAdd(input) }}>
      <strong>{preset.label}</strong>
      <PresetFields takes={preset.takes} value={input} onChange={setInput} />
      <button type="submit" className="btn btn-primary btn-sm dz-tap" disabled={!ok}>{ok ? `Make ${total} ${total === 1 ? one : many}` : 'Type a list'}</button>
    </form>
  )
}
