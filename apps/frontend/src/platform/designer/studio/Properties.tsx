// The properties of the game, a player or a kind of piece: one set of controls for a property, whatever it is on. The
// game and players list theirs down a table; a kind of piece has them across the top of its grid, with a row for each piece.
import { Fragment, useState, type ReactNode } from 'react'
import { parseTsv } from '../paste'
import { holds } from './model/lineEdits'
import { boardAt, isBoard, shapeOf, spaceIds } from './model/boards'
import { addProperty, AT, isChosen, isRef, objectName, pasteRows, properties, rename, rowsOf, setCount, setRows, updateProperty, WHEN, workedRef, type Def, type ObjRef, type Prop, type RulesetRef, type Target } from './model/objects'
import { readWhen, writeWhen } from '../options'
import type { Expr } from '../../../engine/types'
import { WhenPick } from './Settings'
import { focusAdded } from './focus'
import { NumberInput, optionsOf } from './Pick'
import { PropertyForm, SeenBy, StartInput, TypeSelect } from './PropertyForm'
import { HeldSelect } from '../HeldSelect'
import { PicturePick, type Change } from './Looks'

interface Props {
  def: Def
  object: ObjRef
  commit: (label: string, next: Change, coalesce?: boolean) => void
  onRemove: (target: Target) => void
  onUsed: (uses: string[]) => void
  /** "When it changes", of a property of the game or a player. */
  onWhen: (prop: string) => void
  /** A worked-out property just made: it is opened to say how it is found. */
  onOpen: (at: RulesetRef, open: boolean) => void
  /** The blocks closed by their headers, and what shows how a worked-out value is found. */
  shut: RulesetRef[]
  working: (at: RulesetRef) => ReactNode
  gameId: string
  onNote: (words: string) => void
  onShow?: (object: ObjRef) => void
}

/** How a number of the game or a player is drawn on the table. */
const DRAWN: [string, string][] = [['no', 'no'], ['value', 'a number'], ['die', 'a die'], ['track', 'a track'], ['tokens', 'tokens']]

export function Properties({ def, object, commit, onRemove, onUsed, onWhen, onOpen, shut, working, gameId, onNote, onShow }: Props) {
  const kind = object.on === 'piece' || object.on === 'place' ? object.id : undefined
  const all = properties(def, object)
  const board = object.on === 'place' && isBoard(def, object.id)
  const player = object.on === 'player'
  const [whose, setWhose] = useState<'game' | 'player'>(player ? 'player' : 'game')
  // Down the table: what starts somewhere and changes, what is worked out, and a board's painted ones.
  const listed = all.filter(p => !(object.on === 'piece' && p.fixed))
  const target = (p: Prop) => ({ on: 'property' as const, id: p.id, ...(kind === undefined ? {} : { kind }) })
  // A property of a piece is "property Cost": its values are what the rows call Cost.
  const called = (p: Prop) => (kind === undefined ? p.name : `property ${p.name}`)
  const name = (p: Prop) => (
    <input type="text" className={kind && 'st-name'} aria-label={`Name of ${called(p)}`} value={p.name}
      onChange={e => commit('Rename', rename(def, { target: target(p), name: e.target.value }), kind === undefined)} />
  )
  const type = (p: Prop) => <TypeSelect def={def} target={target(p)} name={p.name} type={p.type} of={p.of} remembers={!p.fixed} commit={commit} onUsed={onUsed} warn={isChosen(p) ? 'Changing the type clears how it is worked out.' : undefined} />
  const shown = (p: Prop) => p.type === 'number' && kind === undefined ? (
    <span className="st-row">
      <HeldSelect aria-label={`${p.name} on the table`} value={!p.show ? 'no' : p.as ?? 'value'}
        onPick={v => commit('Show', updateProperty(def, { ...target(p), show: v !== 'no', ...(v === 'no' ? {} : { as: v === 'value' ? null : v as Prop['as'] }) }))}>
        {optionsOf(DRAWN)}
      </HeldSelect>
      {p.show && p.as === 'track' && p.max === undefined && (
        <label className="st-row st-word">to<NumberInput label={`${p.name} track to`} value={null} onCommit={n => limit(p, { max: n })} /></label>
      )}
      {p.show && (p.as === undefined || p.as === 'tokens') && (
        <PicturePick def={def} gameId={gameId} commit={commit} onNote={onNote} label={`Picture of ${p.name}`} value={p.icon} onPick={(icon, add) => commit('Picture', d => updateProperty(add(d), { ...target(p), icon }))} />
      )}
    </span>
  ) : <input type="checkbox" aria-label={`Show ${p.name} on the table`} checked={p.show} onChange={e => commit('Show', updateProperty(def, { ...target(p), show: e.target.checked }))} />
  const limit = (p: Prop, to: { min?: number | null; max?: number | null }) => commit('Limit', updateProperty(def, { ...target(p), ...to }))
  /** What a number is kept to (one that changes) or meant to be within (one typed for each piece). */
  const limits = (p: Prop) => p.type === 'number' && (
    <span className="st-row st-limits">
      {(['min', 'max'] as const).map(end => (
        <label key={end} className="st-row st-word">{end === 'min' ? 'from' : 'to'}
          <NumberInput label={`${p.name} ${end === 'min' ? 'from' : 'to'}`} value={p[end] ?? null} onClear={() => limit(p, { [end]: null })} onCommit={n => limit(p, { [end]: n })} />
        </label>
      ))}
    </span>
  )
  const remove = (p: Prop) => <button type="button" className="st-icon" data-del="property" aria-label={`Delete ${called(p)}`} onClick={() => onRemove(target(p))}>×</button>
  return (
    <>
      {object.on === 'piece' && (all.some(p => p.fixed) || def.options?.length ? <Grid def={def} kind={object.id} props={all.filter(p => p.fixed)} commit={commit} head={(p, fill) => <><span className="st-th">{name(p)}{remove(p)}</span>{type(p)}{limits(p)}
        {p.type === 'number' && <button type="button" className="st-quiet" aria-label={`${p.name}: count up from ${p.min ?? 1}`} onClick={() => fill(i => (p.min ?? 1) + i)}>{p.min ?? 1}, {(p.min ?? 1) + 1}, {(p.min ?? 1) + 2}…</button>}</>} /> : <HowMany def={def} kind={object.id} commit={commit} />)}
      {listed.length > 0 && (
        <table className="st-table st-props" aria-label={object.on === 'piece' ? 'Changing properties' : undefined}>
          <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Starts at</th><th scope="col">On the table</th>{player && <th scope="col">Who sees it</th>}<th><span className="sr-only">Delete</span></th></tr></thead>
          <tbody>
            {listed.map(p => {
              const at = p.worked === undefined ? null : workedRef(object, p.id)
              const isOpen = !!at && !shut.includes(at)
              return (
                <Fragment key={p.id}>
                  <tr>
                    <td>
                      {name(p)}
                      {p.link && <span className="st-type">on links</span>}
                      {object.on !== 'place' && !at && <button type="button" className="st-link st-when" aria-label={`when it changes: ${p.name}`} onClick={() => onWhen(p.id)}>when it changes</button>}
                    </td>
                    <td data-label="Type">
                      {type(p)}
                      {!at && !(board && p.fixed) && limits(p)}
                    </td>
                    <td data-label="Starts at">
                      {at ? <button type="button" className="st-open" aria-expanded={isOpen} onClick={() => onOpen(at, !isOpen)}><span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> worked out</button>
                        : board && p.fixed ? <span className="st-type">painted</span>
                        : isRef(p.type) ? <span className="st-type">{p.type === 'player' ? 'nobody' : 'nothing'}</span>
                        : <StartInput label={`${p.name} starts at`} type={p.type} values={p.values} value={p.start} none={!p.fixed} onChange={start => commit('Start', updateProperty(def, { ...target(p), start }), true)} />}
                    </td>
                    <td data-label="On the table">{!(board && p.fixed) && shown(p)}</td>
                    {player && <td data-label="Who sees it"><SeenBy name={p.name} own={!!p.own} atOnce={holds(def.actions.filter(a => def.phases.some(s => s.mode === 'simultaneous' && s.actions?.includes(a.id))), o => o.op === 'assign' && o.target?.prop === p.id)} onChange={own => commit('Who sees it', updateProperty(def, { ...target(p), own }))} /></td>}
                    <td>{remove(p)}</td>
                  </tr>
                  {at && <tr className="st-working" data-ref={at}><td colSpan={player ? 6 : 5}>{working(at)}</td></tr>}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      )}
      <PropertyForm def={def} label={kind === undefined ? 'New property' : `New property of ${object.on === 'piece' ? 'each ' : ''}${objectName(def, object)}`} whose={kind === undefined && (
        // The page it was typed on says whose it is, and it can be the other's instead.
        <label>Of<select value={whose} onChange={e => setWhose(e.target.value as typeof whose)}>{optionsOf([['game', 'the Game'], ['player', 'each Player']])}</select></label>
      )} each={board ? 'painted on spaces' : object.on === 'piece' ? 'typed for each piece' : undefined} links={board && shapeOf(boardAt(def, object.id)) === 'map'}
        onAdd={p => {
          const to: ObjRef = kind === undefined ? { on: whose } : object
          const next = addProperty(def, { ...(kind === undefined ? { on: whose } : { kind }), ...p })
          commit('Add property', next)
          if (to.on !== object.on) onShow?.(to)
          if (p.worked) onOpen(workedRef(to, properties(next, to).at(-1)!.id), true)
        }} />
    </>
  )
}

/** "outside 1–4", for a number that is. */
function outside({ type, min, max }: Prop, v: unknown): string {
  if (type !== 'number' || v === undefined || (Number(v) >= (min ?? -Infinity) && Number(v) <= (max ?? Infinity))) return ''
  return min === undefined ? `over ${max}` : max === undefined ? `under ${min}` : `outside ${min}–${max}`
}

/** Pieces with nothing of their own are only counted. */
function HowMany({ def, kind, commit }: { def: Def; kind: string; commit: Props['commit'] }) {
  const { count, ...set } = def.components.find(c => c.id === kind)!
  const [words, setWords] = useState('')
  const [each, setEach] = useState(1)
  const values = [...new Set(words.split(',').map(w => w.trim()).filter(Boolean))]
  // Pieces that differ by a word are one kind with a property, so one method does for all of them.
  const make = () => {
    const withKind = addProperty(def, { kind, name: 'Kind', type: 'list', values })
    const id = properties(withKind, { on: 'piece', id: kind }).at(-1)!.id
    // What starts on a board is dealt one to a space, not all onto the first.
    const board = boardAt(def, set.zone?.split('@')[0] ?? '')
    const spots = board && set.scope !== 'player' ? spaceIds(board).map(s => `${board.id}@${s}`) : []
    commit('Pieces', setRows(withKind, { kind, rows: values.flatMap(v => Array.from({ length: each }, () => v)).map((v, i) => ({ [id]: v, ...(spots[i] ? { [AT]: spots[i] } : {}) })) }))
  }
  return (
    <>
      <span className="st-row st-word">How many
        <NumberInput label="How many" min={0} value={set.items?.length ? set.items.reduce((n, i) => n + (i.count ?? count ?? 1), 0) : count ?? 1} onCommit={n => commit('Pieces', setCount(def, kind, n))} />
        {set.scope === 'player' && 'each'}
      </span>
      <form className="st-row st-word" aria-label="Comes in kinds" onSubmit={e => { e.preventDefault(); if (values.length) make() }}>
        or comes in kinds
        <input type="text" aria-label="Kinds" placeholder="apple, bread, …" value={words} onChange={e => setWords(e.target.value)} />
        ×<NumberInput label="Of each kind" min={1} value={each} onCommit={setEach} />each
        <button type="submit" className="st-quiet" data-add="" disabled={!values.length}>Make pieces</button>
      </form>
    </>
  )
}

interface GridProps { def: Def; kind: string; props: Prop[]; commit: Props['commit']; head: (p: Prop, fill: (value: (row: number) => number) => void) => ReactNode }

/** The pieces of one kind: a row for each piece, a column for each property. Cells copied from a spreadsheet can be pasted. */
function Grid({ def, kind, props, commit, head }: GridProps) {
  const rows = rowsOf(def, kind)
  // Once the game has settings, a row may be left out by one of them.
  const gated = !!def.options?.length && def.components.some(c => c.id === kind)
  const set = (next: Record<string, unknown>[]) => commit('Pieces', setRows(def, { kind, rows: next }))
  // The boxes for one piece at a time are put away when every property can be filled in one go.
  const [asked, setOpen] = useState<boolean>()
  const open = asked ?? !(rows.length > 1 && props.every(finite))
  const setCell = (r: number, id: string, v: unknown) => set(rows.map((row, i) => (i === r ? { ...row, [id]: v } : row)))
  const paste = (text: string, row: number, col: number) => commit('Paste', pasteRows(def, { kind, cells: parseTsv(text), row, col }))
  const blanks = rows.flatMap(row => props.filter(c => (c.type === 'number' || c.type === 'list') && row[c.id] === undefined)).length

  return (
    <div style={{ display: 'contents' }} data-list="">
      <Combos props={props} rows={rows} onMake={set} />
      <div className="st-table-wrap">
        <table className="st-table" aria-label="Pieces">
          <thead>
            <tr>
              <th scope="col" className="st-line-no">Piece</th>
              {props.map(c => <th scope="col" key={c.id} data-type={c.type}>{head(c, value => set(rows.map((row, i) => ({ ...row, [c.id]: value(i) }))))}</th>)}
              {gated && <th scope="col">In the game</th>}
              <th><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {open && rows.map((_, r) => (
              <tr key={r}>
                <th scope="row" className="st-line-no">{r + 1}</th>
                {props.map((c, n) => (
                  <td key={c.id} data-type={c.type} onPaste={e => {
                    const text = e.clipboardData.getData('text/plain')
                    if (!/[\t\n]/.test(text.trim())) return
                    e.preventDefault()
                    paste(text, r, n)
                  }}>
                    <StartInput blank label={`${c.name}, row ${r + 1}`} type={c.type} values={c.values} value={rows[r]![c.id]} onChange={v => setCell(r, c.id, v)} />
                    {outside(c, rows[r]![c.id]) && <span className="st-mark">{outside(c, rows[r]![c.id])}</span>}
                  </td>
                ))}
                {gated && <td><WhenPick def={def} of={`row ${r + 1}`} value={readWhen(rows[r]![WHEN] as Expr | undefined, def.options!)} onPick={w => setCell(r, WHEN, writeWhen(w))} /></td>}
                <td><button type="button" className="st-icon" data-del="row" aria-label={`Delete piece ${r + 1}`} onClick={() => set(rows.filter((__, i) => i !== r))}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="st-row">
        <button type="button" className="st-quiet" data-add="" onClick={() => { focusAdded(); setOpen(true); set([...rows, {}]) }}>+ Piece</button>
        <button type="button" className="st-quiet" aria-expanded={open} onClick={() => setOpen(!open)}><span aria-hidden="true">{open ? '▾' : '▸'}</span> {rows.length} {rows.length === 1 ? 'piece' : 'pieces'}</button>
        {blanks > 0 && <span className="st-mark">{blanks} blank</span>}
      </div>
    </div>
  )
}

/** The values a property can only be one of; none for what is typed freely. */
function finite({ type, values, min, max }: Prop): (string | number)[] | undefined {
  if (type === 'list') return values
  return type === 'number' && min !== undefined && max !== undefined && max >= min && max - min < 50 ? Array.from({ length: max - min + 1 }, (_, i) => min + i) : undefined
}

/** A piece for every combination of the ticked properties' values, in the place of rows with nothing filled in. */
function Combos({ props, rows, onMake }: { props: Prop[]; rows: Record<string, unknown>[]; onMake: (rows: Record<string, unknown>[]) => void }) {
  const [off, setOff] = useState<string[]>([])
  const [copies, setCopies] = useState(1)
  const choosable = props.filter(finite)
  if (!choosable.length) return null
  const on = choosable.filter(p => !off.includes(p.id))
  // Only as many as are not there yet, so that widening a range or a number adds just the new pieces.
  const size = on.length ? on.reduce((n, p) => n * finite(p)!.length, 1) : 0
  const blank = (v: unknown) => v === undefined || v === ''
  const whole = rows.filter(r => on.every(p => !blank(r[p.id])))
  const made = size && size <= 500
    ? on.reduce<Record<string, unknown>[]>((all, p) => all.flatMap(row => finite(p)!.map(v => ({ ...row, [p.id]: v }))), [{}])
      .flatMap(c => Array.from({ length: Math.max(0, copies - whole.filter(r => on.every(p => r[p.id] === c[p.id])).length) }, () => c))
    : []
  // A row already begun (a kind without its number) is finished rather than left beside a new one.
  const make = () => {
    const begun = rows.filter(r => !whole.includes(r) && props.some(p => ![undefined, '', false].includes(r[p.id] as never)))
    const filled = made.map(c => {
      const i = begun.findIndex(r => on.every(p => blank(r[p.id]) || r[p.id] === c[p.id]))
      return i < 0 ? c : { ...begun.splice(i, 1)[0], ...c }
    })
    onMake([...whole, ...begun, ...filled])
  }
  return (
    <div className="st-row st-word" role="group" aria-label="Pieces for every combination">
      <NumberInput label="Of each" min={1} value={copies} onCommit={setCopies} />of every{' '}
      {choosable.map(p => {
        const words = p.type === 'number' ? `${p.name} ${p.min}–${p.max}` : p.name
        return choosable.length === 1 ? <span key={p.id}>{words}</span> : <label key={p.id}><input type="checkbox" checked={!off.includes(p.id)} onChange={e => setOff(e.target.checked ? off.filter(x => x !== p.id) : [...off, p.id])} /> {words}</label>
      })}
      <button type="button" className="st-quiet" data-add="" disabled={!made.length} onClick={() => { focusAdded(); make() }}>+ {made.length} pieces</button>
    </div>
  )
}
