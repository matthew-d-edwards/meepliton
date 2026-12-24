// The properties of the game, a player or a kind of piece: one set of controls for a property, whatever it is on. The
// game and players list theirs down a table; a kind of piece has them across the top of its grid, with a row for each piece.
import { useState, type ReactNode } from 'react'
import { parseTsv } from '../workshop/sheet/paste'
import { addProperty, pasteRows, properties, rename, rowsOf, setRows, updateProperty, type Def, type ObjRef, type Prop, type Target } from './model/objects'
import { PropertyForm, StartInput, TypeSelect } from './PropertyForm'

interface Props {
  def: Def
  object: Exclude<ObjRef, { on: 'place' }>
  commit: (label: string, next: Def, coalesce?: boolean) => void
  onRemove: (target: Target) => void
  onUsed: (uses: string[]) => void
  /** "When it changes", of a property of the game or a player. */
  onWhen: (prop: string) => void
}

export function Properties({ def, object, commit, onRemove, onUsed, onWhen }: Props) {
  const kind = object.on === 'piece' ? object.id : undefined
  const all = properties(def, object)
  const target = (p: Prop) => ({ on: 'property' as const, id: p.id, ...(kind === undefined ? {} : { kind }) })
  // A property of a piece is "property Cost": its values are what the rows call Cost.
  const called = (p: Prop) => (kind === undefined ? p.name : `property ${p.name}`)
  const name = (p: Prop) => (
    <input type="text" className={kind && 'st-name'} aria-label={`Name of ${called(p)}`} value={p.name}
      onChange={e => commit('Rename', rename(def, { target: target(p), name: e.target.value }), kind === undefined)} />
  )
  const type = (p: Prop) => <TypeSelect def={def} target={target(p)} name={p.name} type={p.type} commit={commit} onUsed={onUsed} />
  const remove = (p: Prop) => <button type="button" className="st-icon" aria-label={`Delete ${called(p)}`} onClick={() => onRemove(target(p))}>×</button>
  return (
    <>
      {kind !== undefined ? (
        <Grid def={def} kind={kind} props={all.filter(p => p.fixed)} commit={commit} head={p => <><span className="st-th">{name(p)}{remove(p)}</span>{type(p)}</>} />
      ) : all.length > 0 && (
        <table className="st-table st-props">
          <thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Starts at</th><th scope="col">On the table</th><th><span className="sr-only">Delete</span></th></tr></thead>
          <tbody>
            {all.map(p => (
              <tr key={p.id}>
                <td>
                  {name(p)}
                  <button type="button" className="st-link st-when" aria-label={`When ${p.name} changes`} onClick={() => onWhen(p.id)}>when it changes</button>
                </td>
                <td>{type(p)}</td>
                <td><StartInput label={`${p.name} starts at`} type={p.type} values={p.values} value={p.start} onChange={start => commit('Start', updateProperty(def, { ...target(p), start }), true)} /></td>
                <td><input type="checkbox" aria-label={`Show ${p.name} on the table`} checked={p.show} onChange={e => commit('Show', updateProperty(def, { ...target(p), show: e.target.checked }))} /></td>
                <td>{remove(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <PropertyForm label="New property" withStart={kind === undefined}
        onAdd={p => commit('Add property', addProperty(def, { ...(object.on === 'piece' ? { kind: object.id } : { on: object.on }), ...p }))} />
    </>
  )
}

interface GridProps { def: Def; kind: string; props: Prop[]; commit: Props['commit']; head: (p: Prop) => ReactNode }

/** The pieces of one kind: a row for each piece, a column for each property. Cells copied from a spreadsheet can be pasted. */
function Grid({ def, kind, props, commit, head }: GridProps) {
  const rows = rowsOf(def, kind)
  const [pasting, setPasting] = useState<string | null>(null)
  const set = (next: Record<string, unknown>[]) => commit('Pieces', setRows(def, { kind, rows: next }))
  const setCell = (r: number, id: string, v: unknown) => set(rows.map((row, i) => (i === r ? { ...row, [id]: v } : row)))
  const paste = (text: string, row: number, col: number) => commit('Paste', pasteRows(def, { kind, cells: parseTsv(text), row, col }))

  if (props.length === 0) return null
  return (
    <>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th scope="col" className="st-line-no">#</th>
              {props.map(c => <th scope="col" key={c.id} data-type={c.type}>{head(c)}</th>)}
              <th><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((_, r) => (
              <tr key={r}>
                <th scope="row" className="st-line-no">{r + 1}</th>
                {props.map((c, n) => (
                  <td key={c.id} data-type={c.type} onPaste={e => {
                    const text = e.clipboardData.getData('text/plain')
                    if (!/[\t\n]/.test(text.trim())) return
                    e.preventDefault()
                    paste(text, r, n)
                  }}><StartInput label={`${c.name}, row ${r + 1}`} type={c.type} values={c.values} value={rows[r]![c.id]} onChange={v => setCell(r, c.id, v)} /></td>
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
