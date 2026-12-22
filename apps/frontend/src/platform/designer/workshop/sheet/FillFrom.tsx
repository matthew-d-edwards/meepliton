// "Fill from [rank ▾]  A [1 or 11]  J [10] …  [Fill]": a number column worked out from another column. Numbers stay themselves; each word
// (A, J, Q, K) is given its number, typed by the designer: one number or several ("1 or 11"). A blank one is asked for, never guessed.
import { useId, useRef, useState } from 'react'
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
  const worth = (w: string): number | number[] | null => parseWorth(typed[w] ?? '')
  const blank = words.filter(w => worth(w.word) === null)
  const [asked, setAsked] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const fill = (): void => {
    if (blank.length > 0) { setAsked(true); box.current?.querySelector<HTMLInputElement>(`input[data-word="${CSS.escape(blank[0].word)}"]`)?.focus(); return }
    onFill(fillFrom(model, col, from, Object.fromEntries(words.map(w => [w.word, worth(w.word) as number | number[]]))), `${col} filled from ${from}`)
  }
  return (
    <div ref={box} className="dz-total-offer dz-fill-from" role="group" aria-label={`Fill ${col}`}>
      <label htmlFor={id}>Fill <b>{col}</b> from</label>
      <select id={id} value={from} onChange={e => { setTyped({}); setAsked(false); setFrom(e.target.value) }}>
        {others.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      {words.map(w => (
        <label key={w.word} className="dz-fill-word">{w.word} <abbr title="Required" aria-hidden="true">*</abbr>
          <input type="text" inputMode="numeric" data-word={w.word} required aria-required="true" aria-invalid={asked && worth(w.word) === null} aria-label={`${w.word} is worth`} aria-describedby={`${id}-hint`}
            value={typed[w.word] ?? ''} onChange={e => setTyped({ ...typed, [w.word]: e.target.value })} />
        </label>
      ))}
      <button type="button" className="btn btn-secondary btn-sm dz-tap" onClick={fill}>Fill</button>
      {words.length > 0 && <span id={`${id}-hint`} className="dz-ps-none">Two numbers = whichever fits, e.g. 1 or 11</span>}
    </div>
  )
}
