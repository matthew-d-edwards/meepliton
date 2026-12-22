// The one or two questions that always follow making a thing, asked in the same small prompt with an answer already there.
// A deck: how many, and whether cards have a number. A hand or player area: whose, who sees it, its name.
import { useState } from 'react'
import { Dialog } from '../ui'
import { DEFAULT_DECK, DEFAULT_WORTH, ORDER_WORTH } from './makeModel'
import type { MadeAnswer } from './makeModel'
import { parseWorth } from './sheet/sheetModel'
import './makePrompt.css'

export type { MadeAnswer }

type Number3 = 'none' | 'face' | 'order' | 'own'

type Done = (a: MadeAnswer, own: boolean) => void
/** What else Yes will write, in words. */
type Will = (a: MadeAnswer) => string[]

export function MakePrompt({ itemId, label, will, onDone, onCancel }: { itemId: string; label: string; will: Will; onDone: Done; onCancel: () => void }) {
  return (
    <Dialog title={label} onClose={onCancel} initialFocusSelector="[data-initial]">
      {itemId === 'deck' ? <DeckForm will={will} onDone={onDone} /> : itemId === 'track' ? <TrackForm onDone={onDone} /> : <PlaceForm itemId={itemId} will={will} onDone={onDone} />}
    </Dialog>
  )
}

function Also({ lines }: { lines: string[] }) {
  return lines.length === 0 ? null : <ul className="dz-mp-also" aria-label="Also">{lines.map(x => <li key={x}><span aria-hidden="true">{'\u2611'} </span>{x}</li>)}</ul>
}

function Actions({ ok, onCancel }: { ok: string; onCancel?: () => void }) {
  return (
    <div className="dz-actions">
      {onCancel && <button type="button" className="btn btn-secondary dz-tap" onClick={onCancel}>Cancel</button>}
      <button type="submit" className="btn btn-primary dz-tap">{ok}</button>
    </div>
  )
}

function DeckForm({ will, onDone }: { will: Will; onDone: Done }) {
  const [decks, setDecks] = useState('1')
  const [mode, setMode] = useState<Number3>('none')
  const [faces, setFaces] = useState(DEFAULT_WORTH.J)
  const [ace, setAce] = useState(DEFAULT_WORTH.A)
  const [high, setHigh] = useState(ORDER_WORTH.A)
  const order = mode === 'order'
  const worth: Record<string, string> = order ? { ...ORDER_WORTH, A: high } : { A: ace, J: faces, Q: faces, K: faces }
  const [limit, setLimit] = useState('21')
  const bad = mode === 'face' ? parseWorth(faces) === null || parseWorth(ace) === null : order && parseWorth(high) === null
  const alt = Array.isArray(parseWorth(ace))
  const answer: MadeAnswer = { kind: 'deck', a: { ...DEFAULT_DECK, decks: Math.max(1, Math.trunc(Number(decks)) || 1), number: mode === 'face' || order, order, worth, limit: Math.trunc(Number(limit)) || 21 } }
  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (bad) return
    onDone(answer, mode === 'own')
  }
  const w = (label: string, value: string, set: (v: string) => void, of: Number3 = 'face') => (
    <label className="dz-mp-w">{label}
      <input type="text" value={value} aria-label={`${label} count as`} aria-invalid={parseWorth(value) === null || undefined}
        onFocus={e => { setMode(of); e.currentTarget.select() }} onChange={e => set(e.target.value)} />
    </label>
  )
  return (
    <form onSubmit={submit} className="dz-mp">
      <label className="dz-mp-row">
        <input data-initial type="number" min={1} max={20} value={decks} aria-label="How many decks" onChange={e => setDecks(e.target.value)} /> {Number(decks) === 1 ? 'deck' : 'decks'}
      </label>
      <fieldset className="dz-mp-set">
        <legend>Give cards a number</legend>
        <label><input type="radio" name="mp-num" checked={mode === 'none'} onChange={() => setMode('none')} /> None</label>
        <label><input type="radio" name="mp-num" checked={mode === 'face'} onChange={() => setMode('face')} /> Number cards count their number</label>
        {mode === 'face' && (
          <div className="dz-mp-ws">
            {w('J Q K =', faces, setFaces)}{w('A =', ace, setAce)}
            {alt && <label className="dz-mp-w">Best total not over<input type="number" min={2} max={999} value={limit} onChange={e => setLimit(e.target.value)} /></label>}
          </div>
        )}
        <label><input type="radio" name="mp-num" checked={order} onChange={() => setMode('order')} /> High card: 2 low {'\u2026'} Ace high</label>
        {order && <div className="dz-mp-ws">{w('A =', high, setHigh, 'order')}</div>}
        <label><input type="radio" name="mp-num" checked={mode === 'own'} onChange={() => setMode('own')} /> My own{'\u2026'}</label>
      </fieldset>
      <Also lines={will(answer)} />
      <Actions ok="Add" />
    </form>
  )
}

function PlaceForm({ itemId, will, onDone }: { itemId: string; will: Will; onDone: Done }) {
  const [whose, setWhose] = useState<'player' | 'shared'>('player')
  const [seen, setSeen] = useState<'public' | 'owner' | 'hidden'>(itemId === 'hand' ? 'owner' : 'public')
  const [label, setLabel] = useState('')
  const pick = (w: 'player' | 'shared'): void => { setWhose(w); setSeen(w === 'player' && itemId === 'hand' ? 'owner' : 'public') }
  const answer: MadeAnswer = { kind: 'place', a: { whose, seen, label } }
  return (
    <form onSubmit={e => { e.preventDefault(); onDone(answer, false) }} className="dz-mp">
      <div role="radiogroup" aria-label="Whose" className="dz-mp-seg">
        <span>Whose</span>
        <button type="button" role="radio" aria-checked={whose === 'player'} className="dz-quiet" onClick={() => pick('player')}>Each player</button>
        <button type="button" role="radio" aria-checked={whose === 'shared'} className="dz-quiet" onClick={() => pick('shared')}>Nobody {'\u2014'} one shared spot</button>
      </div>
      <div role="radiogroup" aria-label="Seen by" className="dz-mp-seg">
        <span>Seen by</span>
        <button type="button" role="radio" aria-checked={seen === 'public'} className="dz-quiet" onClick={() => setSeen('public')}>Everyone</button>
        <button type="button" role="radio" aria-checked={seen === (whose === 'player' ? 'owner' : 'hidden')} className="dz-quiet" onClick={() => setSeen(whose === 'player' ? 'owner' : 'hidden')}>{whose === 'player' ? 'Only them' : 'No one'}</button>
      </div>
      {whose === 'shared' && (
        <label className="dz-mp-row">Name <input data-initial autoFocus type="text" value={label} placeholder="Name this spot" onChange={e => setLabel(e.target.value)} /></label>
      )}
      <Also lines={will(answer)} />
      <Actions ok="Add" />
    </form>
  )
}

/** How long a track is and how it is drawn: asked once, here (the board's Paint tab changes it later). */
function TrackForm({ onDone }: { onDone: Done }) {
  const [count, setCount] = useState('20')
  const [shape, setShape] = useState<'line' | 'rows' | 'loop'>('line')
  const [perRow, setPerRow] = useState('10')
  const n = Math.min(400, Math.max(3, Math.trunc(Number(count)) || 20))
  const row = Math.min(n, Math.max(1, Math.trunc(Number(perRow)) || 10))
  return (
    <form onSubmit={e => { e.preventDefault(); onDone({ kind: 'track', a: { count: n, perRow: shape === 'line' ? 0 : row, loop: shape === 'loop' } }, false) }} className="dz-mp">
      <label className="dz-mp-row"><input data-initial type="number" min={3} max={400} value={count} aria-label="How many spaces" onChange={e => setCount(e.target.value)} /> spaces</label>
      <fieldset className="dz-mp-set">
        <legend>Drawn as</legend>
        <label><input type="radio" name="mp-track" checked={shape === 'line'} onChange={() => setShape('line')} /> One line</label>
        <label><input type="radio" name="mp-track" checked={shape === 'rows'} onChange={() => setShape('rows')} /> Rows of</label>
        {shape === 'rows' && <div className="dz-mp-ws"><input type="number" min={1} max={n} value={perRow} aria-label="Spaces in a row" onChange={e => setPerRow(e.target.value)} /></div>}
        <label><input type="radio" name="mp-track" checked={shape === 'loop'} onChange={() => setShape('loop')} /> A loop</label>
      </fieldset>
      <Actions ok="Add" />
    </form>
  )
}
