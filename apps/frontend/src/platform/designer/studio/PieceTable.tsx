// The pieces of one kind: a row for each piece, a typed column for each property. Cells copied from a spreadsheet can be pasted.
import { useState } from 'react'
import { parseTsv } from '../workshop/sheet/paste'
import { columns, pasteRows, rename, rowsOf, setRows, type Column, type Def, type Target } from './model/objects'
import { NumberInput } from './Pick'
import { TypeSelect } from './PropertyForm'
import { ValuesEditor } from './ValuesEditor'

interface Props { def: Def; kind: string; commit: (label: string, next: Def) => void; onRemove: (target: Target) => void; onUsed: (uses: string[]) => void }

export function PieceTable({ def, kind, commit, onRemove, onUsed }: Props) {
  const cols = columns(def, kind)
  const rows = rowsOf(def, kind)
  const [pasting, setPasting] = useState<string | null>(null)
  const set = (next: Record<string, unknown>[]) => commit('Pieces', setRows(def, { kind, rows: next }))
  const setCell = (r: number, id: string, v: unknown) => set(rows.map((row, i) => (i === r ? { ...row, [id]: v } : row)))
  const paste = (text: string, row: number, col: number) => commit('Paste', pasteRows(def, { kind, cells: parseTsv(text), row, col }))

  function editor(c: Column, r: number) {
    const value = rows[r]![c.id]
    const label = `${c.name}, row ${r + 1}`
    if (c.type === 'number') return <NumberInput label={label} value={Number(value) || 0} onCommit={n => setCell(r, c.id, n)} />
    if (c.type === 'yesno') return <input type="checkbox" aria-label={label} checked={value === true} onChange={e => setCell(r, c.id, e.target.checked)} />
    if (c.type === 'list')
      return (
        <select aria-label={label} value={String(value ?? '')} onChange={e => setCell(r, c.id, e.target.value)}>
          {c.values?.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
      )
    return <input type="text" aria-label={label} value={String(value ?? '')} onChange={e => setCell(r, c.id, e.target.value)} />
  }

  if (cols.length === 0) return null
  return (
    <>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col" className="st-line-no">#</th>
              {cols.map(c => (
                <th scope="col" key={c.id} data-type={c.type}>
                  <span className="st-th">
                    <input type="text" className="st-name" aria-label={`Name of property ${c.name}`} value={c.name}
                      onChange={e => commit('Rename', rename(def, { target: { on: 'column', kind, id: c.id }, name: e.target.value }))} />
                    <button type="button" className="st-icon" aria-label={`Delete property ${c.name}`} onClick={() => onRemove({ on: 'column', kind, id: c.id })}>×</button>
                  </span>
                  <TypeSelect def={def} target={{ on: 'column', kind, id: c.id }} name={c.name} type={c.type} commit={commit} onUsed={onUsed} />
                  {c.type === 'list' && <ValuesEditor def={def} target={{ on: 'column', kind, id: c.id }} name={c.name} commit={commit} onUsed={onUsed} />}
                </th>
              ))}
              <th><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((_, r) => (
              <tr key={r}>
                <th scope="row" className="st-line-no">{r + 1}</th>
                {cols.map((c, n) => (
                  <td key={c.id} data-type={c.type} onPaste={e => {
                    const text = e.clipboardData.getData('text/plain')
                    if (!/[\t\n]/.test(text.trim())) return
                    e.preventDefault()
                    paste(text, r, n)
                  }}>{editor(c, r)}</td>
                ))}
                <td><button type="button" className="st-icon" aria-label={`Delete row ${r + 1}`} onClick={() => set(rows.filter((__, i) => i !== r))}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="st-row">
        <button type="button" className="st-quiet" onClick={() => set([...rows, {}])}>+ Row</button>
        <button type="button" className="st-quiet" aria-expanded={pasting !== null} onClick={() => setPasting(pasting === null ? '' : null)}>Paste rows</button>
        <span className="st-type">{rows.length} {rows.length === 1 ? 'piece' : 'pieces'}</span>
      </div>
      {pasting !== null && (
        <form className="st-form" onSubmit={e => { e.preventDefault(); paste(pasting, rows.length, 0); setPasting(null) }}>
          <label>Cells from a spreadsheet<textarea rows={6} autoFocus value={pasting} onChange={e => setPasting(e.target.value)} /></label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!pasting.trim()}>Add rows</button>
        </form>
      )}
    </>
  )
}

