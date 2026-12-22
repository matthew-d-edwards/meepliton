// A preset's own few fields, shown in the Presets box when it is chosen: "Numbers [1] to [10] · [2] of each", then one button that says what it makes.
import { useState } from 'react'
import { buildPreset, listValues } from './presets'
import type { PresetInput, SheetPreset } from './presets'

const NOUNS: Record<string, [string, string]> = { dice: ['die', 'dice'], tokens: ['token', 'tokens'] }
const whole = (v: string, min: number, max: number): number => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : min }

export function PresetForm({ preset, onAdd }: { preset: SheetPreset; onAdd: (input: PresetInput) => void }) {
  const [n, setN] = useState(10)
  const [from, setFrom] = useState(1)
  const [to, setTo] = useState(10)
  const [list, setList] = useState('')
  const [each, setEach] = useState(1)
  const ok = preset.takes !== 'list' || listValues(list).length > 0
  const input: PresetInput = { n, from, to, list, each }
  const made = ok ? buildPreset(preset.id, input).model : null
  const total = made ? made.rows.length * made.count : 0
  const [one, many] = NOUNS[preset.id] ?? ['card', 'cards']
  const num = (label: string, value: number, set: (v: number) => void, min: number, max: number) => (
    <input type="number" value={value} min={min} max={max} aria-label={label} onChange={e => set(whole(e.target.value, min, max))} />
  )
  return (
    <form className="dz-ps-ask" aria-label={preset.label} onSubmit={e => { e.preventDefault(); if (ok) onAdd(input) }}>
      <strong>{preset.label}</strong>
      {preset.takes === 'count' && <label className="dz-ps-many">{num('How many', n, setN, 1, 50)}</label>}
      {preset.takes === 'range' && <div className="dz-ps-many">{num('From', from, setFrom, -999, 999)}to{num('To', to, setTo, -999, 999)}</div>}
      {preset.takes === 'list' && <label className="dz-ps-many"><input type="text" className="dz-ps-list" value={list} placeholder="a, b, c" aria-label="The list" onChange={e => setList(e.target.value)} /></label>}
      {preset.takes !== 'count' && <label className="dz-ps-many">{num('How many of each', each, setEach, 1, 500)}of each</label>}
      <button type="submit" className="btn btn-primary btn-sm dz-tap" disabled={!ok}>{ok ? `Make ${total} ${total === 1 ? one : many}` : 'Type a list'}</button>
    </form>
  )
}
