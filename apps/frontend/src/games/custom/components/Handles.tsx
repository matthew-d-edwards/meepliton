// Arranging the table: a handle over every widget. Drag it to move, drag its corner to resize; the arrow keys do the same.
import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { WidgetRect } from '../../../engine/types'
import free from './free.module.css'
import { Nudge } from './Nudge'

export interface Handle { id: string; name: string; rect: WidgetRect }
interface Props {
  handles: readonly Handle[]
  /** While dragging: where the widget would go. `done` when it is let go (or a key was pressed). */
  onPlace: (id: string, rect: WidgetRect, done: boolean) => void
  onHide: (id: string) => void
}

const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function Handles({ handles, onPlace, onHide }: Props) {
  const drag = useRef<{ id: string; size: boolean; x: number; y: number; from: WidgetRect; cw: number; ch: number } | null>(null)
  const [said, setSaid] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const chosen = handles.find(h => h.id === picked)
  // A part that moves in the DOM loses the pointer and the keyboard, so each stays where it was first listed: the grid
  // places it, whatever the order.
  const order = useRef<string[]>([])
  order.current = [...order.current.filter(id => handles.some(h => h.id === id)), ...handles.filter(h => !order.current.includes(h.id)).map(h => h.id)]
  const listed = order.current.map(id => handles.find(h => h.id === id)!)
  const to = (h: Handle, size: boolean, dx: number, dy: number): WidgetRect =>
    size ? { ...h.rect, w: Math.max(1, h.rect.w + dx), h: Math.max(1, h.rect.h + dy) } : { ...h.rect, x: h.rect.x + dx, y: h.rect.y + dy }
  const say = (h: Handle, r: WidgetRect) => setSaid(`${h.name}: column ${Math.max(1, r.x)}, row ${Math.max(1, r.y)}, ${r.w} wide, ${r.h} tall`)

  const down = (h: Handle, size: boolean) => (e: PointerEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.parentElement!
    drag.current = { id: h.id, size, x: e.clientX, y: e.clientY, from: h.rect, cw: box.offsetWidth / h.rect.w, ch: box.offsetHeight / h.rect.h }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const move = (h: Handle, done: boolean) => (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== h.id) return
    const r = to({ ...h, rect: d.from }, d.size, Math.round((e.clientX - d.x) / d.cw), Math.round((e.clientY - d.y) / d.ch))
    if (done) { drag.current = null; say(h, r) }
    onPlace(h.id, r, done)
  }
  const nudge = (h: Handle, size: boolean, dx: number, dy: number) => {
    const r = to(h, size, dx, dy)
    say(h, r)
    onPlace(h.id, r, true)
  }
  const key = (h: Handle, size: boolean) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = STEP[e.key]
    if (!step) return
    e.preventDefault()
    nudge(h, size, step[0], step[1])
  }

  return (
    <>
      <p className="sr-only" role="status">{said}</p>
      {listed.map(h => (
        <div key={h.id} className={free.handle} role="group" aria-label={h.name} data-handle={h.id}
          style={{ gridColumn: `${h.rect.x} / span ${h.rect.w}`, gridRow: `${h.rect.y} / span ${h.rect.h}` }}>
          <button type="button" className={free.handleMove} aria-label={`Move ${h.name}`} aria-description="Drag, or use the arrow keys"
            onClick={() => setPicked(h.id)} onPointerDown={down(h, false)} onPointerMove={move(h, false)} onPointerUp={move(h, true)} onKeyDown={key(h, false)}>
            <span className={free.handleName}>{h.name}</span>
          </button>
          <button type="button" className={free.handleHide} onClick={() => onHide(h.id)} aria-label={`Hide ${h.name}`}>Hide</button>
          <button type="button" className={free.handleSize} aria-label={`Resize ${h.name}`} aria-description="Drag, or use the arrow keys"
            onPointerDown={down(h, true)} onPointerMove={move(h, false)} onPointerUp={move(h, true)} onKeyDown={key(h, true)} />
        </div>
      ))}
      {chosen && <Nudge name={chosen.name} onMove={(dx, dy) => nudge(chosen, false, dx, dy)} onSize={(dw, dh) => nudge(chosen, true, dw, dh)} onDone={() => setPicked(null)} />}
    </>
  )
}
