import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { trapTab } from '../trapFocus'
import { neighbour } from '../grid/geometry'
import { startTileDrag } from '../grid/tileDrag'
import { PALETTE_ITEMS, PaletteGroup, PaletteItem } from './items'
import './palette.css'

export type PaletteVariant = 'rail' | 'pop' | 'sheet'

interface Props {
  variant: PaletteVariant
  /** The rail beside the open details: one column. */
  slim?: boolean
  readOnly: boolean
  /** Click or Enter: drop at the first free spot. */
  onAdd: (itemId: string) => void
  /** Drag: where the pointer is (or null when it is not over the canvas / the drag ended). */
  onHover: (item: PaletteItem | null, x: number, y: number) => void
  /** Drag released. `dropped` is false when it was cancelled. */
  onDrop: (item: PaletteItem, x: number, y: number, dropped: boolean) => void
  /** Closes a popover or sheet. */
  onClose?: () => void
  /** Table parts there is only one of that are already on the table: their tiles say so, and a click selects them. */
  onTable?: ReadonlySet<string>
}

export function PaletteIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  )
}

const GROUPS: PaletteGroup[] = ['Table', 'Game']

/**
 * The only way to add. Tiles (icon and one word) in two groups: parts of the table, and things in the game. A part there is one of, already on the table, shows a tick and a click selects it. Click or Enter puts the item
 * at the first free spot and selects it; drag drops it where the pointer is released.
 */
export function Palette({ variant, slim, readOnly, onAdd, onHover, onDrop, onClose, onTable }: Props) {
  const root = useRef<HTMLDivElement>(null)
  // One tab stop for the whole palette; the arrow keys move between tiles (a long list of tab stops is a long walk).
  const [stop, setStop] = useState(PALETTE_ITEMS[0].id)
  const arrow = (e: ReactKeyboardEvent<HTMLButtonElement>): void => {
    const dirs: Record<string, 'left' | 'right' | 'up' | 'down'> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
    const dir = dirs[e.key]
    if (!dir && e.key !== 'Home' && e.key !== 'End') return
    const tiles = [...(root.current?.querySelectorAll<HTMLButtonElement>('button.dz-pl-tile') ?? [])]
    let next: HTMLButtonElement | undefined
    if (!dir) next = e.key === 'Home' ? tiles[0] : tiles[tiles.length - 1]
    else {
      const boxes = tiles.map(t => { const r = t.getBoundingClientRect(); return { id: t.dataset.item ?? '', rect: { x: r.left, y: r.top, w: r.width, h: r.height } } })
      const id = neighbour(boxes, e.currentTarget.dataset.item ?? '', dir)
      next = tiles.find(t => t.dataset.item === id)
    }
    if (!next) return
    e.preventDefault(); e.stopPropagation()
    setStop(next.dataset.item ?? stop)
    next.focus()
  }
  useEffect(() => {
    if (variant === 'rail') return undefined
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    root.current?.querySelector<HTMLElement>('button.dz-pl-tile')?.focus()
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose?.() } }
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('keydown', key, true)
      // Give focus back to whatever opened this, unless the click already put it somewhere meaningful.
      const now = document.activeElement
      if (opener?.isConnected && (!now || now === document.body || !now.isConnected)) opener.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant])

  const tile = (item: PaletteItem) => {
    const there = onTable?.has(item.id) === true
    return (
    <li key={item.id}>
      <button
        type="button" className="dz-pl-tile" disabled={readOnly} data-item={item.id} tabIndex={stop === item.id ? 0 : -1}
        onKeyDown={arrow} onFocus={() => setStop(item.id)} data-on={there ? 'true' : undefined}
        title={there ? `${item.label} is on the table. Click to select it.` : item.hint}
        aria-label={there ? `${item.label}, on the table` : item.label}
        onClick={() => { onAdd(item.id); if (variant !== 'rail') onClose?.() }}
        onPointerDown={there ? undefined : e => startTileDrag(e, item.label, {
          onMove: (x, y) => onHover(item, x, y),
          onEnd: (x, y, dropped) => { onHover(null, x, y); onDrop(item, x, y, dropped); if (dropped && variant === 'pop') onClose?.() },
        })}
      >
        <PaletteIcon path={item.icon} />
        <span className="dz-pl-name">{item.label}</span>
        {there && <span className="dz-pl-on" aria-hidden="true">{'\u2713'}</span>}
      </button>
    </li>
    )
  }

  const body = (
    <div className="dz-pl-groups" ref={root}>
      {GROUPS.map(g => (
        <section key={g} className="dz-pl-group" aria-label={g === 'Table' ? 'Table parts' : 'Game things'}>
          <h3 className="dz-pl-title">{g === 'Table' ? 'Table parts' : 'Game things'}</h3>
          <ul className="dz-pl-grid">{PALETTE_ITEMS.filter(i => i.group === g).map(tile)}</ul>
        </section>
      ))}
    </div>
  )

  if (variant === 'rail') return <nav className="dz-pl dz-pl-rail" data-slim={slim ? 'true' : undefined} aria-label="Add to the table">{body}</nav>
  if (variant === 'pop') return <div className="dz-pl dz-pl-pop" role="group" aria-label="Add to the table">{body}</div>
  return (
    <>
      <div className="dz-pl-scrim" aria-hidden="true" onClick={onClose} />
      <div className="dz-pl dz-pl-sheet" role="dialog" aria-modal="true" aria-label="Add to the table" onKeyDown={trapTab}>
        <div className="dz-pl-sheet-head">
          <h3 className="dz-pl-sheet-title">Add</h3>
          <button type="button" className="dz-quiet" onClick={onClose}>Close</button>
        </div>
        {body}
      </div>
    </>
  )
}
