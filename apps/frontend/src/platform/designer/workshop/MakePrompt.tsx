// The one or two questions that always follow making a thing, asked in the same small prompt with an answer already there.
// A deck: how many, and whether cards have a number. A hand, pieces, dice or a value: its name, whose it is, how many.
import { useState } from 'react'
import { Dialog } from '../ui'
import { Also, Choice } from './Also'
import { ask, useAsked } from './ask'
import { useWorkshop, type WorkshopCtx } from './ctx'
import type { LayoutName } from './grid/gridModel'
import { addCmd, buildItem, itemById } from './palette/items'
import { stay } from './rules/addMove'
import { ASKING, DEFAULT_DECK, ORDER_WORTH, STANDARD } from './makeModel'
import type { MadeAnswer } from './makeModel'
import { parseWorth } from './sheet/sheetModel'
import { DeckStart, type DeckCards } from './sheet/DeckStart'
import { listValues } from './sheet/presets'
import { limitOf } from './drawer/placeModel'
import './makePrompt.css'

type Number3 = 'none' | 'face' | 'order'

type Done = (a: MadeAnswer | null) => void
/** What else Yes will write, in words. */
type Will = (a: MadeAnswer) => string[]

type Make = Pick<WorkshopCtx, 'commit' | 'readOnly'>

/** The one way to add a thing from anywhere (a tile, the command list, a missing thing's row): it is asked its questions first when it has any. */
export function makeThing(ws: Make, itemId: string, then: { keep?: boolean; after?: () => void; layout?: LayoutName; make?: (a?: MadeAnswer) => void } = {}): void {
  const make = then.make ?? ((a?: MadeAnswer): void => { const cmd = addCmd(itemId, {}, a); ws.commit(`Add ${itemById(itemId)?.label ?? itemId}`, then.keep ? stay(cmd) : cmd); then.after?.() })
  if (ASKING.includes(itemId) && !ws.readOnly) ask('make', { itemId, layout: then.layout ?? 'wide', done: make })
  else make()
}

/** Mounted once in the Workshop. */
export function MakeHost() {
  const { def } = useWorkshop()
  const [about, setAbout] = useAsked('make')
  if (!about) return null
  const { itemId, layout, done } = about
  const will: Will = a => { const r = buildItem(def, itemId, { layout }, a); return r.ok ? r.also : [] }
  const onDone: Done = a => { setAbout(null); if (a) done(a) }
  return (
    <Dialog title={itemById(itemId)?.label ?? itemId} onClose={() => setAbout(null)} initialFocusSelector="[data-initial]">
      {itemId === 'deck' ? <DeckForm will={will} onDone={onDone} /> : itemId === 'track' ? <TrackForm onDone={onDone} /> : <ThingForm itemId={itemId} will={will} onDone={onDone} />}
    </Dialog>
  )
}

function Actions({ ok, onCancel }: { ok: string; onCancel: () => void }) {
  return (
    <div className="dz-actions">
      <button type="button" className="btn btn-secondary dz-tap" onClick={onCancel}>Cancel</button>
      <button type="submit" className="btn btn-primary dz-tap">{ok}</button>
    </div>
  )
}

function DeckForm({ will, onDone }: { will: Will; onDone: Done }) {
  const [cards, setCards] = useState<DeckCards>({ id: 'deck52', input: {} })
  const standard = cards.id === 'deck52'
  const [decks, setDecks] = useState('1')
  const [mode, setMode] = useState<Number3>('none')
  const [faces, setFaces] = useState(STANDARD.worth.J)
  const [ace, setAce] = useState(STANDARD.worth.A)
  const [high, setHigh] = useState(ORDER_WORTH.A)
  const order = mode === 'order'
  const worth: Record<string, string> = order ? { ...ORDER_WORTH, A: high } : { A: ace, J: faces, Q: faces, K: faces }
  const [limit, setLimit] = useState(String(STANDARD.limit))
  const empty = cards.id === 'list' && listValues(cards.input.list ?? '').length === 0
  const bad = standard && (mode === 'face' ? parseWorth(faces) === null || parseWorth(ace) === null : order && parseWorth(high) === null)
  const alt = Array.isArray(parseWorth(ace))
  const answer: MadeAnswer = { kind: 'deck', a: { ...DEFAULT_DECK, decks: Math.max(1, Math.trunc(Number(decks)) || 1), number: mode === 'face' || order, order, worth, limit: Math.trunc(Number(limit)) || undefined, ...(standard ? {} : { cards }) } }
  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (bad || empty) return
    onDone(answer)
  }
  const w = (label: string, value: string, set: (v: string) => void, of: Number3 = 'face') => (
    <label className="dz-mp-w">{label}
      <input type="text" value={value} aria-label={`${label} count as`} aria-invalid={parseWorth(value) === null || undefined}
        onFocus={e => { setMode(of); e.currentTarget.select() }} onChange={e => set(e.target.value)} />
    </label>
  )
  return (
    <form onSubmit={submit} className="dz-mp">
      <DeckStart value={cards} onChange={setCards} />
      {standard && <label className="dz-mp-row">
        <input data-initial type="number" min={1} max={20} value={decks} aria-label="How many decks" onChange={e => setDecks(e.target.value)} /> {Number(decks) === 1 ? 'deck' : 'decks'}
      </label>}
      {standard && <fieldset className="dz-mp-set">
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
      </fieldset>}
      {bad && <p role="alert">Type a number, or two like 1 or 11.</p>}
      <Also lines={empty ? [] : will(answer)} />
      <Actions ok="Add" onCancel={() => onDone(null)} />
    </form>
  )
}

/** The last answer to "Whose", per kind of thing, for as long as the page is open. */
const lastWhose: Record<string, 'player' | 'shared'> = {}
function ThingForm({ itemId, will, onDone }: { itemId: string; will: Will; onDone: Done }) {
  const { def } = useWorkshop()
  const place = itemId === 'hand' || itemId === 'area'
  const [whose, setWhose] = useState<'player' | 'shared'>(lastWhose[itemId] ?? (itemId === 'value' ? 'shared' : 'player'))
  const [seen, setSeen] = useState<'public' | 'owner' | 'hidden'>(itemId === 'hand' ? 'owner' : 'public')
  const [label, setLabel] = useState('')
  const [n, setN] = useState(itemId === 'value' ? '0' : '1')
  const [sides, setSides] = useState('6')
  const [start, setStart] = useState('')
  const like = itemId === 'area' && whose === 'shared' ? def.zones.filter(z => z.scope === 'shared' && limitOf(def, z.id)).pop() : undefined
  const [same, setSame] = useState(true)
  const pick = (w: 'player' | 'shared'): void => { lastWhose[itemId] = w; setWhose(w); setSeen(w === 'player' && itemId === 'hand' ? 'owner' : 'public') }
  const answer: MadeAnswer = place ? { kind: 'place', a: { whose, seen, label, fits: like && same ? limitOf(def, like.id)?.max : undefined } } : { kind: 'thing', a: { name: label, whose, n: Math.trunc(Number(n)) || 0, sides: Math.max(2, Math.trunc(Number(sides)) || 6), start } }
  const num = (name: string, value: string, set: (v: string) => void, min?: number) => <input type="number" min={min} value={value} aria-label={name} onChange={e => set(e.target.value)} />
  const named = itemId === 'piece' || itemId === 'value' || (place && whose === 'shared')
  return (
    <form onSubmit={e => { e.preventDefault(); onDone(answer) }} className="dz-mp">
      {named && <label className="dz-mp-row">Name <input data-initial type="text" value={label} placeholder="Name" onChange={e => setLabel(e.target.value)} /></label>}
      {itemId === 'dice'
        ? <p className="dz-mp-row">{num('How many dice', n, setN, 1)} dice {'\u00B7'} {num('Sides', sides, setSides, 2)} sides</p>
        : <Choice label="Whose" value={whose} options={[['player', 'Each player'], ['shared', 'Nobody \u2014 shared']]} onChange={pick} />}
      {place && <Choice label="Seen by" value={seen} options={[['public', 'Everyone'], whose === 'player' ? ['owner', 'Only them'] : ['hidden', 'Nobody']]} onChange={setSeen} />}
      {like && <label className="dz-mp-row"><input type="checkbox" checked={same} onChange={e => setSame(e.target.checked)} /> Fits {limitOf(def, like.id)?.max}, like {like.label || like.id}</label>}
      {itemId === 'piece' && (
        <p className="dz-mp-row">
          <label>How many {num('How many', n, setN, 1)}</label>
          <label>Start <select value={start} onChange={e => setStart(e.target.value)}>
            <option value="">off the table</option>
            {whose === 'player' && <option value="$mine">in front of each player</option>}
            {(def.boards ?? []).map(b => <option key={b.id} value={b.id}>on {b.label || b.id}, first space</option>)}
          </select></label>
        </p>
      )}
      {itemId === 'value' && <label className="dz-mp-row">Starts at {num('Starts at', n, setN)}</label>}
      <Also lines={will(answer)} />
      <Actions ok="Add" onCancel={() => onDone(null)} />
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
    <form onSubmit={e => { e.preventDefault(); onDone({ kind: 'track', a: { count: n, perRow: shape === 'line' ? 0 : row, loop: shape === 'loop' } }) }} className="dz-mp">
      <label className="dz-mp-row"><input data-initial type="number" min={3} max={400} value={count} aria-label="How many spaces" onChange={e => setCount(e.target.value)} /> spaces</label>
      <fieldset className="dz-mp-set">
        <legend>Drawn as</legend>
        <label><input type="radio" name="mp-track" checked={shape === 'line'} onChange={() => setShape('line')} /> One line</label>
        <label><input type="radio" name="mp-track" checked={shape === 'rows'} onChange={() => setShape('rows')} /> Rows of</label>
        {shape === 'rows' && <div className="dz-mp-ws"><input type="number" min={1} max={n} value={perRow} aria-label="Spaces in a row" onChange={e => setPerRow(e.target.value)} /></div>}
        <label><input type="radio" name="mp-track" checked={shape === 'loop'} onChange={() => setShape('loop')} /> A loop</label>
      </fieldset>
      <Actions ok="Add" onCancel={() => onDone(null)} />
    </form>
  )
}
