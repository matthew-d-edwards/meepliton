// "Fill from [rank ▾]": a number column worked out from another column. Numbers stay themselves; each word (A, J, Q, K) is given its number.
import { useId, useState } from 'react'
import type { SheetModel } from './sheetModel'
import { fillFrom, parseWorth, wordsOf, worthText } from './sheetModel'

export function FillFrom({ model, col, onFill }: { model: SheetModel; col: string; onFill: (next: SheetModel, said: string) => void }) {
  const id = useId()
  const [from, setFrom] = useState('')
  const [said, setSaid] = useState<Record<string, number | number[]>>({})
  const [typed, setTyped] = useState<Record<string, string>>({})
  const others = model.columns.filter(c => c !== col && model.rows.some(r => r.props?.[c] !== undefined))
  if (others.length === 0) return null
  const run = (src: string, map: Record<string, number | number[]>): void => { setFrom(src); setSaid(map); if (src) onFill(fillFrom(model, col, src, map), `${col} filled from ${src}`) }
  const words = from ? wordsOf(model, from) : []
  return (
    <div className="dz-total-offer dz-fill-from" role="group" aria-label={`Fill ${col}`}>
      <label htmlFor={id}>Fill <b>{col}</b> from</label>
      <select id={id} value={from} onChange={e => { setTyped({}); run(e.target.value, Object.fromEntries(wordsOf(model, e.target.value).map(w => [w.word, w.start]))) }}>
        <option value="">Choose...</option>
        {others.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      {words.map(w => (
        <label key={w.word} className="dz-fill-word">{w.word} =
          <input type="text" inputMode="numeric" aria-label={`${w.word} is worth`} value={typed[w.word] ?? worthText(said[w.word] ?? w.start)}
            onChange={e => { const t = e.target.value; setTyped({ ...typed, [w.word]: t }); const n = parseWorth(t); if (n !== null) run(from, { ...said, [w.word]: n }) }} />
        </label>
      ))}
    </div>
  )
}
