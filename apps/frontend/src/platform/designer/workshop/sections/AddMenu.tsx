import { useEffect, useRef, useState } from 'react'
import { AddGroup, AddPalette } from '../LeftRail'
import { useWorkshop } from '../ctx'

/**
 * An "Add" button that opens the Add palette, limited to the groups that belong to its section.
 * Items still add on Enter and can still be dragged onto the table or a list.
 */
export function AddMenu({ groups, label = 'Add' }: { groups: AddGroup[]; label?: string }) {
  const ws = useWorkshop()
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return undefined
    const down = (e: PointerEvent): void => { if (wrap.current && !wrap.current.contains(e.target as Node) && !ws.dragging) setOpen(false) }
    // Esc closes the list from anywhere and keeps the drawer (if any) as it is.
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !ws.dragging) { e.stopPropagation(); e.preventDefault(); setOpen(false); btn.current?.focus() } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', esc, true) }
  }, [open, ws.dragging])
  // After something is dragged out of the list and dropped, the list has done its job.
  const wasDragging = useRef(false)
  useEffect(() => { if (wasDragging.current && !ws.dragging) setOpen(false); wasDragging.current = ws.dragging !== null }, [ws.dragging])
  return (
    <div className="dz-popwrap" ref={wrap}>
      <button type="button" ref={btn} className="dz-quiet" disabled={ws.readOnly} aria-expanded={open} aria-controls="dz-add-pop" onClick={() => setOpen(o => !o)}>
        {label} <span aria-hidden="true">{'\u25BE'}</span>
      </button>
      {open && (
        <div className="dz-pop dz-add-pop" id="dz-add-pop" role="group" aria-label={label}
          onClickCapture={e => { if ((e.target as HTMLElement).closest('.dz-palette-btn')) window.setTimeout(() => setOpen(false), 0) }}>
          <AddPalette groups={groups} />
        </div>
      )}
    </div>
  )
}
