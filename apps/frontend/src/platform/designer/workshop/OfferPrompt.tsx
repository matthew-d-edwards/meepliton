// The first move offered from the table ("Let players draw from Draw pile?", "Top card of A to B..."): one prompt that also asks the two
// things that always follow, whether the turn passes after the move and what ends a go that carries on. What it writes is named afterwards.
import { useState } from 'react'
import type { OfferAnswer } from './try/freeMove'

export function OfferPrompt({ ask }: { ask: { text: string; yes: (a: OfferAnswer) => void; no: () => void } }) {
  const [endsTurn, setEndsTurn] = useState(true)
  const [name, setName] = useState('')
  const [finish, setFinish] = useState('')
  return (
    <form className="try-msg try-offer" role="group" aria-label="Add this move" onSubmit={e => { e.preventDefault(); ask.yes({ endsTurn, name, finish }) }}>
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
          <label>{'\u2026'}until they press <input type="text" value={finish} placeholder="Done" onChange={e => setFinish(e.target.value)} /></label>
          <span className="try-offer-note">finished for this round</span>
        </p>
      )}
      <p><button type="submit" className="btn btn-primary btn-sm dz-tap">Yes</button>{' '}<button type="button" className="dz-quiet" onClick={ask.no}>No</button></p>
    </form>
  )
}
