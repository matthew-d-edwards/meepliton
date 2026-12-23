// The one question about a shared place that fills: asked when a card is first played into it, and from the place's "When…" list.
import { useState } from 'react'
import { Dialog } from '../ui'
import { Also } from './Also'
import { openAfterAll } from './ask'
import { Questions } from './blocks/BlockCard'
import { type FillAnswer, applyFill } from './blocks/compose'
import { fill, highNumber, suitColumns } from './blocks/mech/fill'
import { opts, shared } from './blocks/mech/kit'
import { useWorkshop } from './ctx'
import { hasEnd } from './problemWords'
import './makePrompt.css'

export function FillAsk({ place, why, onClose }: { place: string; why?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const others = shared(def).filter(z => z.id !== place && z.id !== 'table' && !def.components.some(c => c.zone === z.id))
  const [a, setA] = useState<FillAnswer>(() => ({ place, number: highNumber(def), suit: suitColumns(def)[0] ?? '', gets: 'score', points: 1, to: others.find(z => /discard|won/i.test(z.id + (z.label ?? '')))?.id ?? '', next: true }))
  // The block's own settings, less what the answer makes for itself (the score, and each taker's own pile).
  const questions = fill.controls(def, a).flatMap(q => (q.id === 'place' || q.id === 'value' || (q.id === 'to' && a.gets === 'take') ? []
    : q.id === 'to' && q.kind === 'choice' ? [{ ...q, options: [{ value: '', label: 'A new pile, Discard' }, ...opts(others)] }] : [q]))
  const label = def.zones.find(z => z.id === place)?.label || place
  const will = applyFill(def, a)
  const yes = (e: React.FormEvent): void => {
    e.preventDefault()
    if ('error' in will) return
    const ok = ws.commit('When a place fills', d => { const r = applyFill(d, a); return 'error' in r ? null : r })
    onClose()
    // The next thing this game needs, asked while the designer is here.
    if (ok && !hasEnd(will.def)) openAfterAll('hands', undefined, 'You said who takes the cards')
  }
  return (
    <Dialog title={`${why ? `${why} \u2014 w` : 'W'}hen every player has put one card in ${label}`} onClose={onClose} initialFocusSelector="[data-initial]">
      <form className="dz-mp" onSubmit={yes}>
        <Questions questions={questions} values={a} disabled={ws.readOnly} onSet={change => setA(x => ({ ...x, ...change }))} />
        {'error' in will ? <p role="alert">{will.error}</p> : <Also lines={will.also} />}
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Not now</button>
          <button type="submit" className="btn btn-primary dz-tap" disabled={'error' in will}>Yes</button>
        </div>
      </form>
    </Dialog>
  )
}
