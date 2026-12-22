// The one question about a move, from every door: Try it, a thing's "Players can…", "Add a move", a to-do and a move's own panel. It asks what
// always follows a move (whether the turn passes, what ends a go that carries on, who sees a new hand) and lists, before Yes, all it will write.
import { ReactNode, useEffect, useState } from 'react'
import { Dialog } from '../ui'
import { useWorkshop } from './ctx'
import { OFFER_OPEN, type Offer } from './offerOpen'
import { Questions } from './blocks/BlockCard'
import { trackControls, trackDefaults } from './blocks/mech/trackMove'
import type { Settings } from './blocks/types'
import { DEFAULT_ANSWER, defaultPlay, type OfferAnswer, type PlayAnswer, makeOffered, matchColumns, offerInfo, offerText, offered, pieceWord, trackOffer } from './try/freeMove'
import './offer.css'

export interface Ask { offer: Offer; text?: string; yes: (o: Offer, a: OfferAnswer) => void; no?: () => void }

export function OfferPrompt({ offer, text, yes, no }: Ask) {
  const { def, readOnly } = useWorkshop()
  const [from, setFrom] = useState(offer.from)
  const [to, setTo] = useState(offer.to ?? '')
  const o: Offer = offer.pick ? { ...offer, from, to: to || undefined } : offer
  const [endsTurn, setEndsTurn] = useState(!offer.moveId)
  const [name, setName] = useState('')
  const [finish, setFinish] = useState('')
  const [seen, setSeen] = useState<OfferAnswer['seen']>(DEFAULT_ANSWER.seen)
  const info = offerInfo(def, o)
  const total = info.total
  const [over, setOver] = useState(true)
  const [typed, setTyped] = useState<string | null>(null)
  const limit = typed ?? String(total?.limit ?? '')
  const n = Math.trunc(Number(limit))
  // A piece along a track asks the Move block's own questions; a card played from a hand asks where to and which cards.
  const along = offer.moveId ? null : trackOffer(def, o)
  const [track, setTrack] = useState<Settings>(() => (along ? trackDefaults(def, along.piece, along.board) : {}))
  const playing = !offer.moveId && !along && def.zones.some(z => z.id === o.from && z.scope === 'player')
  const cols = matchColumns(def)
  const [play, setPlay] = useState<PlayAnswer>(() => defaultPlay(def, o))
  const [suit, setSuit] = useState(cols[0] ?? '')
  const which = play.match.length === 0 ? 'any' : play.ifCan ? 'follow' : 'last'
  const whichSet = (w: string, col = suit): void => setPlay(p => ({ ...p, ...(w === 'follow' ? { match: [col], at: 'first' as const, ifCan: true } : w === 'last' ? { match: cols.slice(0, 2), at: 'last' as const, ifCan: false } : { match: [], at: 'last' as const, ifCan: false }) }))
  const a: OfferAnswer = { endsTurn, name, finish, seen, limit: total && over && Number.isFinite(n) && limit !== '' ? n : null, ...(playing ? { play } : {}), ...(along ? { track } : {}) }
  const spot = play.onto ? def.zones.find(z => z.id === play.onto)?.label || play.onto : play.spot.trim() || 'Trick'
  const will = offered(o, a)(def)
  const also = 'error' in will ? [] : will.also
  const label = (id: string): string => def.zones.find(z => z.id === id)?.label || id
  const hands = def.zones.filter(z => z.scope === 'player')
  return (
    <form className="try-msg try-offer" role="group" aria-label="Add this move" onSubmit={e => { e.preventDefault(); yes(o, a) }}>
      {!offer.moveId && <p>{text ?? offerText(def, o)}</p>}
      {playing && (
        <p className="try-offer-row">
          <label>to <select value={play.onto} aria-label="Play to" onChange={e => setPlay(p => ({ ...p, onto: e.target.value }))}>
            <option value="">A new shared spot</option>
            {def.zones.filter(z => z.scope === 'shared' && z.id !== 'table').map(z => <option key={z.id} value={z.id}>{label(z.id)}</option>)}
          </select></label>
          {!play.onto && <label>called <input type="text" value={play.spot} aria-label="Name of the new spot" onChange={e => setPlay(p => ({ ...p, spot: e.target.value }))} /></label>}
        </p>
      )}
      {along && <Questions questions={trackControls(def, track)} values={track} disabled={readOnly} onSet={(id, v) => setTrack(s => ({ ...s, [id]: v }))} />}
      {offer.pick && (
        <p className="try-offer-row">
          <label>Move a {pieceWord(def, from)} from <select value={from} onChange={e => setFrom(e.target.value)}>{def.zones.filter(z => z.scope === 'shared').map(z => <option key={z.id} value={z.id}>{label(z.id)}</option>)}</select></label>
          <label>to <select value={to} onChange={e => setTo(e.target.value)}>
            {hands.length === 0 && <option value="">their Hand</option>}
            {hands.map((z, i) => <option key={z.id} value={i === 0 ? '' : z.id}>their {label(z.id)}</option>)}
            {def.zones.filter(z => z.scope === 'shared' && z.id !== from).map(z => <option key={z.id} value={z.id}>{label(z.id)}</option>)}
          </select></label>
        </p>
      )}
      {!offer.moveId && (
        <p className="try-offer-row">
          <label>Name <input type="text" value={name} placeholder="Name" onChange={e => setName(e.target.value)} /></label>
          <span role="radiogroup" aria-label="Then their turn" className="try-offer-seg">
            <span>then their turn</span>
            <button type="button" role="radio" aria-checked={endsTurn} className="dz-quiet" onClick={() => setEndsTurn(true)}>ends</button>
            <button type="button" role="radio" aria-checked={!endsTurn} className="dz-quiet" onClick={() => setEndsTurn(false)}>goes on</button>
          </span>
        </p>
      )}
      {!endsTurn && (
        <p className="try-offer-row">
          {info.button
            ? <span>{'\u2026'}until they press {info.button}</span>
            : <label>{'\u2026'}until they press <input type="text" value={finish} placeholder={info.other ? 'no button' : 'Finish'} onChange={e => setFinish(e.target.value)} /></label>}
          {total && (
            <label className="try-offer-over">or <input type="checkbox" checked={over} onChange={e => setOver(e.target.checked)} /> their {total.label} goes over <input type="number" className="try-offer-n" value={limit} disabled={!over} aria-label={`${total.label} limit`} onChange={e => setTyped(e.target.value)} /></label>
          )}
        </p>
      )}
      {playing && cols.length > 0 && (
        <fieldset className="try-offer-which">
          <legend>Which cards may be played?</legend>
          <label><input type="radio" name="which" checked={which === 'any'} onChange={() => whichSet('any')} /> Any</label>
          <label><input type="radio" name="which" checked={which === 'follow'} onChange={() => whichSet('follow')} /> Must match the{' '}
            <select onClick={() => whichSet('follow')} value={suit} aria-label="Column to follow" onChange={e => { setSuit(e.target.value); whichSet('follow', e.target.value) }}>{cols.map(c => <option key={c} value={c}>{c}</option>)}</select>
            {' '}of the first card in {spot}, if they can</label>
          <label><input type="radio" name="which" checked={which === 'last'} onChange={() => whichSet('last')} /> Must match the {cols.slice(0, 2).join(' or ')} of the last card in {spot}</label>
        </fieldset>
      )}
      {info.hand && (
        <p className="try-offer-row">
          <span role="radiogroup" aria-label="Seen by" className="try-offer-seg">
            <span>Their hand is seen by</span>
            <button type="button" role="radio" aria-checked={seen === 'public'} className="dz-quiet" onClick={() => setSeen('public')}>everyone</button>
            <button type="button" role="radio" aria-checked={seen === 'owner'} className="dz-quiet" onClick={() => setSeen('owner')}>only them</button>
          </span>
        </p>
      )}
      {also.length > 0 && <ul className="try-offer-also" aria-label="Also">{also.map(x => <li key={x}><span aria-hidden="true">{'\u2611'} </span>{x}</li>)}</ul>}
      <p><button type="submit" className="btn btn-primary btn-sm dz-tap" disabled={readOnly || 'error' in will}>Yes</button>{no && <>{' '}<button type="button" className="dz-quiet" onClick={no}>No</button></>}</p>
    </form>
  )
}

/** Mounted once in the Workshop: the question when it is asked from anywhere but the table itself. */
export function OfferHost(): ReactNode {
  const ws = useWorkshop()
  const [offer, setOffer] = useState<Offer | null>(null)
  useEffect(() => {
    const on = (e: Event): void => setOffer((e as CustomEvent<Offer>).detail)
    window.addEventListener(OFFER_OPEN, on)
    return () => window.removeEventListener(OFFER_OPEN, on)
  }, [])
  if (!offer) return null
  const move = ws.def.actions.find(x => x.id === offer.moveId)
  const close = (): void => setOffer(null)
  return (
    <Dialog title={move ? move.label || move.id : 'Add a move'} onClose={close}>
      <OfferPrompt offer={offer} no={close} yes={(o, a) => { close(); makeOffered(ws, o, a) }} />
    </Dialog>
  )
}
