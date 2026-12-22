// The piece sheet: a piece type as a table (one row per piece, one column per value), with a live face beside it.
// It writes the definition's existing format only: `product` when the rows are every combination, otherwise `items`.
import { useHelp } from '../../helpText'
import { useMemo, useRef, useState } from 'react'
import type { GameDefinition } from '../../../../engine/types'
import { useWorkshop } from '../ctx'
import { usesOfColumn } from '../model'
import { dieSets } from '../sentence/dice'
import { UseList, uniqueUses } from '../UseList'
import { Dialog } from '../../ui'
import { FaceControls } from './FaceControls'
import { isSuitColumn, readColour, withSeatColour, readLabel, writeColour, writeLabel } from './faceModel'
import { parseTsv, toTsv } from './paste'
import { DeckStart } from './DeckStart'
import { buildPreset, isStandardDeck, SHEET_PRESETS } from './presets'
import type { PresetInput } from './presets'
import { PresetForm } from './PresetForm'
import { TotalOffer } from '../drawer/TotalOffer'
import { FillFrom } from './FillFrom'
import { numberProps } from '../total'
import { SheetGrid, rangeOf } from './SheetGrid'
import type { Edit, Sel } from './SheetGrid'
import { setPerPlayer, startsWrong } from './pieceFlags'
import { placementsOf, settlePlacing, startInPlace, startOn, startOns } from '../boardEdit/placing'
import { ColumnName, IconBtn, PasteBox, PopList } from './SheetBits'
import type { MenuItem } from './SheetBits'
import type { SheetModel } from './sheetModel'
import {
  addColumn, addRow, cellText, clearCell, sanitizeProp, columnRefs, fillDown, pasteAt, pasteTable, namingColumns, readSheet, removeColumn, removeRows, renameColumn, setText, writeSheet,
} from './sheetModel'
import './pieceSheet.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function PieceSheet({ def, index, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const set = def.components[index]
  const label = readLabel(def, set?.id ?? '')
  const shown = label.kind === 'cols' ? label.cols : undefined
  const base = useMemo(() => (set ? readSheet(set, namingColumns({ rows: set.items ?? [] }, shown)) : null), [set, shown?.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!set || !base) {
    return <p className="dz-ps-off" role="note"><span aria-hidden="true">{'\u2699'}</span> Advanced only</p>
  }
  return <SheetBody key={set.id} def={def} index={index} update={update} readOnly={readOnly} base={base} shown={shown} />
}

function SheetBody({ def, index, update, readOnly, base, shown }: { def: GameDefinition; index: number; update: Update; readOnly: boolean; base: SheetModel; /** The columns the face shows: pieces are named by these. */ shown?: string[] }) {
  const ws = useWorkshop()
  const set = def.components[index]
  const [pending, setPending] = useState<string[]>([])
  const [sel, setSel] = useState<Sel>({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } })
  const [edit, setEdit] = useState<Edit | null>(null)
  const [status, setStatus] = useState('')
  /** A refusal the designer must see (a name that cannot be used), until the next change. */
  const [warn, setWarn] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)

  const model: SheetModel = useMemo(() => ({ ...base, columns: [...base.columns, ...pending.filter(c => !base.columns.includes(c))] }), [base, pending])
  // The count of each row is the field in the foot; a column only shows when rows have counts of their own.
  const showCount = base.rows.some(r => r.count !== undefined && r.count !== base.count)
  const refs = useMemo(() => columnRefs(model, showCount), [model, showCount])
  const nR = model.rows.length
  /** The piece's changeable values: a column may not share a name with one. */
  const values = (set.vars ?? []).map(v => v.id)

  // Edits made in one key press (finish a cell, then add a row) build on each other, so the latest model is kept here.
  const cur = useRef(model)
  cur.current = model

  // Columns that rules read must not go quietly: say which rules, and let the designer cancel.
  const [guard, setGuard] = useState<{ next: SheetModel; msg?: string; after?: (d: GameDefinition) => GameDefinition; dropped: string[] } | null>(null)
  // What the game would be after the change (a preset also rewrites the face), so only what would really be left reading a column counts.
  const becomes = (next: SheetModel, after?: (d: GameDefinition) => GameDefinition): GameDefinition => {
    const nd = { ...def, components: def.components.map((s, i) => (i === index ? writeSheet(s, next, namingColumns(next, shown)) : s)) }
    return after ? after(nd) : nd
  }
  const applyGuarded = (next: SheetModel, msg?: string, after?: (d: GameDefinition) => GameDefinition): boolean => {
    const dropped = cur.current.columns.filter(c => !next.columns.includes(c) && cur.current.rows.some(r => r.props?.[c] !== undefined))
    if (dropped.some(c => usesOfColumn(becomes(next, after), c).length > 0)) { setGuard({ next, msg, after, dropped }); return false }
    apply(next, msg, after)
    return true
  }
  const apply = (next: SheetModel, msg?: string, after?: (d: GameDefinition) => GameDefinition): void => {
    cur.current = next
    setWarn('')
    setPending(next.columns.filter(c => !next.rows.some(r => r.props?.[c] !== undefined)))
    update(d => {
      const nd = { ...d, components: d.components.map((s, i) => (i === index ? writeSheet(s, next, namingColumns(next, shown)) : s)) }
      return after ? after(nd) : nd
    })
    if (msg) setStatus(msg)
  }

  // Keep the selection inside the table when rows or columns go away.
  const clamp = (p: { r: number; c: number }): { r: number; c: number } => ({ r: Math.max(-1, Math.min(nR - 1, p.r)), c: Math.max(0, Math.min(refs.length - 1, p.c)) })
  const selection: Sel = { a: clamp(sel.a), f: clamp(sel.f) }
  const range = rangeOf(selection, nR)
  const active = selection.f

  const onCommit = (r: number, c: number, text: string): void => {
    const m = cur.current
    const ref = refs[c]
    if (!ref) return
    if (r < 0) {
      if (ref.k !== 'prop') return
      const named = sanitizeProp(text)
      if (named !== ref.name && values.includes(named)) { setWarn(`\u201C${named}\u201D already changes in play on this piece. Pick another name.`); return }
      const next = renameColumn(m, ref.name, text)
      if (!next) { setWarn('That column name is not available.'); return }
      if (next !== m) apply(next, `Column renamed to ${text.trim()}`)
      return
    }
    const next = setText(m, r, ref, text)
    if (next !== m) apply(next)
  }

  const clearSelected = (): void => {
    let m = cur.current
    let n = 0
    for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) { m = clearCell(m, r, refs[c]); n++ }
    apply(m, `Cleared ${n} cell${n === 1 ? '' : 's'}`)
  }

  const fill = (): void => {
    const m = cur.current
    const single = range.r0 === range.r1
    const r1 = single ? nR - 1 : range.r1
    const cols = refs.slice(range.c0, range.c1 + 1)
    const { model: next, cells } = fillDown(m, cols, range.r0, r1)
    if (cells === 0) { setStatus('Nothing below to fill.'); return }
    apply(next, `Filled ${cells} cell${cells === 1 ? '' : 's'} down from row ${range.r0 + 1}`)
  }

  const pasteCells = (text: string): void => {
    const matrix = parseTsv(text)
    if (matrix.length === 0) return
    const m = cur.current
    if (matrix.length === 1 && matrix[0].length === 1 && (range.r1 > range.r0 || range.c1 > range.c0)) {
      let out = m
      let n = 0
      for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) { out = setText(out, r, refs[c], matrix[0][0]); n++ }
      apply(out, `Pasted into ${n} cells`)
      return
    }
    const res = pasteAt(m, refs, range.r0, range.c0, matrix)
    apply(res.model, `Pasted ${res.rows} row${res.rows === 1 ? '' : 's'} by ${res.cols} column${res.cols === 1 ? '' : 's'}`)
  }

  const copyCells = (): string => {
    const rows: string[][] = []
    for (let r = range.r0; r <= range.r1; r++) rows.push(refs.slice(range.c0, range.c1 + 1).map(ref => cellText(cur.current, r, ref)))
    return toTsv(rows)
  }

  const rowOps = {
    add: (): void => { const at = active.r < 0 ? nR : range.r1 + 1; apply(addRow(cur.current, at), `Row ${at + 1} added`); setSel({ a: { r: at, c: active.c }, f: { r: at, c: active.c } }) },
    dup: (): void => {
      if (active.r < 0) return
      let m = cur.current
      for (let r = range.r1; r >= range.r0; r--) m = addRow(m, range.r1 + 1, m.rows[r])
      apply(m, `Duplicated ${range.r1 - range.r0 + 1} row${range.r1 === range.r0 ? '' : 's'}`)
    },
    del: (): void => {
      if (active.r < 0 || nR <= range.r1 - range.r0 + 1) return
      apply(removeRows(cur.current, range.r0, range.r1), `Removed ${range.r1 - range.r0 + 1} row${range.r1 === range.r0 ? '' : 's'}`)
      setSel({ a: { r: Math.min(range.r0, nR - 2), c: active.c }, f: { r: Math.min(range.r0, nR - 2), c: active.c } })
    },
  }
  const colRef = refs[active.c]
  const colOps = {
    rename: (): void => { if (colRef?.k === 'prop') { setSel({ a: { r: -1, c: active.c }, f: { r: -1, c: active.c } }); setEdit({ r: -1, c: active.c, draft: colRef.name }) } },
    remove: (): void => {
      if (colRef?.k === 'prop') { if (applyGuarded(removeColumn(cur.current, colRef.name), `Column ${colRef.name} removed`)) setSel({ a: { r: active.r, c: 0 }, f: { r: active.r, c: 0 } }) }
      else if (colRef?.k === 'count') apply(clearCounts(cur.current), 'Row counts cleared')
    },
  }
  function clearCounts(m: SheetModel): SheetModel {
    return { ...m, count: 1, rows: m.rows.map(r => { const n = { ...r }; delete n.count; return n }) }
  }

  /** A new column is named first, by the designer: nothing is added until it has a name. */
  const newColumn = (text: string): string => {
    const named = sanitizeProp(text)
    if (named === '') return 'Type a name'
    if (values.includes(named)) return `\u201C${named}\u201D already changes in play on this piece. Pick another name.`
    if (cur.current.columns.includes(named)) return `\u201C${named}\u201D is already a column.`
    const m = addColumn(cur.current, named, values)
    const added = m.columns[m.columns.length - 1]
    apply(m, `Column ${added} added`)
    const c = columnRefs(m, showCount).findIndex(x => x.k === 'prop' && x.name === added)
    setSel({ a: { r: -1, c }, f: { r: -1, c } })
    return ''
  }

  const addPreset = (id: string, label: string, input: PresetInput): void => {
    const res = buildPreset(id, input)
    const after = res.face
      ? (d: GameDefinition): GameDefinition => {
        const suit = res.face?.shows.filter(c => isSuitColumn(c, res.model.rows.map(r => r.props?.[c]))) ?? []
        return writeColour(writeLabel(d, set.id, res.face?.shows ?? [], suit), set.id, res.face?.colourBy)
      }
      : undefined
    if (applyGuarded(res.model, `${label} added`, after)) setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } })
  }
  const presetItems: MenuItem[] = SHEET_PRESETS.map(p => ({
    id: p.id, label: p.label,
    ask: p.takes ? done => <PresetForm preset={p} onAdd={input => { done(); addPreset(p.id, p.label, input) }} /> : undefined,
    onSelect: () => addPreset(p.id, p.label, {}),
  }))

  const columnItems: MenuItem[] = [{ id: 'new', label: 'Add column', ask: done => <ColumnName onAdd={t => { const bad = newColumn(t); if (bad === '') done(); return bad }} /> , onSelect: () => undefined }]

  const moreItems: MenuItem[] = [
    { id: 'paste', label: 'Paste from a spreadsheet', onSelect: () => setPasteOpen(true) },
    ...columnItems,
    { id: 'rename', label: 'Rename column', disabled: colRef?.k !== 'prop', onSelect: colOps.rename },
    { id: 'fill', label: 'Fill down (Ctrl+D)', disabled: colRef?.k === 'name', onSelect: fill },
    { id: 'colDel', label: 'Remove column', disabled: colRef?.k === 'name' || colRef === undefined, onSelect: colOps.remove },
  ]
  const zones = (def.zones ?? []).filter(z => z.scope === (set.scope === 'player' ? 'player' : 'shared') && z.id)
  const onBoards = (def.boards ?? []).filter(b => b.id && !dieSets(def).some(d => d.id === set.id)).filter(b => startOns(def, set.id).some(x => x.board === b.id) || placementsOf(def).some(p => p.piece === set.id && p.board === b.id))
  const placed = onBoards.find(b => placementsOf(def).some(p => p.piece === set.id && p.board === b.id))
  const note = startsWrong(def, set)
  // A set of suits and ranks is a deck: its count is how many decks are shuffled together.
  const decks = model.columns.includes('suit') && model.columns.includes('rank')
  const perHelp = useHelp('Each player gets their own set')
  const startHelp = useHelp('Where the pieces start')

  // A deck's count reads "\u00D7 [1] decks" first, so it is not taken for part of "Each player".
  const count = (
    <label className="dz-ps-ctl-name dz-ps-gets">{decks ? '\u00D7' : set.scope === 'player' ? 'gets' : 'Count'}
      <input type="number" className="dz-ps-num" min={1} max={500} value={model.count} disabled={readOnly} aria-label={decks ? 'How many decks' : set.scope === 'player' ? 'How many each player gets' : 'How many'}
        onChange={e => { const n = Math.max(1, Math.min(500, Math.round(Number(e.target.value)) || 1)); apply({ ...clearCounts(cur.current), count: n }) }} />
      {decks ? <span className="dz-ps-none"> {model.count === 1 ? 'deck' : 'decks'}</span> : nR > 1 && <span className="dz-ps-none"> of each</span>}
    </label>
  )
  return (
    <div className="dz-ps" data-readonly={readOnly || undefined}>
      {!readOnly && isStandardDeck(model) && <DeckStart onPick={addPreset} />}
      <FaceControls def={def} set={set} model={model} row={Math.max(0, active.r)} update={update} readOnly={readOnly} />

      <div className="dz-ps-bar" role="toolbar" aria-label="Sheet tools">
        {!readOnly && (
          <>
            <PopList icon="presets" label="Presets" text="Presets" items={presetItems} />
            <IconBtn icon="rowAdd" label="Add a row" text="+ Row" onClick={rowOps.add} />
            <IconBtn icon="rowDup" label="Duplicate row" disabled={active.r < 0} why="Pick a row first" onClick={rowOps.dup} />
            <IconBtn icon="trash" label="Remove the selected row" text={'\u2212 Row'} disabled={active.r < 0 || nR <= range.r1 - range.r0 + 1} why={active.r < 0 ? 'Pick a row first' : 'Keep one row'} onClick={rowOps.del} />
            <PopList icon="colAdd" label="More" text="More" items={moreItems} />
          </>
        )}
      </div>

      {!readOnly && colRef?.k === 'prop' && !model.rows.some(r => typeof r.props?.[colRef.name] === 'string') && <FillFrom key={colRef.name} model={model} col={colRef.name} onFill={(next, msg) => apply(next, msg)} />}
      {!readOnly && model.columns.filter(c => numberProps(def).includes(c) && model.rows.some(r => typeof r.props?.[c] === 'number')).map(c => <TotalOffer key={c} def={def} prop={c} />)}

      <div className="dz-ps-foot">
        {decks && count}
        {set.scope === 'player' || !readOnly ? (
          <label className="dz-check dz-ps-per" title="Each player gets their own set">
            <input type="checkbox" checked={set.scope === 'player'} disabled={readOnly} aria-describedby={[perHelp.id, note ? 'dz-ps-note' : undefined].filter(Boolean).join(' ') || undefined}
              onChange={e => update(d => settlePlacing(withSeatColour(setPerPlayer(d, set.id, e.target.checked), set.id), set.id))} /> Each player
          </label>
        ) : null}
        {perHelp.node}
        {!decks && count}
        <label className="dz-ps-ctl-name" htmlFor="dz-ps-zone" title="Where the pieces start">in</label>
        {startHelp.node}
        <select id="dz-ps-zone" className="dz-ps-sel" aria-describedby={startHelp.id} value={placed ? `on:${placed.id}` : set.zone} disabled={readOnly}
          onChange={e => {
            const v = e.target.value
            if (!v.startsWith('on:')) { update(d => startInPlace(d, set.id, v)); return }
            update(d => { const x = startOns(d, set.id).find(o => o.board === v.slice(3)); const r = x ? startOn(d, x) : null; return r && !('error' in r) ? r.def : d })
          }}>
          {!zones.some(z => z.id === set.zone) && <option value={set.zone}>{set.zone || '\u2014'}</option>}
          {zones.map(z => <option key={z.id} value={z.id}>{z.label || z.id}{z.scope === 'player' ? ' (each player)' : ''}</option>)}
          {onBoards.map(b => <option key={b.id} value={`on:${b.id}`}>{b.label || b.id}, first space</option>)}
        </select>
        {note && <span id="dz-ps-note" className="dz-ps-note" role="status">{note}</span>}
      </div>

      <div className="dz-ps-scroll" role="region" aria-label={`Sheet of ${set.id}`}>
        <SheetGrid
          label={`${set.id}: one row per piece`}
          unnamed={set.id.charAt(0).toUpperCase() + set.id.slice(1)}
          model={model} refs={refs} readOnly={readOnly} nameCols={namingColumns(model, shown)}
          sel={selection} setSel={setSel} edit={edit} setEdit={setEdit}
          onCommit={onCommit} onClear={clearSelected} onFill={fill} onPaste={pasteCells} onCopy={copyCells}
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      {warn && <p className="dz-ps-note" role="alert">{warn}</p>}
      {guard && (() => {
        const uses = guard.dropped.flatMap(c => usesOfColumn(becomes(guard.next, guard.after), c))
        const n = uniqueUses(uses).length
        const pieces = (m: SheetModel): number => m.rows.reduce((a, r) => a + (r.count ?? m.count), 0)
        return (
          <Dialog title={`Replaces ${pieces(model)} ${set.id} with ${pieces(guard.next)}`} onClose={() => setGuard(null)} initialFocusSelector="[data-initial]">
            <p>{guard.dropped.join(', ')} {guard.dropped.length === 1 ? 'goes' : 'go'}; {n} rule{n === 1 ? '' : 's'} read{n === 1 ? 's' : ''} {guard.dropped.length === 1 ? 'it' : 'them'}:</p>
            <UseList def={def} uses={uses} onPick={u => { setGuard(null); ws.select(u.thing, u.path) }} />
            <div className="dz-actions">
              <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setGuard(null)}>Cancel</button>
              <button type="button" className="btn btn-danger dz-tap" onClick={() => { const g = guard; setGuard(null); apply(g.next, g.msg, g.after); setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } }) }}>Replace</button>
            </div>
          </Dialog>
        )
      })()}
      {pasteOpen && (
        <PasteBox existing={model.columns} onClose={() => setPasteOpen(false)} onApply={(matrix, header, replace) => {
          const res = pasteTable(cur.current, matrix, header, replace)
          setPasteOpen(false)
          // Columns that went away must not stay in the face: show the pasted ones instead.
          const gone = (d: GameDefinition): GameDefinition => {
            const cols = res.model.columns
            const label = readLabel(d, set.id)
            const colour = readColour(d, set.id)
            let nd = d
            if (label.kind === 'cols' && label.cols.some(c => !cols.includes(c))) {
              const keep = label.cols.filter(c => cols.includes(c))
              const show = keep.length > 0 ? keep : cols.slice(0, 2)
              nd = writeLabel(nd, set.id, show, show.filter(c => isSuitColumn(c, res.model.rows.map(r => r.props?.[c]))))
            }
            if (colour.kind === 'by' && !cols.includes(colour.col)) nd = writeColour(nd, set.id, undefined)
            return nd
          }
          if (applyGuarded(res.model, `${replace ? 'Replaced with' : 'Added'} ${res.rows} rows`, gone)) {
            setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } })
            ws.announce(`${res.rows} rows pasted`)
          }
        }} />
      )}
    </div>
  )
}
