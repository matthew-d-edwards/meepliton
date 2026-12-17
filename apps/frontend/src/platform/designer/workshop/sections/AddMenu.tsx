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
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open, ws.dragging])
  return (
    <div className="dz-popwrap" ref={wrap} onKeyDown={e => { if (e.key === 'Escape' && open && !ws.dragging) { e.stopPropagation(); setOpen(false); btn.current?.focus() } }}>
      <button type="button" ref={btn} className="dz-quiet" disabled={ws.readOnly} aria-expanded={open} aria-controls="dz-add-pop" onClick={() => setOpen(o => !o)}>
        {label} <span aria-hidden="true">{'\u25BE'}</span>
      </button>
      {open && (
        <div className="dz-pop dz-add-pop" id="dz-add-pop" role="group" aria-label={label}>
          <AddPalette groups={groups} />
        </div>
      )}
    </div>
  )
}
