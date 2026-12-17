import { useEffect, useMemo, useState } from 'react'
import type { AssetRef, GameDefinition } from '../../../../engine/types'
import { Dialog } from '../../ui'
import { GameImage } from '../../../../games/custom/components/GameImage'
import { useWorkshop } from '../ctx'
import type { Cmd } from '../commands'
import { cellCount, cellName, describeImageExpr, getSlot, identityOf, imageCell, literalOf, mappingExpr, writeSlot } from './artModel'
import type { MapMode, Scalar } from './artModel'
import './art.css'

function moved<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= list.length) return list
  const n = [...list]
  ;[n[i], n[j]] = [n[j], n[i]]
  return n
}

/** "Use this sheet for...": show which picture each piece gets, and let the designer see it and fix it. */
export function SheetUseDialog({ pieceId, sheetName, onClose }: { pieceId?: string; sheetName?: string; onClose: () => void }) {
  const ws = useWorkshop()
  const def = ws.def
  const sheets = (def.assets ?? []).filter(a => a.sheet)
  const [piece, setPiece] = useState(pieceId && def.components.some(c => c.id === pieceId) ? pieceId : def.components[0]?.id ?? '')
  const [sheetId, setSheetId] = useState(sheetName && sheets.some(s => s.name === sheetName) ? sheetName : sheets[0]?.name ?? '')
  const set = def.components.find(c => c.id === piece)
  const asset: AssetRef | undefined = sheets.find(s => s.name === sheetId)
  const sheet = asset?.sheet
  const id = useMemo(() => (set ? identityOf(set) : null), [set])
  const total = sheet ? cellCount(sheet) : 0

  const [mode, setMode] = useState<MapMode>('order')
  const [offset, setOffset] = useState(0)
  const [rowProp, setRowProp] = useState<string | null>(null)
  const [colProp, setColProp] = useState<string | null>(null)
  const [orders, setOrders] = useState<Record<string, Scalar[]>>({})
  const [manual, setManual] = useState<(number | null)[]>([])
  const [full, setFull] = useState(true)

  // Start sensibly whenever the piece type or the sheet changes.
  useEffect(() => {
    if (!set || !id || !sheet) return
    const ord: Record<string, Scalar[]> = {}
    for (const [k, v] of Object.entries(set.product ?? {})) ord[k] = [...v]
    setOrders(ord)
    setOffset(0)
    if (id.kind === 'product') {
      setMode('property')
      if (id.props.length >= 2) {
        const byRows = id.props.find(p => ord[p].length === sheet.rows)
        const r = byRows ?? id.props[0]
        setRowProp(r); setColProp(id.props.find(p => p !== r) ?? null)
      } else { setRowProp(null); setColProp(id.props[0]) }
    } else { setMode('order'); setRowProp(null); setColProp(null) }
    setManual([])
    setFull(def.view?.card?.face === undefined || literalOf(getSlot(def, 'face', set.id)) !== 'art')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece, sheetId])

  const cells: (number | null)[] = useMemo(() => {
    if (!id || !sheet) return []
    if (mode === 'manual') return id.entries.map((_, i) => (manual[i] !== undefined ? manual[i] : i < total ? i : null))
    if (mode === 'property' && id.kind === 'product') {
      return id.entries.map(e => {
        const ri = rowProp ? (orders[rowProp] ?? []).indexOf(e.props[rowProp]) : -1
        const ci = colProp ? (orders[colProp] ?? []).indexOf(e.props[colProp]) : -1
        const n = rowProp && colProp ? (ri < 0 || ci < 0 ? -1 : ri * sheet.cols + ci) : (rowProp ? ri : ci)
        return n >= 0 && n < total ? n : null
      })
    }
    return id.entries.map((_, i) => (i + offset < total ? i + offset : null))
  }, [id, sheet, mode, manual, offset, rowProp, colProp, orders, total])

  if (!set || !id || !sheet || !asset) {
    return (
      <Dialog title="Use a sheet for a piece" onClose={onClose}>
        <p>{def.components.length === 0 ? 'Add a kind of piece first.' : 'You need a sheet first. In the Art library, choose "This image holds many pictures" on an image.'}</p>
        <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Close</button></div>
      </Dialog>
    )
  }

  const missing = cells.filter(c => c === null).length
  const current = describeImageExpr(def, getSlot(def, 'image', set.id))
  const axisProps = [rowProp, colProp].filter((p): p is string => !!p)

  function pickCell(i: number, v: string): void {
    const base = cells
    setManual(base.map((c, j) => (j === i ? (v === '' ? null : Number(v)) : c)))
    setMode('manual')
  }
  function swap(i: number, d: -1 | 1): void {
    if (i + d < 0 || i + d >= cells.length) return
    const n = [...cells]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    setManual(n)
    setMode('manual')
  }
  function pickMode(m: MapMode): void {
    if (m === 'manual') setManual(cells)
    setMode(m)
  }

  function apply(): void {
    if (!set || !id || !sheet || !asset) return
    const axes = mode === 'property' && id.kind === 'product' ? { rowProp, rows: rowProp ? orders[rowProp] : null, colProp, cols: colProp ? orders[colProp] : null } : undefined
    const expr = mappingExpr(asset.name, sheet, id, cells, axes)
    const setId = set.id
    const cmd: Cmd = d => {
      let next: GameDefinition = writeSlot(d, 'image', setId, expr)
      if (full) next = writeSlot(next, 'face', setId, '"art"')
      return { def: next, select: { kind: 'piece', id: setId }, message: `${setId} now shows a different picture from ${asset.name} for each piece${full ? ', as a full picture' : ''}.` }
    }
    ws.commit(`Use ${asset.name} for ${setId}`, cmd)
    onClose()
  }

  const pieceName = (i: number): string => id.entries[i].label

  return (
    <Dialog title="Use a sheet for a piece" onClose={onClose} wide initialFocusSelector="#dz-su-piece">
      <p className="dz-hint">Choose a piece type and a sheet, then check that every piece shows the right picture. Fix any that are wrong before you apply.</p>
      <div className="dz-su-pickers">
        <div className="dz-field"><label className="dz-label" htmlFor="dz-su-piece">Piece type</label>
          <select id="dz-su-piece" value={piece} onChange={e => setPiece(e.target.value)}>{def.components.map(c => <option key={c.id} value={c.id}>{c.id}</option>)}</select></div>
        <div className="dz-field"><label className="dz-label" htmlFor="dz-su-sheet">Sheet</label>
          <select id="dz-su-sheet" value={sheetId} onChange={e => setSheetId(e.target.value)}>{sheets.map(s => <option key={s.id} value={s.name}>{s.name} ({s.sheet?.cols} {'\u00D7'} {s.sheet?.rows})</option>)}</select></div>
      </div>
      <p className="dz-hint">Now: {current}. This sheet has {total} pictures and {piece} has {id.entries.length} different {id.entries.length === 1 ? 'piece' : 'pieces'}.</p>

      <fieldset className="dz-su-modes">
        <legend className="dz-label">How should pieces get pictures?</legend>
        <label className="dz-check"><input type="radio" name="dz-su-mode" checked={mode === 'order'} onChange={() => pickMode('order')} /> By order: the first piece gets the first picture, and so on</label>
        <label className="dz-check"><input type="radio" name="dz-su-mode" checked={mode === 'property'} disabled={id.kind !== 'product'} onChange={() => pickMode('property')} /> By a property, such as suit and rank{id.kind !== 'product' ? ' (needs a piece type made from properties)' : ''}</label>
        <label className="dz-check"><input type="radio" name="dz-su-mode" checked={mode === 'manual'} onChange={() => pickMode('manual')} /> Choose each one by hand</label>
      </fieldset>

      {mode === 'order' && (
        <div className="dz-field dz-su-narrow"><label className="dz-label" htmlFor="dz-su-offset">The first piece gets picture number</label>
          <input id="dz-su-offset" type="number" min={1} max={total} value={offset + 1} onChange={e => setOffset(Math.max(0, Math.min(total - 1, Math.floor(Number(e.target.value) || 1) - 1)))} /></div>
      )}
      {mode === 'property' && id.kind === 'product' && (
        <div className="dz-su-axes">
          <div className="dz-field"><label className="dz-label" htmlFor="dz-su-row">Each row of the sheet is a different</label>
            <select id="dz-su-row" value={rowProp ?? ''} onChange={e => setRowProp(e.target.value || null)}><option value="">(nothing: one row)</option>{id.props.filter(p => p !== colProp).map(p => <option key={p} value={p}>{p}</option>)}</select></div>
          <div className="dz-field"><label className="dz-label" htmlFor="dz-su-col">Each column is a different</label>
            <select id="dz-su-col" value={colProp ?? ''} onChange={e => setColProp(e.target.value || null)}><option value="">(nothing)</option>{id.props.filter(p => p !== rowProp).map(p => <option key={p} value={p}>{p}</option>)}</select></div>
          {axisProps.map(p => (
            <div key={p} className="dz-su-order">
              <p className="dz-label">{p === rowProp ? `Rows, top to bottom` : `Columns, left to right`} ({p})</p>
              <ol className="dz-su-values">
                {(orders[p] ?? []).map((v, i) => (
                  <li key={String(v)} className="dz-su-value">
                    <button type="button" className="dz-icon-btn dz-tap" aria-label={`Move ${String(v)} earlier`} disabled={i === 0} onClick={() => setOrders(o => ({ ...o, [p]: moved(o[p], i, -1) }))}>{'\u25C0'}</button>
                    <span>{String(v)}</span>
                    <button type="button" className="dz-icon-btn dz-tap" aria-label={`Move ${String(v)} later`} disabled={i === (orders[p] ?? []).length - 1} onClick={() => setOrders(o => ({ ...o, [p]: moved(o[p], i, 1) }))}>{'\u25B6'}</button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {rowProp && (orders[rowProp]?.length ?? 0) > sheet.rows && <p className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B2'} </span>Warning: {rowProp} has {orders[rowProp].length} values but the sheet has {sheet.rows} rows.</p>}
          {colProp && (orders[colProp]?.length ?? 0) > sheet.cols && rowProp && <p className="dz-diag dz-diag-warning"><span aria-hidden="true">{'\u25B2'} </span>Warning: {colProp} has {orders[colProp].length} values but the sheet has {sheet.cols} columns.</p>}
        </div>
      )}

      <section aria-label="Which picture each piece gets">
        <h3 className="dz-art-sub">Which picture each piece gets</h3>
        <p className="dz-hint">Look through them. If a piece has the wrong picture, change its picture, or move pictures earlier or later.</p>
        <ul className="dz-su-grid">
          {id.entries.map((e, i) => {
            const cell = cells[i]
            const ic = cell === null ? null : imageCell(asset, cell)
            return (
              <li key={e.key} className="dz-su-tile" data-piece={e.key}>
                <span className="dz-su-pic">{ic ? <GameImage image={{ id: asset.id, cell: ic }} alt={`Picture ${cell === null ? '' : cellName(sheet, cell)}`} fit="contain" /> : <span className="dz-su-none">No picture</span>}</span>
                <span className="dz-su-name">{pieceName(i)}</span>
                <label className="sr-only" htmlFor={`dz-su-c-${i}`}>Picture for {pieceName(i)}</label>
                <select id={`dz-su-c-${i}`} value={cell ?? ''} onChange={ev => pickCell(i, ev.target.value)}>
                  <option value="">No picture</option>
                  {Array.from({ length: total }, (_, c) => <option key={c} value={c}>{cellName(sheet, c)}</option>)}
                </select>
                <span className="dz-su-move">
                  <button type="button" className="dz-icon-btn dz-tap" aria-label={`Swap ${pieceName(i)} with the previous piece`} disabled={i === 0} onClick={() => swap(i, -1)}>{'\u25C0'}</button>
                  <button type="button" className="dz-icon-btn dz-tap" aria-label={`Swap ${pieceName(i)} with the next piece`} disabled={i === id.entries.length - 1} onClick={() => swap(i, 1)}>{'\u25B6'}</button>
                </span>
              </li>
            )
          })}
        </ul>
        {missing > 0 && <p className="dz-diag dz-diag-warning" role="status"><span aria-hidden="true">{'\u25B2'} </span>Warning: {missing} piece{missing === 1 ? ' has' : 's have'} no picture.</p>}
      </section>

      <label className="dz-check"><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} /> Show the picture as the whole face of the piece</label>
      <div className="dz-actions">
        <button type="button" className="btn btn-primary dz-tap" onClick={apply}>Use these pictures</button>
        <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  )
}
