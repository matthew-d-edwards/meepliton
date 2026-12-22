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
import { setCount } from '../../tabs/PiecesTab'
import { FaceControls } from './FaceControls'
import { isSuitColumn, readColour, withSeatColour, readLabel, writeColour, writeLabel } from './faceModel'
import { parseTsv, toTsv } from './paste'
import { buildPreset, listValues, SHEET_PRESETS } from './presets'
import { SheetGrid, rangeOf } from './SheetGrid'
import type { Edit, Sel } from './SheetGrid'
import { setPerPlayer, startsWrong } from './pieceFlags'
import { placementsOf, settlePlacing, startInPlace, startOn, startOnSoleBoard, startOns } from '../boardEdit/placing'
import { IconBtn, PasteBox, PopList } from './SheetBits'
import type { MenuItem } from './SheetBits'
import type { SheetModel } from './sheetModel'
import {
  addColumn, addRow, cellText, clearCell, columnRefs, fillDown, pasteAt, pasteTable, readSheet, removeColumn, removeRows, renameColumn, setText, writeSheet,
} from './sheetModel'
import './pieceSheet.css'

type Update = (fn: (d: GameDefinition) => GameDefinition) => void

export function PieceSheet({ def, index, update, readOnly }: { def: GameDefinition; index: number; update: Update; readOnly: boolean }) {
  const set = def.components[index]
  const base = useMemo(() => (set ? readSheet(set) : null), [set])
  if (!set || !base) {
    return <p className="dz-ps-off" role="note"><span aria-hidden="true">{'\u2699'}</span> Advanced only</p>
  }
  return <SheetBody key={set.id} def={def} index={index} update={update} readOnly={readOnly} base={base} />
}

function SheetBody({ def, index, update, readOnly, base }: { def: GameDefinition; index: number; update: Update; readOnly: boolean; base: SheetModel }) {
  const ws = useWorkshop()
  const set = def.components[index]
  const [pending, setPending] = useState<string[]>([])
  const [countOn, setCountOn] = useState(false)
  const [sel, setSel] = useState<Sel>({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } })
  const [edit, setEdit] = useState<Edit | null>(null)
  const [status, setStatus] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [many, setMany] = useState(10)
  const [span, setSpan] = useState({ from: 1, to: 10 })
  const [typed, setTyped] = useState('')

  const model: SheetModel = useMemo(() => ({ ...base, columns: [...base.columns, ...pending.filter(c => !base.columns.includes(c))] }), [base, pending])
  const showCount = countOn || base.count !== 1 || base.rows.some(r => r.count !== undefined && r.count !== base.count)
  const refs = useMemo(() => columnRefs(model, showCount), [model, showCount])
  const nR = model.rows.length

  // Edits made in one key press (finish a cell, then add a row) build on each other, so the latest model is kept here.
  const cur = useRef(model)
  cur.current = model

  // Columns that rules read must not go quietly: say which rules, and let the designer cancel.
  const [guard, setGuard] = useState<{ next: SheetModel; msg?: string; after?: (d: GameDefinition) => GameDefinition; dropped: string[] } | null>(null)
  const applyGuarded = (next: SheetModel, msg?: string, after?: (d: GameDefinition) => GameDefinition): boolean => {
    const dropped = cur.current.columns.filter(c => !next.columns.includes(c) && cur.current.rows.some(r => r.props?.[c] !== undefined))
    if (dropped.some(c => usesOfColumn(def, c).length > 0)) { setGuard({ next, msg, after, dropped }); return false }
    apply(next, msg, after)
    return true
  }
  const apply = (next: SheetModel, msg?: string, after?: (d: GameDefinition) => GameDefinition): void => {
    cur.current = next
    setPending(next.columns.filter(c => !next.rows.some(r => r.props?.[c] !== undefined)))
    update(d => {
      const nd = { ...d, components: d.components.map((s, i) => (i === index ? writeSheet(s, next) : s)) }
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
      const next = renameColumn(m, ref.name, text)
      if (!next) { setStatus('That column name is not available.'); return }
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

  const addRowEnd = (): void => { apply(addRow(cur.current), `Row ${cur.current.rows.length + 1} added`) }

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
      else if (colRef?.k === 'count') { setCountOn(false); apply(clearCounts(cur.current), 'Count column hidden') }
    },
  }
  function clearCounts(m: SheetModel): SheetModel {
    return { ...m, count: 1, rows: m.rows.map(r => { const n = { ...r }; delete n.count; return n }) }
  }

  const newColumn = (name: string): void => {
    const m = addColumn(cur.current, name)
    const added = m.columns[m.columns.length - 1]
    apply(m, `Column ${added} added`)
    const c = columnRefs(m, showCount).findIndex(x => x.k === 'prop' && x.name === added)
    setSel({ a: { r: -1, c }, f: { r: -1, c } })
    setEdit({ r: -1, c, draft: added })
  }

  const presetItems: MenuItem[] = SHEET_PRESETS.map(p => ({
    id: p.id,
    label: p.takes === 'count' ? `${p.label} \u00D7${many}` : p.takes === 'range' ? `${p.label} ${span.from} to ${span.to}` : p.takes === 'list' ? `${p.label}: ${typed.trim() || '\u2026'}` : p.label,
    disabled: p.takes === 'list' && listValues(typed).length === 0,
    onSelect: () => {
      const res = buildPreset(p.id, many, { ...span, list: typed })
      const after = res.face
        ? (d: GameDefinition): GameDefinition => {
          const suit = res.face?.shows.filter(c => isSuitColumn(c, res.model.rows.map(r => r.props?.[c]))) ?? []
          let nd = writeLabel(d, set.id, res.face?.shows ?? [], suit)
          nd = writeColour(nd, set.id, res.face?.colourBy)
          return nd
        }
        : undefined
      setCountOn(res.model.count !== 1)
      if (applyGuarded({ ...res.model, columns: res.model.columns }, `${p.label} added`, after)) setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } })
    },
  }))

  const columnItems: MenuItem[] = [
    { id: 'new', label: 'New column', onSelect: () => newColumn('column') },
    { id: 'cost', label: 'Cost', onSelect: () => newColumn('cost') },
    { id: 'colour', label: 'Colour', onSelect: () => newColumn('colour') },
    { id: 'picture', label: 'Picture', onSelect: () => newColumn('picture') },
    { id: 'count', label: showCount ? 'Count (shown)' : 'Count', disabled: showCount, onSelect: () => { setCountOn(true); setStatus('Count column shown') } },
  ]

  const zones = (def.zones ?? []).filter(z => z.scope === (set.scope === 'player' ? 'player' : 'shared') && z.id)
  const onBoards = (def.boards ?? []).filter(b => b.id && !dieSets(def).some(d => d.id === set.id)).filter(b => startOns(def, set.id).some(x => x.board === b.id) || placementsOf(def).some(p => p.piece === set.id && p.board === b.id))
  const placed = onBoards.find(b => placementsOf(def).some(p => p.piece === set.id && p.board === b.id))
  const total = setCount(set)
  const note = startsWrong(def, set)
  const perHelp = useHelp('Each player gets their own set')
  const startHelp = useHelp('Where the pieces start')

  return (
    <div className="dz-ps" data-readonly={readOnly || undefined}>
      <FaceControls def={def} set={set} model={model} row={Math.max(0, active.r)} update={update} readOnly={readOnly} />

      <div className="dz-ps-bar" role="toolbar" aria-label="Sheet tools">
        <span className="dz-count-chip" title={set.scope === 'player' ? 'Pieces each player has' : 'Pieces in this type'} aria-label={set.scope === 'player' ? `${total} pieces each` : `${total} pieces`}>{set.scope === 'player' ? `${total} each` : total}</span>
        {!readOnly && (
          <>
            <PopList icon="presets" label="Presets" text="Presets" items={presetItems}
              extra={
                <>
                  <label className="dz-ps-many">{'\u00D7'}
                    <input type="number" min={1} max={500} value={many} aria-label="How many (dice and tokens)" onChange={e => setMany(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
                  </label>
                  <div className="dz-ps-many">
                    <input type="number" value={span.from} aria-label="Numbers from" onChange={e => setSpan(r => ({ ...r, from: Number(e.target.value) || 0 }))} />
                    {'\u2013'}
                    <input type="number" value={span.to} aria-label="Numbers to" onChange={e => setSpan(r => ({ ...r, to: Number(e.target.value) || 0 }))} />
                  </div>
                  <label className="dz-ps-many">
                    <input type="text" className="dz-ps-list" value={typed} placeholder="a, b, c" aria-label="One of each of these" onChange={e => setTyped(e.target.value)} />
                  </label>
                </>
              } />
            <IconBtn icon="paste" label="Paste from a spreadsheet" onClick={() => setPasteOpen(true)} />
            <PopList icon="colAdd" label="Add a column" items={columnItems} />
            <span className="dz-ps-gap" aria-hidden="true" />
            <IconBtn icon="rowAdd" label="Add a row below" onClick={rowOps.add} />
            <IconBtn icon="rowDup" label="Duplicate row" disabled={active.r < 0} why="Pick a row first" onClick={rowOps.dup} />
            <IconBtn icon="trash" label="Remove row" disabled={active.r < 0 || nR <= range.r1 - range.r0 + 1} why={active.r < 0 ? 'Pick a row first' : 'Keep one row'} onClick={rowOps.del} />
            <span className="dz-ps-gap" aria-hidden="true" />
            <IconBtn icon="rename" label="Rename column" disabled={colRef?.k !== 'prop'} why="Pick a column first" onClick={colOps.rename} />
            <IconBtn icon="fill" label="Fill down (Ctrl+D)" disabled={colRef?.k === 'name'} why="Pick another column" onClick={fill} />
            <IconBtn icon="colDel" label="Remove column" disabled={colRef?.k === 'name' || colRef === undefined} why={colRef === undefined ? 'Pick a column first' : 'Name stays'} onClick={colOps.remove} />
          </>
        )}
      </div>

      <div className="dz-ps-scroll" role="region" aria-label={`Sheet of ${set.id}`}>
        <SheetGrid
          label={`${set.id}: one row per piece`}
          model={model} refs={refs} readOnly={readOnly}
          sel={selection} setSel={setSel} edit={edit} setEdit={setEdit}
          onCommit={onCommit} onClear={clearSelected} onFill={fill} onAddRow={addRowEnd} onPaste={pasteCells} onCopy={copyCells}
        />
      </div>

      <div className="dz-ps-foot">
        <label className="dz-ps-ctl-name" htmlFor="dz-ps-zone" title="Where the pieces start">Starts in</label>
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
        <label className="dz-check dz-ps-per" title="Each player gets their own set">
          <input type="checkbox" checked={set.scope === 'player'} disabled={readOnly} aria-describedby={[perHelp.id, note ? 'dz-ps-note' : undefined].filter(Boolean).join(' ') || undefined}
            onChange={e => update(d => { const n = settlePlacing(withSeatColour(setPerPlayer(d, set.id, e.target.checked), set.id), set.id); return e.target.checked ? startOnSoleBoard(n, set.id) : n })} /> Per player
        </label>
        {perHelp.node}
        {note && <span id="dz-ps-note" className="dz-ps-note" role="status">{note}</span>}
      </div>

      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      {guard && (() => {
        const uses = guard.dropped.flatMap(c => usesOfColumn(def, c))
        const n = uniqueUses(uses).length
        return (
          <Dialog title={`${guard.dropped.join(', ')} ${guard.dropped.length === 1 ? 'is' : 'are'} still used`} onClose={() => setGuard(null)} initialFocusSelector="[data-initial]">
            <p>Used in {n} place{n === 1 ? '' : 's'}.</p>
            <UseList def={def} uses={uses} onPick={u => { setGuard(null); ws.select(u.thing, u.path) }} />
            <div className="dz-actions">
              <button type="button" data-initial className="btn btn-secondary dz-tap" onClick={() => setGuard(null)}>Cancel</button>
              <button type="button" className="btn btn-danger dz-tap" onClick={() => { const g = guard; setGuard(null); apply(g.next, g.msg, g.after); setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } }) }}>Replace anyway</button>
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
