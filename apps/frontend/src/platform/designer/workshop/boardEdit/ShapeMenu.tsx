import { useEffect, useRef, useState } from 'react'
import { SHAPES, ShapeKind } from './tools'

/** "+ Board": pick a shape and the board is added at a default size, ready to paint. */
export function ShapeMenu({ onPick, disabled }: { onPick: (shape: ShapeKind) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return undefined
    const down = (e: PointerEvent): void => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); btn.current?.focus() } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', esc, true) }
  }, [open])
  return (
    <div className="dz-popwrap" ref={wrap}>
      <button type="button" ref={btn} className="dz-quiet" disabled={disabled} aria-expanded={open} aria-controls="dz-be-shapes-pop" onClick={() => setOpen(o => !o)}>
        + Board <span aria-hidden="true">{'\u25BE'}</span>
      </button>
      {open && (
        <div className="dz-pop dz-be-shapepop" id="dz-be-shapes-pop" role="group" aria-label="Board shape">
          {SHAPES.map(s => (
            <button key={s.id} type="button" className="dz-quiet dz-be-shapeopt" autoFocus={s.id === 'grid'} onClick={() => { setOpen(false); onPick(s.id) }}>
              <span className="dz-be-glyph" data-shape={s.id} aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
