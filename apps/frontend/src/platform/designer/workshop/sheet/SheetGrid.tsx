// The table itself: a keyboard grid (role="grid") with one tab stop, arrows to move, Enter or typing to edit.
// It holds no data: it draws the model it is given and reports what the person did.
import { ClipboardEvent, KeyboardEvent, MouseEvent, useEffect, useRef } from 'react'
import type { ColRef, SheetModel } from './sheetModel'
import { cellText, colLabel, hasExtras, rowName } from './sheetModel'

export interface Pos { r: number; c: number }
export interface Sel { a: Pos; f: Pos }
export interface Edit { r: number; c: number; draft: string }
export interface Range { r0: number; r1: number; c0: number; c1: number }

/** The rectangle a selection covers. A selection that includes the header covers the whole column. */
export function rangeOf(sel: Sel, rows: number): Range {
  const header = sel.a.r < 0 || sel.f.r < 0
  const r0 = header ? 0 : Math.min(sel.a.r, sel.f.r)
  const r1 = header ? Math.max(0, rows - 1) : Math.max(sel.a.r, sel.f.r)
  return { r0, r1, c0: Math.min(sel.a.c, sel.f.c), c1: Math.max(sel.a.c, sel.f.c) }
}

interface Props {
  label: string
  /** What a row with no name is called (the piece type's name), instead of a number. */
  unnamed?: string
  model: SheetModel
  refs: ColRef[]
  readOnly: boolean
  sel: Sel
  setSel: (s: Sel) => void
  edit: Edit | null
  setEdit: (e: Edit | null) => void
  /** Text typed into a cell; row -1 is a column's name. */
  onCommit: (r: number, c: number, text: string) => void
  onClear: () => void
  onFill: () => void
  onAddRow: () => void
  onPaste: (text: string) => void
  onCopy: () => string
  onProblem?: (r: number) => number
}

export function SheetGrid({ label, unnamed, model, refs, readOnly, sel, setSel, edit, setEdit, onCommit, onClear, onFill, onAddRow, onPaste, onCopy, onProblem }: Props) {
  const nR = model.rows.length
  const nC = refs.length
  const table = useRef<HTMLTableElement>(null)
  const editRef = useRef<Edit | null>(edit)
  editRef.current = edit
  const pending = useRef(false)
  const wasActive = useRef(false)
  const range = rangeOf(sel, nR)

  // After a move or the end of an edit, focus goes back to the active cell.
  useEffect(() => {
    if (!pending.current || edit) return
    pending.current = false
    table.current?.querySelector<HTMLElement>(`[data-r="${sel.f.r}"][data-c="${sel.f.c}"]`)?.focus()
  })

  const move = (p: Pos, extend: boolean): void => {
    const r = Math.max(-1, Math.min(nR - 1, p.r))
    const c = Math.max(0, Math.min(nC - 1, p.c))
    pending.current = true
    setSel({ a: extend ? sel.a : { r, c }, f: { r, c } })
  }

  const startEdit = (draft?: string): void => {
    if (readOnly) return
    const { r, c } = sel.f
    const ref = refs[c]
    if (r < 0 && ref.k !== 'prop') return
    const cur = r < 0 ? colLabel(ref) : cellText(model, r, ref)
    setEdit({ r, c, draft: draft ?? cur })
  }

  /** Finish the edit (keeping what was typed). Returns false when nothing was being edited. */
  const finish = (keep: boolean): boolean => {
    const e = editRef.current
    if (!e) return false
    editRef.current = null
    setEdit(null)
    pending.current = true
    if (keep) onCommit(e.r, e.c, e.draft)
    return true
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTableElement>): void => {
    const mod = e.ctrlKey || e.metaKey
    const { r, c } = sel.f
    if (editRef.current) {
      if (e.key === 'Enter') {
        e.preventDefault(); e.stopPropagation()
        const last = r === nR - 1
        finish(true)
        if (r < 0) move({ r: 0, c }, false)
        else if (e.shiftKey) move({ r: r - 1, c }, false)
        else if (last && !readOnly) { onAddRow(); pending.current = true; setSel({ a: { r: r + 1, c }, f: { r: r + 1, c } }) } else move({ r: r + 1, c }, false)
      } else if (e.key === 'Tab') {
        e.preventDefault(); e.stopPropagation()
        finish(true)
        const next = e.shiftKey ? c - 1 : c + 1
        if (next < 0) move({ r: Math.max(-1, r - 1), c: nC - 1 }, false)
        else if (next >= nC) move({ r: r + 1 > nR - 1 ? r : r + 1, c: r + 1 > nR - 1 ? c : 0 }, false)
        else move({ r, c: next }, false)
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation()
        finish(false)
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation()
        finish(true)
        move({ r: r + (e.key === 'ArrowDown' ? 1 : -1), c }, false)
      } else e.stopPropagation()
      return
    }
    const arrow = (dr: number, dc: number): void => {
      e.preventDefault(); e.stopPropagation()
      const jump = mod
      move({ r: jump ? (dr === 0 ? r : dr < 0 ? -1 : nR - 1) : r + dr, c: jump ? (dc === 0 ? c : dc < 0 ? 0 : nC - 1) : c + dc }, e.shiftKey)
    }
    switch (e.key) {
      case 'ArrowUp': return arrow(-1, 0)
      case 'ArrowDown': return arrow(1, 0)
      case 'ArrowLeft': return arrow(0, -1)
      case 'ArrowRight': return arrow(0, 1)
      case 'Home': e.preventDefault(); e.stopPropagation(); return move({ r: mod ? -1 : r, c: 0 }, e.shiftKey)
      case 'End': e.preventDefault(); e.stopPropagation(); return move({ r: mod ? nR - 1 : r, c: nC - 1 }, e.shiftKey)
      case 'PageUp': e.preventDefault(); e.stopPropagation(); return move({ r: r - 10, c }, e.shiftKey)
      case 'PageDown': e.preventDefault(); e.stopPropagation(); return move({ r: r + 10, c }, e.shiftKey)
      case 'Enter': case 'F2': e.preventDefault(); e.stopPropagation(); return startEdit()
      case 'Delete': case 'Backspace':
        if (e.target !== e.currentTarget && !readOnly) { e.preventDefault(); e.stopPropagation(); onClear() }
        return
      case 'Escape':
        if (range.r0 !== range.r1 || range.c0 !== range.c1) { e.preventDefault(); e.stopPropagation(); setSel({ a: sel.f, f: sel.f }) }
        return
      case 'Tab': {
        // One tab stop: Tab moves along the row, and leaves the table from its last cell.
        const next = e.shiftKey ? c - 1 : c + 1
        if (next >= 0 && next < nC) { e.preventDefault(); e.stopPropagation(); move({ r, c: next }, false) }
        else if (next >= nC && r < nR - 1) { e.preventDefault(); e.stopPropagation(); move({ r: r + 1, c: 0 }, false) }
        else if (next < 0 && r >= 0) { e.preventDefault(); e.stopPropagation(); move({ r: r - 1, c: nC - 1 }, false) }
        return
      }
      default:
    }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); e.stopPropagation(); onFill(); return }
    if (!mod && !e.altKey && e.key.length === 1 && !readOnly) { e.preventDefault(); e.stopPropagation(); startEdit(e.key) }
  }

  const onMouseDown = (e: MouseEvent<HTMLTableElement>): void => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-r]')
    if (!cell || (e.target as HTMLElement).tagName === 'INPUT') return
    const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) }
    wasActive.current = !e.shiftKey && p.r === sel.f.r && p.c === sel.f.c && sel.a.r === sel.f.r && sel.a.c === sel.f.c
    if (editRef.current) finish(true)
    setSel({ a: e.shiftKey ? sel.a : p, f: p })
  }
  const onClick = (e: MouseEvent<HTMLTableElement>): void => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    if (wasActive.current && !editRef.current) { wasActive.current = false; startEdit() }
  }

  const handlePaste = (e: ClipboardEvent<HTMLTableElement>): void => {
    if (editRef.current || readOnly) return
    const text = e.clipboardData.getData('text/plain')
    if (text === '') return
    e.preventDefault(); e.stopPropagation()
    onPaste(text)
  }
  const handleCopy = (e: ClipboardEvent<HTMLTableElement>): void => {
    if (editRef.current) return
    e.preventDefault()
    e.clipboardData.setData('text/plain', onCopy())
  }

  const inRange = (r: number, c: number): boolean => (r < 0 ? sel.f.r < 0 && c >= range.c0 && c <= range.c1 : r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1)

  const input = (e: Edit, name: string): JSX.Element => (
    <input
      className="dz-ps-input"
      aria-label={name}
      value={e.draft}
      autoComplete="off"
      spellCheck={false}
      inputMode={refs[e.c]?.k === 'count' ? 'numeric' : undefined}
      onChange={ev => setEdit({ ...e, draft: ev.target.value })}
      onBlur={() => { finish(true) }}
      ref={el => { if (el && el.dataset.f !== '1') { el.dataset.f = '1'; el.focus(); el.setSelectionRange(el.value.length, el.value.length) } }}
    />
  )

  return (
    <table
      ref={table}
      role="grid"
      aria-label={label}
      aria-rowcount={nR + 1}
      aria-colcount={nC}
      aria-multiselectable="true"
      className="dz-ps-grid"
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
      onClick={onClick}
      onFocus={e => {
        const cell = e.target as HTMLElement
        if (cell.dataset.r === undefined) return
        const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) }
        if (p.r !== sel.f.r || p.c !== sel.f.c) setSel({ a: p, f: p })
      }}
      onPaste={handlePaste}
      onCopy={handleCopy}
    >
      <thead>
        <tr role="row" aria-rowindex={1}>
          {refs.map((ref, c) => {
            const active = sel.f.r === -1 && sel.f.c === c
            const editing = edit?.r === -1 && edit.c === c
            return (
              <th key={ref.k === 'prop' ? `p:${ref.name}` : ref.k} role="columnheader" scope="col" aria-colindex={c + 1}
                className={`dz-ps-h${ref.k === 'name' ? ' dz-ps-first' : ''}${active ? ' dz-ps-on' : ''}${inRange(-1, c) ? ' dz-ps-in' : ''}`}
                data-r={-1} data-c={c} tabIndex={active ? 0 : -1} aria-selected={inRange(-1, c)}
                aria-label={ref.k === 'count' ? 'count' : undefined}
                title={ref.k === 'name' ? 'Name' : ref.k === 'count' ? 'How many of each' : colLabel(ref)}>
                {editing && edit ? input(edit, `Column name, was ${colLabel(ref)}`) : ref.k === 'count' ? <span aria-hidden="true">{'\u00D7'}</span> : <span className="dz-ps-hname">{colLabel(ref)}</span>}
              </th>
            )
          })}
        </tr>
      </thead>
      <tbody>
        {model.rows.map((row, r) => (
          <tr key={r} role="row" aria-rowindex={r + 2} className={hasExtras(row) ? 'dz-ps-extra' : undefined}>
            {refs.map((ref, c) => {
              const active = sel.f.r === r && sel.f.c === c
              const editing = edit?.r === r && edit.c === c
              const text = cellText(model, r, ref)
              const common = {
                'data-r': r, 'data-c': c, tabIndex: active ? 0 : -1, 'aria-colindex': c + 1,
                'aria-selected': inRange(r, c),
                className: `${c === 0 ? 'dz-ps-first ' : ''}${active ? 'dz-ps-on ' : ''}${inRange(r, c) ? 'dz-ps-in' : ''}`,
              }
              const problems = c === 0 && onProblem ? onProblem(r) : 0
              const content = editing && edit
                ? input(edit, `${colLabel(ref)}, row ${r + 1}`)
                : ref.k === 'name' && text === '' ? <span className="dz-ps-auto">{rowName(model, r) || (unnamed ? (model.rows.length > 1 ? `${unnamed} ${r + 1}` : unnamed) : `#${r + 1}`)}</span> : text
              return c === 0
                ? <th key="name" role="rowheader" scope="row" {...common}>{content}{hasExtras(row) && <span className="dz-ps-dot" title="Has its own rules (in Advanced)"><span aria-hidden="true"> {'\u2022'}</span><span className="sr-only">, has its own rules</span></span>}{problems > 0 && <span className="dz-ps-bad"><span aria-hidden="true"> {'\u25B2'}</span><span className="sr-only">{`, ${problems} problem${problems === 1 ? '' : 's'}`}</span></span>}</th>
                : <td key={ref.k === 'prop' ? `p:${ref.name}` : ref.k} role="gridcell" {...common}>{content}</td>
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
