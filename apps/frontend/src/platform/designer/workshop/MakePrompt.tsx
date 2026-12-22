// The one or two questions that always follow making a thing, asked in the same small prompt with an answer already there.
// A deck: how many, and whether cards have a number. A hand or player area: whose, who sees it, its name.
import { useState } from 'react'
import { Dialog } from '../ui'
import { DEFAULT_DECK, DEFAULT_WORTH } from './makeModel'
import type { DeckAnswer, PlaceAnswer } from './makeModel'
import { parseWorth } from './sheet/sheetModel'
import './makePrompt.css'

export type MadeAnswer = { kind: 'deck'; a: DeckAnswer } | { kind: 'place'; a: PlaceAnswer }

type Number3 = 'none' | 'face' | 'own'

export function MakePrompt({ itemId, label, onDone, onCancel }: { itemId: string; label: string; onDone: (a: MadeAnswer, own: boolean) => void; onCancel: () => void }) {
  return (
    <Dialog title={label} onClose={onCancel} initialFocusSelector="[data-initial]">
      {itemId === 'deck' ? <DeckForm onDone={onDone} /> : <PlaceForm itemId={itemId} onDone={onDone} />}
    </Dialog>
  )
}

function Actions({ ok, onCancel }: { ok: string; onCancel?: () => void }) {
  return (
    <div className="dz-actions">
      {onCancel && <button type="button" className="btn btn-secondary dz-tap" onClick={onCancel}>Cancel</button>}
      <button type="submit" className="btn btn-primary dz-tap">{ok}</button>
    </div>
  )
}

function DeckForm({ onDone }: { onDone: (a: MadeAnswer, own: boolean) => void }) {
  const [decks, setDecks] = useState('1')
  const [mode, setMode] = useState<Number3>('none')
  const [faces, setFaces] = useState(DEFAULT_WORTH.J)
  const [ace, setAce] = useState(DEFAULT_WORTH.A)
  const worth = { A: ace, J: faces, Q: faces, K: faces }
  const [limit, setLimit] = useState('21')
  const bad = parseWorth(faces) === null || parseWorth(ace) === null
  const alt = Array.isArray(parseWorth(ace))
  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (mode === 'face' && bad) return
    onDone({ kind: 'deck', a: { ...DEFAULT_DECK, decks: Math.max(1, Math.trunc(Number(decks)) || 1), number: mode === 'face', worth, limit: Math.trunc(Number(limit)) || 21 } }, mode === 'own')
  }
  const w = (label: string, value: string, set: (v: string) => void) => (
    <label className="dz-mp-w">{label}
      <input type="text" value={value} aria-label={`${label} count as`} aria-invalid={parseWorth(value) === null || undefined}
        onFocus={e => { setMode('face'); e.currentTarget.select() }} onChange={e => set(e.target.value)} />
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
        <label><input type="radio" name="mp-num" checked={mode === 'own'} onChange={() => setMode('own')} /> My own{'\u2026'}</label>
      </fieldset>
      <Actions ok="Add" />
    </form>
  )
}

function PlaceForm({ itemId, onDone }: { itemId: string; onDone: (a: MadeAnswer, own: boolean) => void }) {
  const [whose, setWhose] = useState<'player' | 'shared'>('player')
  const [seen, setSeen] = useState<'public' | 'owner' | 'hidden'>(itemId === 'hand' ? 'owner' : 'public')
  const [label, setLabel] = useState('')
  const pick = (w: 'player' | 'shared'): void => { setWhose(w); setSeen(w === 'player' && itemId === 'hand' ? 'owner' : 'public') }
  return (
    <form onSubmit={e => { e.preventDefault(); onDone({ kind: 'place', a: { whose, seen, label } }, false) }} className="dz-mp">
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
      <Actions ok="Add" />
    </form>
  )
}
