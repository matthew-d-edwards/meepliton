// The one question about a shared place that fills: asked when a card is first played into it, and from the place's "When…" list.
import { useState } from 'react'
import { Dialog } from '../ui'
import { openAfterAll } from './afterAllOpen'
import { type FillAnswer, applyFill, highNumber, suitColumns } from './blocks/mech/fill'
import { mine, shared } from './blocks/mech/kit'
import { useWorkshop } from './ctx'
import { hasEnd } from './problemWords'
import { numberProps } from './total'
import './makePrompt.css'

export function FillAsk({ place, why, onClose }: { place: string; why?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const { def } = ws
  const cols = suitColumns(def)
  const hands = mine(def)
  const others = shared(def).filter(z => z.id !== place && z.id !== 'table' && !def.components.some(c => c.zone === z.id))
  const [num, setNum] = useState(() => highNumber(def))
  const [follow, setFollow] = useState(cols.length > 0)
  const [suit, setSuit] = useState(cols[0] ?? '')
  const [gets, setGets] = useState<FillAnswer['gets']>('score')
  const [points, setPoints] = useState('1')
  const [to, setTo] = useState(others.find(z => /discard|won/i.test(z.id + (z.label ?? '')))?.id ?? '')
  const [next, setNext] = useState(true)
  const label = def.zones.find(z => z.id === place)?.label || place
  const a: FillAnswer = { place, number: num, suit: follow ? suit : '', gets, points: Math.trunc(Number(points)) || 1, to: gets === 'take' ? hands[0]?.id ?? '' : to, next }
  const will = applyFill(def, a)
  const yes = (e: React.FormEvent): void => {
    e.preventDefault()
    if ('error' in will) return
    const ok = ws.commit('When a place fills', d => { const r = applyFill(d, a); return 'error' in r ? null : r })
    onClose()
    // The next thing this game needs, asked while the designer is here.
    if (ok && !hasEnd(will.def)) openAfterAll('hands', undefined, `You said who takes the ${label}`)
  }
  return (
    <Dialog title={`${why ? `${why} \u2014 w` : 'W'}hen every player has put one card in ${label}`} onClose={onClose} initialFocusSelector="[data-initial]">
      <form className="dz-mp" onSubmit={yes}>
        <label className="dz-mp-row">The highest <select data-initial value={num} aria-label="Highest what" onChange={e => setNum(e.target.value)}>{numberProps(def).map(p => <option key={p} value={p}>{p}</option>)}</select> wins it</label>
        {cols.length > 0 && (
          <label className="dz-mp-row"><input type="checkbox" checked={follow} onChange={e => setFollow(e.target.checked)} /> of the first card’s{' '}
            <select value={suit} aria-label="Of the first card's" disabled={!follow} onChange={e => setSuit(e.target.value)}>{cols.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
        )}
        <label className="dz-mp-row">{'\u2192'} that player <select value={gets} aria-label="That player" onChange={e => setGets(e.target.value as FillAnswer['gets'])}>
          <option value="score">scores</option><option value="take">takes the cards</option>
        </select>
          {gets === 'score' && <input type="number" value={points} aria-label="Points" onChange={e => setPoints(e.target.value)} />}
        </label>
        {gets === 'score' && (
          <label className="dz-mp-row">Cards go to <select value={to} aria-label="Cards go to" onChange={e => setTo(e.target.value)}>
            <option value="">A new pile, Discard</option>
            {others.map(z => <option key={z.id} value={z.id}>{z.label || z.id}</option>)}
          </select></label>
        )}
        <label className="dz-mp-row"><input type="checkbox" checked={next} onChange={e => setNext(e.target.checked)} /> They play next</label>
        {'error' in will ? <p role="alert">{will.error}</p> : <ul className="dz-mp-also" aria-label="Also">{will.also.map(x => <li key={x}><span aria-hidden="true">{'\u2611'} </span>{x}</li>)}</ul>}
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Nothing yet</button>
          <button type="submit" className="btn btn-primary dz-tap" disabled={'error' in will}>Yes</button>
        </div>
      </form>
    </Dialog>
  )
}
