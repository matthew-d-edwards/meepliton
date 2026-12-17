import { useEffect, useRef } from 'react'
import { startTileDrag } from '../grid/tileDrag'
import { PALETTE_ITEMS, PaletteGroup, PaletteItem } from './items'
import './palette.css'

export type PaletteVariant = 'rail' | 'pop' | 'sheet'

interface Props {
  variant: PaletteVariant
  readOnly: boolean
  /** Click or Enter: drop at the first free spot. */
  onAdd: (itemId: string) => void
  /** Drag: where the pointer is (or null when it is not over the canvas / the drag ended). */
  onHover: (item: PaletteItem | null, x: number, y: number) => void
  /** Drag released. `dropped` is false when it was cancelled. */
  onDrop: (item: PaletteItem, x: number, y: number, dropped: boolean) => void
  /** Closes a popover or sheet. */
  onClose?: () => void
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
 * The only way to add. Icon tiles in two groups: parts of the table, and things in the game. Click or Enter puts the item
 * at the first free spot and selects it; drag drops it where the pointer is released.
 */
export function Palette({ variant, readOnly, onAdd, onHover, onDrop, onClose }: Props) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (variant === 'rail') return undefined
    root.current?.querySelector<HTMLElement>('button.dz-pl-tile')?.focus()
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose?.() } }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant])

  const tile = (item: PaletteItem) => (
    <li key={item.id}>
      <button
        type="button" className="dz-pl-tile" disabled={readOnly} title={item.hint} data-item={item.id}
        onClick={() => { onAdd(item.id); if (variant !== 'rail') onClose?.() }}
        onPointerDown={e => startTileDrag(e, item.label, {
          onMove: (x, y) => onHover(item, x, y),
          onEnd: (x, y, dropped) => { onHover(null, x, y); onDrop(item, x, y, dropped); if (dropped && variant === 'pop') onClose?.() },
        })}
      >
        <PaletteIcon path={item.icon} />
        <span className="dz-pl-name">{item.label}</span>
      </button>
    </li>
  )

  const body = (
    <div className="dz-pl-groups" ref={root}>
      {GROUPS.map(g => (
        <section key={g} className="dz-pl-group" aria-label={g === 'Table' ? 'Table parts' : 'Game things'}>
          <h3 className="dz-pl-title">{g}</h3>
          <ul className="dz-pl-grid">{PALETTE_ITEMS.filter(i => i.group === g).map(tile)}</ul>
        </section>
      ))}
    </div>
  )

  if (variant === 'rail') return <nav className="dz-pl dz-pl-rail" aria-label="Add to the table">{body}</nav>
  if (variant === 'pop') return <div className="dz-pl dz-pl-pop" role="group" aria-label="Add to the table">{body}</div>
  return (
    <>
      <div className="dz-pl-scrim" aria-hidden="true" onClick={onClose} />
      <div className="dz-pl dz-pl-sheet" role="dialog" aria-label="Add to the table">
        <div className="dz-pl-sheet-head">
          <h3 className="dz-pl-sheet-title">Add</h3>
          <button type="button" className="dz-quiet" onClick={onClose}>Close</button>
        </div>
        {body}
      </div>
    </>
  )
}
