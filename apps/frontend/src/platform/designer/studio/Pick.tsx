// The one dropdown every slot uses: a native select. Its options come from `model/reach.ts`.
import { useState } from 'react'

export interface Choice { words: string; group?: string }

interface PickProps {
  label: string
  choices: Choice[]
  /** The chosen one; -1 shows `shown` (a value that is not on offer, or nothing chosen yet). */
  at?: number
  shown?: string
  onPick: (index: number) => void
}

export function Pick({ label, choices, at = -1, shown, onPick }: PickProps) {
  const groups = [...new Set(choices.map(c => c.group))]
  const option = (c: Choice) => <option key={choices.indexOf(c)} value={choices.indexOf(c)}>{c.words}</option>
  return (
    <select className={at < 0 && !shown ? 'st-slot st-slot-add' : 'st-slot'} aria-label={label} value={at < 0 ? -1 : at}
      onChange={e => { const i = Number(e.target.value); if (i >= 0) onPick(i) }}>
      {at < 0 && <option value={-1} disabled={shown === undefined}>{shown ?? label}</option>}
      {groups.map(g => {
        const mine = choices.filter(c => c.group === g).map(option)
        return g ? <optgroup key={g} label={g}>{mine}</optgroup> : mine
      })}
    </select>
  )
}

/** A typed whole number: what is being typed stays until it is a number; leaving the field shows the stored one. */
export function NumberInput({ label, value, onCommit, min }: { label: string; value: number; onCommit: (n: number) => void; min?: number }) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <input type="number" className="st-num" aria-label={label} min={min} value={typed ?? String(value)} onBlur={() => setTyped(null)}
      onChange={e => {
        setTyped(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value.trim() !== '' && Number.isFinite(n) && (min === undefined || n >= min)) onCommit(Math.trunc(n))
      }} />
  )
}
