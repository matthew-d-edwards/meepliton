// The one question about a move, from every door: Try it, a thing's "Players can…", "Add a move", a to-do and a move's own panel. It asks the
// move's own questions and what always follows a move (what ends a go that carries on, who sees a new hand) and lists, before Yes, all it will write.
import { ReactNode, useState } from 'react'
import { Dialog } from '../ui'
import { Also, Choice } from './Also'
import { useWorkshop } from './ctx'
import { useAsked, type Offer } from './ask'
import { Questions } from './blocks/BlockCard'
import { moveQuestions, readMove, seedMove } from './blocks/mech/move'
import { turnOf } from './blocks/mech/effects'
import { pressQuestions, rollAsk } from './blocks/mech/press'
import { DEFAULT_ANSWER, type OfferAnswer, dieAsked, makeOffered, movedAlready, offerInfo, offerText, offered, trackOffer } from './blocks/moveAsk'
import type { Question, Settings } from './blocks/types'
import { refillFor } from './drawer/startWith'
import './makePrompt.css'
import './offer.css'

export interface Ask { offer: Offer; text?: string; yes: (o: Offer, a: OfferAnswer) => void; no?: () => void }

export function OfferPrompt(ask: Ask) {
  const { def } = useWorkshop()
  return ask.offer.button || dieAsked(def, ask.offer) ? <PressPrompt {...ask} /> : <MovePrompt {...ask} />
}

/** A button or a die roll: its name, what it does, then whose turn it is. A button on the table may instead take a move that is there. */
function PressPrompt({ offer, text, yes, no }: Ask) {
  const { def, readOnly } = useWorkshop()
  const [answers, setAnswers] = useState<Settings>({})
  const die = dieAsked(def, offer)
  const set: Settings = { ...(die ? { die: die.id } : {}), ...answers }
  const a: OfferAnswer = { ...DEFAULT_ANSWER, set: answers }
  const will = offered(offer, a)(def)
  const of = String(answers.of ?? '')
  const there: Question[] = typeof offer.button !== 'object' ? [] : [{ id: 'of', label: 'Button for', kind: 'choice', default: '', options: [{ value: '', label: 'Something new' }, { value: '$undo', label: 'Take back' }, ...def.actions.map(x => ({ value: x.id, label: x.label || x.id }))] }]
  return (
    <form className="try-msg try-offer" role="group" aria-label={die ? 'Add this roll' : 'Add this button'} onSubmit={e => { e.preventDefault(); yes(offer, a) }}
      onKeyDown={e => { if (e.key === 'Escape' && no) { e.preventDefault(); e.stopPropagation(); no() } }}>
      {die && <p>{text ?? rollAsk(die)}</p>}
      <Questions questions={[...there, ...(of ? [] : pressQuestions(def, set, 'ask'))]} values={set} disabled={readOnly} onSet={c => setAnswers(x => ({ ...x, ...c }))} />
      {'error' in will ? <p role="alert">{will.error}</p> : <Also lines={will.also} />}
      <p className="try-offer-go"><button type="submit" className="btn btn-primary btn-sm dz-tap" disabled={readOnly || 'error' in will}>{die ? 'Add this roll' : 'Add this button'}</button>{no && <>{' '}<button type="button" className="dz-quiet" onClick={no}>Not now</button></>}</p>
    </form>
  )
}

function MovePrompt({ offer, text, yes, no }: Ask) {
  const ws = useWorkshop(), { def, readOnly } = ws
  // What has been answered of the move's own settings; the rest is as a new move starts.
  const [answers, setAnswers] = useState<Settings>({})
  const [finish, setFinish] = useState('')
  const [seen, setSeen] = useState<OfferAnswer['seen']>(DEFAULT_ANSWER.seen)
  const [refill, setRefill] = useState(true)
  const [over, setOver] = useState(true)
  const [typed, setTyped] = useState<string | null>(null)
  const along = offer.moveId ? null : trackOffer(def, offer)
  const from = String(answers.from ?? offer.from)
  const set: Settings = { ...seedMove(def, along ? { to: along.board, piece: along.piece } : { from, to: String(answers.to ?? offer.to ?? '') }), ...answers }
  const info = offerInfo(def, offer, answers)
  const total = info.total
  const limit = typed ?? String(total?.limit ?? '')
  const n = Math.trunc(Number(limit))
  const turn = turnOf(answers, offer.moveId ? 'on' : 'ends')
  const a: OfferAnswer = { turn, name: String(answers.name ?? ''), finish, seen, limit: total && over && Number.isFinite(n) && limit !== '' ? n : null, refill, set: answers }
  const will = offered(offer, a)(def)
  const m = readMove(def, set)
  const there = offer.moveId ? null : movedAlready(def, offer, m.from, m.to, m.piece)
  const held = def.zones.some(z => z.id === from && z.scope === 'player')
  const top = offer.moveId || along || held ? null : refillFor(def, from)
  const label = (id: string): string => def.zones.find(z => z.id === id)?.label || id
  // A new "from" asks "to" afresh.
  const answer = (change: Settings): void => setAnswers(({ to, ...rest }) => ({ ...rest, ...('from' in change || to === undefined ? {} : { to }), ...change }))
  return (
    <form className="try-msg try-offer" role="group" aria-label="Add this move" onSubmit={e => { e.preventDefault(); if (!there) yes(offer, a) }}
      onKeyDown={e => { if (e.key === 'Escape' && no) { e.preventDefault(); e.stopPropagation(); no() } }}>
      {!offer.moveId && <p>{text ?? offerText(def, offer)}</p>}
      {!offer.moveId && <Questions questions={moveQuestions(def, set, offer.pick ? 'pick' : 'ask')} values={{ ...set, turn }} disabled={readOnly} onSet={answer} />}
      {top && <p className="try-offer-row"><label className="try-offer-over"><input type="checkbox" checked={refill} onChange={e => setRefill(e.target.checked)} /> refill {label(from)} from {label(top.pile)} after each take</label></p>}
      {turn === 'on' && (
        <p className="try-offer-row">
          {info.button
            ? <span>{'\u2026'}until they press {info.button}</span>
            : <label>{'\u2026'}until they press <input type="text" value={finish} placeholder={info.other ? 'no button' : 'Done'} onChange={e => setFinish(e.target.value)} /></label>}
          {total && (
            <span className="try-offer-over"><label className="try-offer-over">or <input type="checkbox" checked={over} onChange={e => setOver(e.target.checked)} /> their {total.label} goes over</label> <input type="number" className="try-offer-n" value={limit} disabled={!over} aria-label={`${total.label} limit`} onChange={e => setTyped(e.target.value)} /></span>
          )}
        </p>
      )}
      {info.hand && (
        <p className="try-offer-row">
          <Choice label="Seen by" said="Their hand is seen by" value={seen} options={[['public', 'everyone'], ['owner', 'only them']]} onChange={setSeen} />
        </p>
      )}
      {'error' in will ? <p role="alert">{will.error}</p> : <Also lines={will.also} />}
      <p className="try-offer-go">{there
        ? <button type="button" className="btn btn-primary btn-sm dz-tap" onClick={() => { no?.(); ws.select(there.thing); ws.goSection('rules') }}>Change {there.name}?</button>
        : <button type="submit" className="btn btn-primary btn-sm dz-tap" disabled={readOnly || 'error' in will}>Add this move</button>}{no && <>{' '}<button type="button" className="dz-quiet" onClick={no}>Not now</button></>}</p>
    </form>
  )
}

/** Mounted once in the Workshop: the question when it is asked from anywhere but the table itself. */
export function OfferHost(): ReactNode {
  const ws = useWorkshop()
  const [offer, setOffer] = useAsked('offer')
  if (!offer) return null
  const move = ws.def.actions.find(x => x.id === offer.moveId)
  const close = (): void => setOffer(null)
  return (
    <Dialog title={move ? move.label || move.id : offer.button ? 'Button' : 'Add a move'} onClose={close}>
      <OfferPrompt offer={offer} no={close} yes={(o, a) => { close(); makeOffered(ws, o, a) }} />
    </Dialog>
  )
}
