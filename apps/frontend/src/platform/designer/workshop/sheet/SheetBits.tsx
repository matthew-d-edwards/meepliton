// Small parts of the piece sheet: toolbar icons, a pop-over list for buttons that open choices, and the paste box.
import { KeyboardEvent, ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Dialog } from '../../ui'
import { looksLikeHeader, parseTsv } from './paste'

const PATHS = {
  rowAdd: 'M3 6h18M3 11h12M18 14v6M15 17h6',
  rowDup: 'M8 8h12v12H8zM4 16V4h12',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  rename: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  fill: 'M12 4v12M6 11l6 6 6-6M5 21h14',
  colDel: 'M6 6l12 12M18 6L6 18',
  paste: 'M9 4h6v3H9zM6 5H5v16h14V5h-1M9 13h6M9 17h6',
  presets: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  colAdd: 'M4 4h6v16H4zM15 8v8M11 12h8',
  look: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.6-.5-2.5S14.5 15 16 15h2a3 3 0 0 0 3-3 9 9 0 0 0-9-9z',
} as const
export type SheetIconName = keyof typeof PATHS

export function SheetIcon({ name }: { name: SheetIconName }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** An icon button: the name is on the button for screen readers and in the tooltip for everyone else. */
export function IconBtn({ icon, label, onClick, disabled, why, text }: { icon: SheetIconName; label: string; onClick: () => void; disabled?: boolean; /** Why it is off, in a few words. */ why?: string; text?: string }) {
  const off = disabled && why ? why : undefined
  return (
    <button type="button" className="dz-ps-btn" aria-label={off ? `${label} (${off})` : label} title={off ?? label} disabled={disabled} onClick={onClick}>
      {text ? <span className="dz-ps-btn-text">{text}</span> : <SheetIcon name={icon} />}
    </button>
  )
}

/** `ask`: choosing it opens its own few fields in the same box (given a way to close it) instead of acting at once. */
export interface MenuItem { id: string; label: string; onSelect: () => void; disabled?: boolean; ask?: (done: () => void) => ReactNode }

/** The name of a new column, asked before the column exists. Says why when the name cannot be used. */
export function ColumnName({ onAdd }: { onAdd: (name: string) => string }) {
  const [name, setName] = useState('')
  const [bad, setBad] = useState('')
  return (
    <form className="dz-ps-ask" aria-label="New column" onSubmit={e => { e.preventDefault(); setBad(onAdd(name)) }}>
      <label className="dz-ps-many"><span>Name</span><input type="text" value={name} placeholder="Name" aria-label="Column name" onChange={e => { setName(e.target.value); setBad('') }} /></label>
      {bad && <span className="dz-ps-note" role="alert">{bad}</span>}
      <button type="submit" className="btn btn-primary btn-sm dz-tap" disabled={name.trim() === ''}>Add</button>
    </form>
  )
}

/** A button that opens a short list of choices. Arrow keys move, Escape closes and gives focus back. */
export function PopList({ icon, label, text, items, disabled }: { icon: SheetIconName; label: string; text?: string; items: MenuItem[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState<MenuItem | null>(null)
  const close = (): void => { setOpen(false); setAsking(null); btn.current?.focus() }
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const id = useId()
  // A list opened near the bottom of its panel opens upward when there is more room there, and is scrolled into view either way.
  const [up, setUp] = useState(false)
  useLayoutEffect(() => {
    if (!open || !box.current) { setUp(false); return }
    const r = box.current.getBoundingClientRect()
    const b = btn.current?.getBoundingClientRect()
    const below = window.innerHeight - (b?.bottom ?? r.top)
    const above = b?.top ?? 0
    setUp(r.bottom > window.innerHeight - 8 && above > below)
  }, [open, asking])
  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true })
    box.current?.scrollIntoView?.({ block: 'nearest' })
    const away = (e: MouseEvent): void => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) { setOpen(false); setAsking(null) } }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open, asking])
  const key = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const all = Array.from(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])
    const at = all.indexOf(document.activeElement as HTMLElement)
    e.preventDefault()
    all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
  }
  return (
    <div className="dz-ps-pop">
      <button ref={btn} type="button" className="dz-ps-btn" aria-haspopup="true" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label} title={label} disabled={disabled} onClick={() => { setOpen(o => !o); setAsking(null) }}>
        {text ? <span className="dz-ps-btn-text">{text}</span> : <SheetIcon name={icon} />}<span aria-hidden="true" className="dz-ps-caret">{'\u25BE'}</span>
      </button>
      {open && (
        <div ref={box} id={id} className="dz-ps-poplist" data-up={up || undefined} role="group" aria-label={label} onKeyDown={key}>
          {asking?.ask ? asking.ask(close) : items.map(it => (
            <button key={it.id} type="button" className="dz-ps-popitem" disabled={it.disabled} onClick={() => { if (it.ask) setAsking(it); else { close(); it.onSelect() } }}>{it.label}{it.ask ? ' \u2026' : ''}</button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Paste rows copied from a spreadsheet. */
export function PasteBox({ existing, onClose, onApply }: { existing: string[]; onClose: () => void; onApply: (matrix: string[][], header: boolean, replace: boolean) => void }) {
  const [text, setText] = useState('')
  const matrix = parseTsv(text)
  const [header, setHeader] = useState<boolean | null>(null)
  const useHeader = header ?? looksLikeHeader(matrix)
  const cols = Math.max(0, ...matrix.map(r => r.length))
  const rows = Math.max(0, matrix.length - (useHeader ? 1 : 0))
  const names = useHeader ? (matrix[0] ?? []).map(x => x.trim()).filter(Boolean) : []
  // "Replace rows" with a header row swaps the columns for the pasted ones.
  const dropped = useHeader && rows > 0 ? existing.filter(c => !names.some(n => n.toLowerCase() === c.toLowerCase())) : []
  return (
    <Dialog title="Paste from a spreadsheet" onClose={onClose}>
      <label className="dz-label" htmlFor="dz-ps-paste">Cells</label>
      <textarea id="dz-ps-paste" className="dz-ps-paste" rows={8} value={text} spellCheck={false} onChange={e => setText(e.target.value)} />
      <label className="dz-check"><input type="checkbox" checked={useHeader} onChange={e => setHeader(e.target.checked)} /> First row is the column names</label>
      <p className="dz-count" role="status" aria-live="polite">{rows} rows {'\u00D7'} {cols} columns{names.length > 0 && `: ${names.join(', ')}`}</p>
      {dropped.length > 0 && <p className="dz-count" role="status">Replace drops {dropped.join(', ')}</p>}
      <div className="dz-actions">
        <button type="button" className="btn btn-primary dz-tap" disabled={rows === 0} onClick={() => onApply(matrix, useHeader, true)}>Replace rows</button>
        <button type="button" className="btn btn-secondary dz-tap" disabled={rows === 0} onClick={() => onApply(matrix, useHeader, false)}>Add rows</button>
        <button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  )
}
