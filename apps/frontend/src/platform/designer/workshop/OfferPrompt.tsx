// The first move offered from the table ("Let players draw from Draw pile?", "Top card of A to B..."): one prompt that also asks what always follows:
// whether the turn passes after the move, what ends a go that carries on (a button, or a total going over its limit), and who sees the hand it makes.
// What it writes is named afterwards.
import { useState } from 'react'
import { DEFAULT_ANSWER, type OfferAnswer, type OfferInfo } from './try/freeMove'

export function OfferPrompt({ ask }: { ask: { text: string; info: OfferInfo; yes: (a: OfferAnswer) => void; no: () => void } }) {
  const [endsTurn, setEndsTurn] = useState(true)
  const [name, setName] = useState('')
  const [finish, setFinish] = useState('')
  const [seen, setSeen] = useState<OfferAnswer['seen']>(DEFAULT_ANSWER.seen)
  const total = ask.info.total
  const [over, setOver] = useState(true)
  const [limit, setLimit] = useState(String(total?.limit ?? ''))
  const n = Math.trunc(Number(limit))
  return (
    <form className="try-msg try-offer" role="group" aria-label="Add this move" onSubmit={e => { e.preventDefault(); ask.yes({ endsTurn, name, finish, seen, limit: total && over && Number.isFinite(n) && limit !== '' ? n : null }) }}>
      <p>{ask.text}</p>
      <p className="try-offer-row">
        <label>Name <input type="text" value={name} placeholder="Name" onChange={e => setName(e.target.value)} /></label>
        <span role="radiogroup" aria-label="Then their turn" className="try-offer-seg">
          <span>then their turn</span>
          <button type="button" role="radio" aria-checked={endsTurn} className="dz-quiet" onClick={() => setEndsTurn(true)}>ends</button>
          <button type="button" role="radio" aria-checked={!endsTurn} className="dz-quiet" onClick={() => setEndsTurn(false)}>goes on</button>
        </span>
      </p>
      {!endsTurn && (
        <p className="try-offer-row">
          <label>{'\u2026'}until they press <input type="text" value={finish} placeholder="Finish" onChange={e => setFinish(e.target.value)} /></label>
          <span className="try-offer-note">finished for this round</span>
          {total && (
            <label className="try-offer-over">or <input type="checkbox" checked={over} onChange={e => setOver(e.target.checked)} /> their {total.label} goes over <input type="number" className="try-offer-n" value={limit} disabled={!over} aria-label={`${total.label} limit`} onChange={e => setLimit(e.target.value)} /></label>
          )}
        </p>
      )}
      {ask.info.hand && (
        <p className="try-offer-row">
          <span role="radiogroup" aria-label="Seen by" className="try-offer-seg">
            <span>Their hand is seen by</span>
            <button type="button" role="radio" aria-checked={seen === 'public'} className="dz-quiet" onClick={() => setSeen('public')}>everyone</button>
            <button type="button" role="radio" aria-checked={seen === 'owner'} className="dz-quiet" onClick={() => setSeen('owner')}>only them</button>
          </span>
        </p>
      )}
      <p><button type="submit" className="btn btn-primary btn-sm dz-tap">Yes</button>{' '}<button type="button" className="dz-quiet" onClick={ask.no}>No</button></p>
    </form>
  )
}
