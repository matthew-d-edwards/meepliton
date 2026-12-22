// "Fill from [rank ▾]  A [1 or 11]  J [10] …  [Fill]": a number column worked out from another column. Numbers stay themselves; each word
// (A, J, Q, K) is given its number: left empty it is the biggest number the column holds, or typed as one number or several ("1 or 11").
import { useId, useState } from 'react'
import type { SheetModel } from './sheetModel'
import { fillFrom, parseWorth, wordsOf } from './sheetModel'

export function FillFrom({ model, col, onFill }: { model: SheetModel; col: string; onFill: (next: SheetModel, said: string) => void }) {
  const id = useId()
  const others = model.columns.filter(c => c !== col && model.rows.some(r => r.props?.[c] !== undefined))
  // The column that holds numbers (rank) is the likely source; else the first.
  const guess = others.find(c => model.rows.some(r => /^\d+$/.test(String(r.props?.[c] ?? '')))) ?? others[0] ?? ''
  const [from, setFrom] = useState(guess)
  const [typed, setTyped] = useState<Record<string, string>>({})
  if (others.length === 0) return null
  const words = wordsOf(model, from)
  const said = Object.fromEntries(words.map(w => [w.word, parseWorth(typed[w.word] ?? '') ?? w.start]))
  return (
    <div className="dz-total-offer dz-fill-from" role="group" aria-label={`Fill ${col}`}>
      <label htmlFor={id}>Fill <b>{col}</b> from</label>
      <select id={id} value={from} onChange={e => { setTyped({}); setFrom(e.target.value) }}>
        {others.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      {words.map((w, i) => (
        <label key={w.word} className="dz-fill-word">{w.word}
          <input type="text" inputMode="numeric" aria-label={`${w.word} is worth`} placeholder={i === 0 ? '1 or 11' : String(w.start)} value={typed[w.word] ?? ''}
            onChange={e => setTyped({ ...typed, [w.word]: e.target.value })} />
        </label>
      ))}
      <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={() => onFill(fillFrom(model, col, from, said), `${col} filled from ${from}`)}>Fill</button>
    </div>
  )
}
