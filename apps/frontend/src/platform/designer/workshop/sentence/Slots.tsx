// The small controls inside a sentence: a typed menu, a stepper, a row of value chips, a text box. Each is a plain labelled control.
import { KeyboardEvent, ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WorkshopContext } from '../ctx'
import { makeHere } from '../commands'
import { H, MENU_CAP, OTHER_ID, SlotItem, matchItems } from './slotTypes'

const escapeRe = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A line of a sentence with the names of the move's picks set as chips: the same words and style as the pick's own header. */
export function Said({ text, names }: { text: string; names: string[] }) {
  const ns = [...new Set(names.filter(n => n !== ''))].sort((a, b) => b.length - a.length)
  if (ns.length === 0) return <>{text}</>
  const parts = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${ns.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'u'))
  return <>{parts.map((t, i) => (i % 2 === 1 ? <span key={i} className="dz-ru-pick-name">{t}</span> : t))}</>
}

let openAt = 0
/** The next value menu that appears (within a moment) opens itself: a condition was just added and needs its value. */
export function openNextValueMenu(): void { openAt = Date.now() + 1500 }
function takeOpenRequest(): boolean { if (openAt > Date.now()) { openAt = 0; return true } return false }

/** A text or number box that saves when you leave it, press Enter, or pause. */
export function DraftInput({ value, onCommit, label, type = 'text', disabled, className }: { value: string; onCommit: (v: string) => void; label: string; type?: 'text' | 'number'; disabled?: boolean; className?: string }) {
  const [draft, setDraft] = useState(value)
  const timer = useRef<number | undefined>(undefined)
  const last = useRef(value)
  useEffect(() => { setDraft(value); last.current = value }, [value])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const commit = (v: string): void => {
    window.clearTimeout(timer.current)
    if (v === last.current || (type === 'number' && v.trim() === '')) return
    last.current = v
    onCommit(v)
  }
  return (
    <input
      type={type} inputMode={type === 'number' ? 'numeric' : undefined} aria-label={label} value={draft} disabled={disabled} autoComplete="off" spellCheck={false}
      className={`dz-sl dz-sl-input${type === 'number' ? ' dz-sl-num' : ''}${className ? ` ${className}` : ''}`}
      onChange={e => { setDraft(e.target.value); window.clearTimeout(timer.current); const v = e.target.value; timer.current = window.setTimeout(() => commit(v), 700) }}
      onBlur={e => commit(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(draft) } }}
    />
  )
}

/** A whole number with a button each side. */
export function Stepper({ label, value, onChange, disabled, min }: { label: string; value: number; onChange: (n: number) => void; disabled?: boolean; min?: number }) {
  const set = (n: number): void => onChange(min !== undefined ? Math.max(min, n) : n)
  return (
    <span className="dz-stepper">
      <button type="button" className="dz-x dz-step-btn" aria-label={`${label}: one less`} disabled={disabled || (min !== undefined && value <= min)} onClick={() => set(value - 1)}><span aria-hidden="true">{'\u2212'}</span></button>
      <DraftInput type="number" label={label} value={String(value)} disabled={disabled} onCommit={v => set(Math.trunc(Number(v)))} />
      <button type="button" className="dz-x dz-step-btn" aria-label={`${label}: one more`} disabled={disabled} onClick={() => set(value + 1)}><span aria-hidden="true">+</span></button>
    </span>
  )
}

/** A few values to choose from, side by side. */
export function ValueChips({ label, values, current, onPick, disabled }: { label: string; values: { id: string; label: string }[]; current: string; onPick: (id: string) => void; disabled?: boolean }) {
  // One tab stop; the arrow keys move to and choose the next value, as a radio group does.
  const stop = values.some(v => v.id === current) ? current : values[0]?.id
  const arrow = (e: KeyboardEvent<HTMLSpanElement>): void => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (step === 0 || disabled || values.length === 0) return
    e.preventDefault()
    const at = values.findIndex(v => v.id === current)
    const next = values[(Math.max(0, at) + step + values.length) % values.length]
    onPick(next.id)
    const radios = e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')
    window.setTimeout(() => radios[values.indexOf(next)]?.focus(), 0)
  }
  return (
    <span className="dz-chips" role="radiogroup" aria-label={label} onKeyDown={arrow}>
      {values.map(v => (
        <button key={v.id} type="button" role="radio" aria-checked={v.id === current} tabIndex={v.id === stop ? 0 : -1} disabled={disabled} className={`dz-chipbtn dz-tap${v.id === current ? ' dz-on' : ''}`} onClick={() => onPick(v.id)}>{v.label}</button>
      ))}
    </span>
  )
}

interface MenuProps {
  /** What the slot is, for a screen reader: "Piece to move". */
  label: string
  /** What the slot says now. */
  text: string
  items: SlotItem[]
  currentId: string | null
  onPick: (item: SlotItem) => void
  /** Offered as the last entry when given: opens the full list. */
  onOther?: () => void
  ro: boolean
  cap?: number
  /** A small arrow beside a stepper or a box, not the whole sentence part. */
  small?: boolean
  /** Open the list as soon as this menu appears, when a condition was just added (see `openNextValueMenu`). */
  openOnAdd?: boolean
}

/**
 * One slot as a short menu: the current choice on a button, a list of at most `cap` entries in groups, a search box
 * when there are more, and "Other…" at the end when the slot has a longer list behind it.
 */
export function TypedMenu({ label, text, items, currentId, onPick, onOther, ro, cap = MENU_CAP, small = false, openOnAdd = false }: MenuProps) {
  const [at, setAt] = useState<DOMRect | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (openOnAdd && !ro && takeOpenRequest() && btn.current) setAt(btn.current.getBoundingClientRect()) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const close = (): void => { setAt(null); window.setTimeout(() => btn.current?.focus(), 0) }
  // "New place…" and the like make the thing here (the same command as the Outline's Add), then put it in the slot. Not offered outside the Workshop.
  const ws = useContext(WorkshopContext)
  const shown = ws && !ws.readOnly ? items : items.filter(i => i.make === undefined)
  const make = (item: SlotItem, name: string): void => {
    setAt(null)
    window.setTimeout(() => btn.current?.focus(), 0)
    const res = item.make && ws ? makeHere(ws.def, item.make, name) : null
    if (!res || !ws) return
    ws.commit(item.label.replace(/\u2026$/, ''), res.cmd)
    onPick({ ...item, node: res.node })
  }
  return (
    <>
      <button ref={btn} type="button" className={`dz-tm${small ? ' dz-tm-small' : ''}`} aria-haspopup="listbox" aria-expanded={at !== null} disabled={ro}
        aria-label={small ? `${label}: change` : `${label}: ${text}`} onClick={e => setAt(e.currentTarget.getBoundingClientRect())}>
        {!small && <span className={`dz-tm-text${items.find(i => i.id === currentId)?.group === H.picks ? ' dz-ru-pick-name' : ''}`}>{text}</span>}
        <span className="dz-tm-caret" aria-hidden="true">{small ? '\u22EF' : '\u25BE'}</span>
      </button>
      {at && (
        <TypedList label={label} items={shown} currentId={currentId} cap={cap} anchor={at} hasOther={onOther !== undefined} onMake={make}
          onPick={it => { setAt(null); window.setTimeout(() => btn.current?.focus(), 0); if (it.id === OTHER_ID) onOther?.(); else onPick(it) }} onClose={close} />
      )}
    </>
  )
}

const OTHER_ITEM: SlotItem = { id: OTHER_ID, label: 'Other\u2026', group: '', rank: 99 }

function TypedList({ label, items, currentId, cap, anchor, hasOther, onPick, onMake, onClose }: { label: string; items: SlotItem[]; currentId: string | null; cap: number; anchor: DOMRect; hasOther: boolean; onPick: (i: SlotItem) => void; onMake: (i: SlotItem, name: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [naming, setNaming] = useState<SlotItem | null>(null)
  const nameBox = useRef<HTMLInputElement>(null)
  useEffect(() => { if (naming) { nameBox.current?.focus(); nameBox.current?.select() } }, [naming])
  const searchable = items.length > cap
  const shown = matchItems(items, q, cap)
  const rows: SlotItem[] = hasOther && q.trim() === '' ? [...shown, OTHER_ITEM] : shown
  const [active, setActive] = useState(() => Math.max(0, rows.findIndex(r => r.id === currentId)))
  const pop = useRef<HTMLSpanElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: anchor.left, top: anchor.bottom + 4 })

  useLayoutEffect(() => {
    const el = pop.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = anchor.bottom + 4
    const top = below + r.height > window.innerHeight - 8 ? Math.max(8, anchor.top - 4 - r.height) : below
    setPos({ left: Math.max(8, Math.min(anchor.left, window.innerWidth - r.width - 8)), top })
  }, [anchor, rows.length])

  const focusOption = (i: number): void => { window.setTimeout(() => pop.current?.querySelectorAll<HTMLElement>('[role="option"]')[i]?.focus(), 0) }
  useEffect(() => { if (searchable) search.current?.focus(); else if (rows.length > 0) focusOption(active); else pop.current?.focus() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setActive(a => Math.min(a, Math.max(0, rows.length - 1))) }, [rows.length])
  useEffect(() => {
    const down = (e: MouseEvent): void => { if (pop.current && !pop.current.contains(e.target as Node)) onClose() }
    const esc = (e: globalThis.KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', esc, true) }
  }, [onClose])

  function onKey(ev: KeyboardEvent): void {
    const n = rows.length
    const inSearch = ev.target === search.current
    const go = (i: number): void => { ev.preventDefault(); setActive(i); focusOption(i) }
    if (ev.key === 'Tab') { onClose(); return }
    if (ev.key === 'ArrowDown') go(inSearch ? 0 : (active + 1) % Math.max(1, n))
    else if (ev.key === 'ArrowUp') go(inSearch ? 0 : (active - 1 + n) % Math.max(1, n))
    else if (ev.key === 'Home' && !inSearch) go(0)
    else if (ev.key === 'End' && !inSearch) go(n - 1)
    else if (ev.key === 'Enter' && inSearch && rows[0]) { ev.preventDefault(); if (rows[0].make) setNaming(rows[0]); else onPick(rows[0]) }
  }

  const grouped: { name: string; rows: { r: SlotItem; i: number }[] }[] = []
  rows.forEach((r, i) => {
    const g = grouped[grouped.length - 1]
    if (g && g.name === r.group) g.rows.push({ r, i }); else grouped.push({ name: r.group, rows: [{ r, i }] })
  })
  const body: ReactNode[] = grouped.map(g => (
    <span key={g.name} role={g.name ? 'group' : undefined} aria-label={g.name || undefined} className="dz-tm-set">
      {g.name && <span className="dz-tm-group" aria-hidden="true">{g.name}</span>}
      {g.rows.map(({ r, i }) => (
        <button key={r.id} type="button" role="option" aria-selected={r.id === currentId} tabIndex={i === active ? 0 : -1}
          className={`dz-tm-item${r.id === currentId ? ' dz-on' : ''}${r.id === OTHER_ID ? ' dz-tm-other' : ''}`}
          onMouseEnter={() => setActive(i)} onClick={() => (r.make ? setNaming(r) : onPick(r))}>{r.short ?? r.label}{r.detail && <span className="dz-tm-detail"> {'\u00B7'} {r.detail}</span>}</button>
      ))}
    </span>
  ))
  return (
    <span className="dz-tm-layer">
      <span className="dz-tm-scrim" aria-hidden="true" onClick={onClose} />
      <span ref={pop} className="dz-tm-pop" style={pos} tabIndex={-1} onKeyDown={onKey}>
        {naming && naming.make && (
          <span className="dz-tm-naming">
            <input ref={nameBox} type="text" className="dz-sl dz-tm-search" aria-label={`Name of the new ${naming.make.kind === 'value' ? 'value' : naming.make.kind === 'calc' ? 'calculation' : naming.make.kind}`} placeholder="Name" defaultValue={naming.make.start} autoComplete="off" spellCheck={false}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onMake(naming, e.currentTarget.value) } }} />
          </span>
        )}
        {!naming && searchable && <input ref={search} type="search" className="dz-sl dz-tm-search" aria-label={`Find in ${label}`} placeholder="Find" value={q} autoComplete="off" onChange={e => setQ(e.target.value)} />}
        <span role="listbox" aria-label={label} className="dz-tm-list" style={naming ? { display: 'none' } : undefined}>
          {body}
          {rows.length === 0 && <span className="dz-tm-none">Nothing found</span>}
        </span>
        {!naming && searchable && q.trim() === '' && <span className="dz-tm-more">{items.length - shown.length} more: type to find</span>}
      </span>
    </span>
  )
}
