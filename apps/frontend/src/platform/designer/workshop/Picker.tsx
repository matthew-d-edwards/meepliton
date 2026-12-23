// The one list every rules menu opens: Add step, Add condition, When, a thing's "+", and every slot of a sentence.
// Find is always there and always has focus; arrows move through the rows (aria-activedescendant), Enter picks or opens, Escape goes back and
// then closes, and focus returns to what opened it. What goes in the rows is pickerModel.ts.
import { KeyboardEvent, ReactNode, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { WorkshopContext } from './ctx'
import { makeHere } from './commands'
import { LEVEL_MAX, PickNode, PickRow, findRows, flatRows, fromSlotItems, levelRows, typedNumber } from './pickerModel'
import type { SlotItem } from './sentence/slotTypes'
import { H } from './sentence/slotTypes'
import { takeOpenRequest } from './sentence/Slots'
import './picker.css'

export interface Anchor { x: number; y: number }
interface Level<T> { title: string; nodes: PickNode<T>[]; flat: boolean }

const ROW_PX = 44

/** The list. Rendered only while open; whatever opened it gets focus back when it goes. */
export function Picker<T>({ title, nodes, currentId = null, at, onPick, onClose, typed, startQuery = '' }: {
  title: string
  nodes: PickNode<T>[]
  currentId?: string | null
  at: Anchor
  onPick: (node: PickNode<T>, name?: string) => void
  onClose: () => void
  /** What a typed word can mean as a row of its own (a number typed on a number slot: "Use 7"). */
  typed?: (query: string) => PickNode<T> | null
  /** Find starts with this typed in (a verb that was just made possible). */
  startQuery?: string
}) {
  const uid = useId()
  const [trail, setTrail] = useState<Level<T>[]>([])
  const [q, setQ] = useState(startQuery)
  const [active, setActive] = useState(0)
  const [naming, setNaming] = useState<PickNode<T> | null>(null)
  const pop = useRef<HTMLDivElement>(null)
  const find = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [pos, setPos] = useState<Anchor>(at)
  const level: Level<T> = trail.length > 0 ? trail[trail.length - 1] : { title, nodes, flat: false }
  const query = q.trim()
  const rows = useMemo<PickRow<T>[]>(() => {
    if (query === '') return level.flat ? flatRows(level.nodes) : levelRows(level.nodes, trail.length === 0)
    const own = typed?.(query)
    return [...(own ? flatRows([own]) : []), ...findRows(nodes, query)].slice(0, LEVEL_MAX)
  }, [nodes, query, level, trail.length, typed])

  // Focus returns to the opener when the list goes, however it went.
  useEffect(() => {
    const a = document.activeElement as HTMLElement | null
    if (!a?.closest('.dz-pk')) opener.current = a
    // (Not while a list is still up: React's development double-mount closes and reopens this one at once.)
    return () => {
      window.setTimeout(() => {
        if (document.querySelector('.dz-pk')) return
        // A dialog the pick opened keeps the focus: never pull it back behind a modal.
        const dialogs = document.querySelectorAll('.dz-dialog')
        const top = dialogs[dialogs.length - 1]
        if (!top || top.contains(opener.current)) opener.current?.focus?.()
      }, 0)
    }
  }, [])
  useEffect(() => { find.current?.focus() }, [trail.length, naming])
  useEffect(() => { setActive(Math.max(0, rows.findIndex(r => r.node?.id === currentId))) }, [rows, currentId])
  useEffect(() => {
    const down = (e: MouseEvent): void => { if (pop.current && !pop.current.contains(e.target as Node)) onClose() }
    // Escape closes the list wherever focus is (inside, the list's own keys handle it a step at a time).
    const esc = (e: globalThis.KeyboardEvent): void => { if (e.key === 'Escape' && pop.current && !pop.current.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); onClose() } }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', esc, true) }
  }, [onClose])
  useLayoutEffect(() => {
    const el = pop.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({ x: Math.max(8, Math.min(at.x, window.innerWidth - r.width - 8)), y: at.y + r.height > window.innerHeight - 8 ? Math.max(8, window.innerHeight - r.height - 8) : at.y })
  }, [at.x, at.y, rows.length, trail.length, naming])
  useEffect(() => { pop.current?.querySelector<HTMLElement>(`[id="${uid}-r${active}"]`)?.scrollIntoView?.({ block: 'nearest' }) }, [active, uid])

  const back = (): void => { setTrail(t => t.slice(0, -1)); setQ('') }
  const open = (r: PickRow<T>): void => { if (r.open) { setTrail(t => [...t, { title: r.label, nodes: r.open!, flat: !!r.flat }]); setQ('') } }
  const activate = (r: PickRow<T> | undefined): void => {
    if (!r || r.disabled) return
    if (r.open) open(r)
    else if (r.node?.ask) setNaming(r.node)
    // Focus goes back first, so a dialog opened by the pick remembers the opener and returns to it on close.
    else if (r.node) { opener.current?.focus?.(); onPick(r.node) }
  }
  function onKey(e: KeyboardEvent): void {
    const n = rows.length
    if (naming) {
      if (e.key === 'Enter') { e.preventDefault(); onPick(naming, (e.target as HTMLInputElement).value) }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null) }
      return
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (n === 0 ? 0 : (a + 1) % n)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (n === 0 ? 0 : (a - 1 + n) % n)) }
    else if (e.key === 'Enter') { e.preventDefault(); activate(rows[active]) }
    else if (e.key === 'ArrowRight' && q === '' && rows[active]?.open) { e.preventDefault(); open(rows[active]) }
    else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && q === '' && trail.length > 0) { e.preventDefault(); back() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (q !== '') setQ(''); else if (trail.length > 0) back(); else onClose() }
    else if (e.key === 'Tab') { e.preventDefault(); onClose() }
  }

  const body: ReactNode[] = []
  rows.forEach((r, i) => {
    if (r.band && rows[i - 1]?.band !== r.band) body.push(<div key={`band-${r.band}`} className="dz-pk-band" role="presentation">{r.band}</div>)
    body.push(
      <div key={r.key} id={`${uid}-r${i}`} role="option" aria-selected={i === active} aria-disabled={r.disabled ? true : undefined} title={r.disabled ?? r.hint}
        className={`dz-pk-row${i === active ? ' dz-active' : ''}${r.node?.id === currentId ? ' dz-on' : ''}${r.disabled ? ' dz-disabled' : ''}${r.ghost ? ' dz-ghost' : ''}`}
        onMouseMove={() => active !== i && setActive(i)} onMouseDown={ev => ev.preventDefault()} onClick={() => activate(r)}>
        <span className="dz-pk-label">{r.label}{r.detail && <span className="dz-pk-detail"> {'\u00B7'} {r.detail}</span>}</span>
        {r.count !== undefined && <span className="dz-pk-count">{r.count}</span>}
        {r.open && <span className="dz-pk-more" aria-hidden="true">{'\u203A'}</span>}
      </div>,
    )
  })
  const heading = trail.length > 0 ? level.title : title
  return (
    <>
      <div ref={pop} className="dz-pk" style={{ left: pos.x, top: pos.y }} onKeyDown={onKey}>
        <div className="dz-pk-head">
          {trail.length > 0 && <button type="button" className="dz-icon-btn" aria-label="Back" tabIndex={-1} onClick={back}>{'\u2190'}</button>}
          <span className="dz-pk-title">{heading}</span>
        </div>
        {naming?.ask
          ? <input ref={find} type="text" className="dz-sl dz-pk-find" aria-label={naming.ask.label} placeholder="Name" defaultValue={naming.ask.start} autoComplete="off" spellCheck={false} />
          : <input ref={find} type="text" className="dz-sl dz-pk-find" role="combobox" aria-label={`Find in ${heading}`} placeholder="Find" aria-expanded="true" aria-controls={`${uid}-list`} aria-autocomplete="list"
              aria-activedescendant={rows.length > 0 ? `${uid}-r${active}` : undefined} value={q} autoComplete="off" spellCheck={false} onChange={e => { setQ(e.target.value); setActive(0) }} />}
        <div id={`${uid}-list`} role="listbox" aria-label={heading} className="dz-pk-list" style={{ maxHeight: LEVEL_MAX * ROW_PX, display: naming ? 'none' : undefined }}>
          {body}
          {rows.length === 0 && <div className="dz-pk-none" role="presentation">Nothing found</div>}
        </div>
      </div>
    </>
  )
}

/**
 * A slot as a chip that opens the Picker: what the slot says now on the button, the slot's items as the nodes. "New \u2026" rows make the thing here
 * (the same command as the Outline's Add), then put it in the slot; not offered outside the Workshop.
 */
export function PickerButton({ label, text, items, currentId, onPick, ro, small = false, openOnAdd = false }: {
  /** What the slot is, for a screen reader: "Piece to move". */
  label: string
  /** What the slot says now. */
  text: string
  items: SlotItem[]
  currentId: string | null
  onPick: (item: SlotItem) => void
  ro: boolean
  /** A small arrow beside a stepper or a box, not the whole sentence part. */
  small?: boolean
  /** Open as soon as this appears, when a condition was just added and needs its value. */
  openOnAdd?: boolean
}) {
  const [at, setAt] = useState<Anchor | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const ws = useContext(WorkshopContext)
  const open = (): void => { const r = btn.current?.getBoundingClientRect(); if (r) setAt({ x: r.left, y: r.bottom + 4 }) }
  useEffect(() => { if (openOnAdd && !ro && takeOpenRequest()) open() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const nodes = useMemo(() => fromSlotItems(ws && !ws.readOnly ? items : items.filter(i => i.make === undefined)), [items, ws])
  const typed = useMemo(() => typedNumber(items), [items])
  const pick = (n: PickNode<SlotItem>, name?: string): void => {
    setAt(null)
    const item = n.value
    if (item.make && ws && (name !== undefined || item.make.kind === 'total')) {
      const res = makeHere(ws.def, item.make, name ?? '')
      if (!res) return
      ws.commit(item.label.replace(/\u2026$/, ''), res.cmd)
      onPick({ ...item, node: res.node })
    } else onPick(item)
  }
  return (
    <>
      <button ref={btn} type="button" className={`dz-tm${small ? ' dz-tm-small' : ''}`} aria-haspopup="listbox" aria-expanded={at !== null} disabled={ro}
        aria-label={small ? `${label}: change` : `${label}: ${text}`} onClick={open}>
        {!small && <span className={`dz-tm-text${items.find(i => i.id === currentId)?.group === H.picks ? ' dz-ru-pick-name' : ''}`}>{text}</span>}
        <span className="dz-tm-caret" aria-hidden="true">{'\u25BE'}</span>
      </button>
      {at && <Picker title={label} nodes={nodes} currentId={currentId} at={at} onPick={pick} onClose={() => setAt(null)} typed={typed} />}
    </>
  )
}
