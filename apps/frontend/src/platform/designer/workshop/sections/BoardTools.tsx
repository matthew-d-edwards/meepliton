import { useEffect, useRef, useState } from 'react'
import { TABLE_ZOOMS, TableZoom } from '../useStageScale'

/** Seat chooser: whose view of the table is drawn. Only shown when there is more than one seat. */
export function SeatPicker({ seats, seat, setSeat }: { seats: number; seat: number; setSeat: (n: number) => void }) {
  if (seats < 2) return null
  return (
    <div role="group" aria-label="Whose view of the table" className="dz-seats dz-board-seats">
      <span className="dz-board-seat-label" aria-hidden="true">Seat</span>
      {Array.from({ length: seats }, (_, i) => (
        <button key={i} type="button" className={`dz-quiet dz-board-tool${i === seat ? ' dz-on' : ''}`} aria-label={`Seat ${i + 1}`} aria-pressed={i === seat} onClick={() => setSeat(i)}>{i + 1}</button>
      ))}
    </div>
  )
}

/** Zoom out, fit to the space, zoom in. 'Fit' shows the whole table; the other steps scroll inside the canvas. */
export function ZoomControls({ zoom, setZoom }: { zoom: TableZoom; setZoom: (z: TableZoom) => void }) {
  const i = TABLE_ZOOMS.indexOf(zoom)
  return (
    <div role="group" aria-label="Zoom the table" className="dz-board-zoom">
      <button type="button" className="dz-quiet dz-board-tool" aria-label={i <= 0 ? 'Zoom out (smallest)' : 'Zoom out'} title={i <= 0 ? 'Smallest' : undefined} disabled={i <= 0} onClick={() => setZoom(TABLE_ZOOMS[Math.max(0, i - 1)])}>{'\u2212'}</button>
      <button type="button" className={`dz-quiet dz-board-tool${zoom === 'fit' ? ' dz-on' : ''}`} aria-label={zoom === 'fit' ? 'Fitted to the space' : `Zoom ${Math.round((zoom as number) * 100)} percent. Fit to the space`} aria-pressed={zoom === 'fit'} onClick={() => setZoom('fit')}>
        {zoom === 'fit' ? 'Fit' : `${Math.round((zoom as number) * 100)}%`}
      </button>
      <button type="button" className="dz-quiet dz-board-tool" aria-label={i >= TABLE_ZOOMS.length - 1 ? 'Zoom in (largest)' : 'Zoom in'} title={i >= TABLE_ZOOMS.length - 1 ? 'Largest' : undefined} disabled={i >= TABLE_ZOOMS.length - 1} onClick={() => setZoom(TABLE_ZOOMS[Math.min(TABLE_ZOOMS.length - 1, i + 1)])}>+</button>
    </div>
  )
}

/** On a phone the table tools fold into one menu so the canvas keeps the screen. Esc closes it and returns focus to its button. */
export function ToolsMenu({ children, label = 'View' }: { children: React.ReactNode; label?: string }) {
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
      <button type="button" ref={btn} className="dz-quiet" aria-expanded={open} aria-controls="dz-board-tools" onClick={() => setOpen(o => !o)}>
        {label} <span aria-hidden="true">{'\u25BE'}</span>
      </button>
      {open && <div className="dz-pop dz-board-toolpop" id="dz-board-tools" role="group" aria-label={label}>{children}</div>}
    </div>
  )
}
